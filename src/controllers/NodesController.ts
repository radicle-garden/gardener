import addFormats from "ajv-formats";
import Ajv from "ajv/dist/2020";
import { exec } from "child_process";
import fs from "fs";
import { readFile, writeFile } from "fs/promises";
import { DateUtils } from "typeorm/util/DateUtils.js";
import util from "util";

import { DockerClient } from "@docker/node-sdk";
import { Node } from "@entity/Node";
import { SeededRadicleRepository } from "@entity/SeededRadicleRepository";
import { User } from "@entity/User";
import logger from "@middleware/Log";
import Config from "@providers/Config";
import { AppDataSource } from "@providers/Database";

const execAsync = util.promisify(exec);

class NodesController {
  public static async createNode(user: User): Promise<Node | null> {
    const nodeAlias = `${user.handle}_seed`;

    const temporary_rad_home =
      Config.config().profileStoragePath + `/radicle_${nodeAlias}`;
    const rad_binary = Config.config().radBinaryPath;

    const env = {
      ...process.env,
      RAD_PASSPHRASE: "",
      RAD_HOME: temporary_rad_home,
    };

    try {
      logger.debug(`Creating radicle identity for ${user}`);

      await execAsync(`${rad_binary} auth --alias ${nodeAlias}`, { env });

      const node_id = (
        await execAsync(`${rad_binary} self --nid`, { env })
      ).stdout.trim();
      const { stdout: sshPublicKey } = await execAsync(
        `${rad_binary} self --ssh-key`,
        { env },
      );

      logger.info(
        `Created a new profile! Public Key: ${sshPublicKey}, Node ID: ${node_id}`,
      );

      try {
        logger.debug(`Creating new node with id: ${node_id}`);
        const node = new Node(node_id, nodeAlias, user, false);
        const persistedNode = await AppDataSource.manager.save(node);

        const rad_port =
          await NodesController.assignAvailablePort(persistedNode);

        const radHome = node.getRadHome();
        if (!radHome) {
          logger.error(`Failed to get RAD_HOME for node ${node.node_id}`);
          return null;
        }

        fs.mkdirSync(radHome, { recursive: true });
        await execAsync(`mv ${temporary_rad_home}/* ${radHome}/`);

        const configResult = await NodesController.getConfigForNode(
          node.node_id,
        );
        if (!configResult.success) {
          logger.warn(
            `Failed to retrieve default node config for node ${node.node_id}`,
          );
          return null;
        }
        const currentConfig = configResult.content;

        logger.debug(
          `Updating node config for ${node.node_id}: ${JSON.stringify(currentConfig)}`,
        );
        currentConfig.node.externalAddresses.push(node.connect_address);

        const nodeConfigResult = await NodesController.updateNodeConfig(
          user,
          node.node_id,
          currentConfig,
        );
        if (!nodeConfigResult.success) {
          logger.warn(`Failed to update node config for node ${node.node_id}`);
          return null;
        }

        const docker = await DockerClient.fromDockerHost(
          Config.config().dockerHost,
        );

        const nodeImage = Config.config().radicleNodeContainer;
        const httpdImage = Config.config().radicleHttpdContainer;
        const [nodeImageName, nodeImageTag] = nodeImage.split(":");
        const [httpdImageName, httpdImageTag] = httpdImage.split(":");

        logger.debug(`Pulling container images for ${nodeAlias}...`);

        const nodeImagePull = docker.imageCreate({
          fromImage: nodeImageName,
          tag: nodeImageTag,
          platform: "linux/amd64",
        });
        const httpdImagePull = docker.imageCreate({
          fromImage: httpdImageName,
          tag: httpdImageTag,
          platform: "linux/amd64",
        });

        await nodeImagePull.wait();
        await httpdImagePull.wait();

        logger.debug(`Images pulled successfully for ${nodeAlias}`);

        const nodeContainerName = `${nodeAlias}-node`;
        const nodeContainer = await docker.containerCreate(
          {
            Image: nodeImage,
            Env: [
              "RUST_LOG=debug",
              "RUST_BACKTRACE=1",
              "GIT_TRACE=1",
              "GIT_TRACE_PACKET=1",
              "RAD_HOME=/radicle",
              "RAD_PASSPHRASE=",
            ],
            Cmd: ["--log", "debug", "--listen", "0.0.0.0:8776"],
            ExposedPorts: {
              "8776/tcp": {},
            },
            HostConfig: {
              Binds: [`${radHome}:/radicle`],
              PortBindings: {
                "8776/tcp": [{ HostPort: String(rad_port) }],
              },
              RestartPolicy: {
                Name: "always",
              },
            },
          },
          { name: nodeContainerName, platform: "linux/amd64" },
        );

        logger.debug(
          `Created node container ${nodeContainerName} with ID: ${nodeContainer.Id}`,
        );

        const httpdContainerName = `${nodeAlias}-httpd`;
        const httpdContainer = await docker.containerCreate(
          {
            Image: httpdImage,
            Env: ["RUST_LOG=debug", "RUST_BACKTRACE=1", "RAD_HOME=/radicle"],
            Cmd: ["--listen", "/radicle/radicle.httpd.sock"],
            HostConfig: {
              Binds: [`${radHome}:/radicle`],
              RestartPolicy: {
                Name: "always",
              },
            },
          },
          { name: httpdContainerName, platform: "linux/amd64" },
        );

        logger.debug(
          `Created httpd container ${httpdContainerName} with ID: ${httpdContainer.Id}`,
        );

        await docker.containerStart(nodeContainer.Id);
        logger.info(`Started node container ${nodeContainerName}`);

        await docker.containerStart(httpdContainer.Id);
        logger.info(`Started httpd container ${httpdContainerName}`);

        return node;
      } catch (nodeInsertErr) {
        logger.error(`Failed to insert node into database: ${nodeInsertErr}`);
        return null;
      }
    } catch (cliError) {
      const message =
        cliError instanceof Error ? cliError.message : String(cliError);
      logger.error("Error during CLI steps:" + message);
      return null;
    }
  }

  public static async updateNodeConfig(
    user: User,
    nodeId: string,
    nodeConfig: string,
  ) {
    logger.debug(
      `Updating node config for ${nodeId}: ${JSON.stringify(nodeConfig)}`,
    );
    const node = await AppDataSource.manager.findOneBy(Node, {
      node_id: nodeId,
      user: user,
      deleted: false,
    });

    if (!node) {
      logger.warn(`No active node found with node_id: ${nodeId}`);
      return {
        success: false,
        error: `No active node found with node_id: ${nodeId}`,
        statusCode: 404,
      };
    }

    try {
      const schema = JSON.parse(
        await readFile("./public/node-config-schema.json", "utf8"),
      );
      const ajv = new Ajv();
      addFormats(ajv, { mode: "fast" });
      ajv.addFormat("uint32", /\d+/);
      ajv.addFormat("uint", /\d+/);
      ajv.addFormat("uint64", /\d+/);
      const validate = ajv.compile(schema);

      if (!validate(nodeConfig)) {
        logger.debug(
          `Invalid node configuration: ${ajv.errorsText(validate.errors)} for node: ${nodeId}`,
        );
        return {
          success: false,
          error: `Invalid node configuration: ${ajv.errorsText(validate.errors)}`,
          statusCode: 400,
        };
      }

      await writeFile(
        `${node.getRadHome()}/config.json`,
        JSON.stringify(nodeConfig, null, 2),
        "utf8",
      );

      return {
        success: true,
        message: `Node config updated for ${nodeId}`,
        statusCode: 202,
      };
    } catch (error) {
      const errorMessage = `Failed to validate/write node config for ${nodeId}:`;
      logger.error(errorMessage, error);
      return { success: false, error: errorMessage, statusCode: 500 };
    }
  }

  public static async getConfigForNode(nodeId: string) {
    try {
      const node = await AppDataSource.manager.findOneBy(Node, {
        node_id: nodeId,
        deleted: false,
      });
      if (!node) {
        logger.warn(`No active node found with node_id: ${nodeId}`);
        return {
          success: false,
          error: `No active node found with node_id: ${nodeId}`,
          statusCode: 404,
        };
      }

      const nodeConfig = JSON.parse(
        await readFile(`${node.getRadHome()}/config.json`, "utf8"),
      );

      return { success: true, content: nodeConfig, statusCode: 200 };
    } catch (error) {
      const errorMessage = `Error retrieving node config: ${error} for ${nodeId}`;
      logger.error(errorMessage);
      return { success: false, error: errorMessage, statusCode: 500 };
    }
  }

  public static async getNodeById(nodeId: string) {
    try {
      const node = await AppDataSource.manager.findOneBy(Node, {
        node_id: nodeId,
        deleted: false,
      });

      if (!node) {
        logger.warn(`No active node found with node_id: ${nodeId}`);
        return {
          success: false,
          error: `No active node found with node_id: ${nodeId}`,
          statusCode: 404,
        };
      }

      return { success: true, content: node, statusCode: 200 };
    } catch (dbError) {
      const errorMessage = `Failed to retrieve node ${nodeId}`;
      logger.warn(errorMessage, dbError);
      return { success: false, error: errorMessage, statusCode: 500 };
    }
  }

  public static async execNodeCommand(node: Node, command: string) {
    const containerName = `${node.alias}-node`;

    try {
      const docker = await DockerClient.fromDockerHost(
        Config.config().dockerHost,
      );

      const { Writable } = await import("stream");
      let stdoutData = "";
      let stderrData = "";

      const stdoutStream = new Writable({
        write(chunk, _encoding, callback) {
          stdoutData += chunk.toString();
          callback();
        },
      });

      const stderrStream = new Writable({
        write(chunk, _encoding, callback) {
          stderrData += chunk.toString();
          callback();
        },
      });

      const execInstance = await docker.containerExec(containerName, {
        Cmd: ["rad", ...command.split(" ")],
        AttachStdout: true,
        AttachStderr: true,
        Env: ["RAD_PASSPHRASE=", "RAD_HOME=/radicle"],
      });

      await docker.execStart(execInstance.Id, stdoutStream, stderrStream, {
        Detach: false,
      });

      logger.debug(`Node command output:\n${stdoutData}`);
      if (stderrData) {
        logger.warn(`Node command stderr:\n${stderrData}`);
      }

      return { stdout: stdoutData, stderr: stderrData };
    } catch (cliError: unknown) {
      const errorMessage =
        cliError instanceof Error ? cliError.message : String(cliError);
      logger.warn(`Failed to run command in container: ${errorMessage}`);
      return null;
    }
  }

  public static async getNodeStatus(nodeId: string, user: User) {
    try {
      const node = await AppDataSource.manager.findOneBy(Node, {
        node_id: nodeId,
        user: user,
        deleted: false,
      });

      if (!node) {
        logger.warn(`No active node found with node_id: ${nodeId}`);
        return {
          success: false,
          error: `No active node found with node_id: ${nodeId}`,
          statusCode: 404,
        };
      }

      const result = await this.execNodeCommand(node, "node status");
      if (result) {
        return { success: true, content: result.stdout, statusCode: 200 };
      } else {
        return {
          success: false,
          error: `Failed to retrieve node status for node ${nodeId}`,
          statusCode: 500,
        };
      }
    } catch (dbError) {
      const errorMessage = `Failed to retrieve node ${nodeId}`;
      logger.warn(errorMessage, dbError);
      return { success: false, error: errorMessage, statusCode: 500 };
    }
  }

  public static async getSeededReposForNode(nodeId: string) {
    try {
      const node = await AppDataSource.manager.findOne(Node, {
        relations: { seededRepositories: true },
        where: {
          node_id: nodeId,
          deleted: false,
          seededRepositories: {
            seeding: true,
          },
        },
      });
      if (!node) {
        logger.warn(
          `No seeded repositories found for node with node_id: ${nodeId}`,
        );
        return {
          success: false,
          error: `No seeded repositories found for node with node_id: ${nodeId}`,
          statusCode: 404,
        };
      }
      logger.debug(
        `Retrieved seeded repositories for node ${nodeId}: ${JSON.stringify(node.seededRepositories)}`,
      );
      return {
        success: true,
        content: node.seededRepositories,
        statusCode: 200,
      };
    } catch (dbError) {
      const errorMessage = `Failed to retrieve seeded repositories for node ${nodeId}`;
      logger.warn(errorMessage, dbError);
      return { success: false, error: errorMessage, statusCode: 500 };
    }
  }

  public static async seedRepo(nodeId: string, repositoryId: string) {
    const node = await AppDataSource.manager.findOneBy(Node, {
      node_id: nodeId,
      deleted: false,
    });

    if (!node) {
      logger.warn(`No active node found with node_id: ${nodeId}`);
      return {
        success: false,
        error: `No active node found with node_id: ${nodeId}`,
        statusCode: 404,
      };
    }
    let seededRepo = await AppDataSource.manager.findOneBy(
      SeededRadicleRepository,
      {
        repository_id: repositoryId,
        node: node,
        seeding: true,
      },
    );

    if (seededRepo) {
      return {
        success: true,
        message: `Repository ${repositoryId} already seeded by node ${nodeId}`,
        statusCode: 304,
      };
    }

    const result = await this.execNodeCommand(node, `seed ${repositoryId}`);
    if (!result) {
      return {
        success: false,
        error: `Failed to seed repository ${repositoryId} by node ${nodeId}`,
        statusCode: 500,
      };
    }

    seededRepo = new SeededRadicleRepository();
    seededRepo.repository_id = repositoryId;
    seededRepo.node = node;
    seededRepo.seeding = true;
    seededRepo.seeding_start = DateUtils.mixedDateToUtcDatetimeString(
      new Date(),
    );

    await AppDataSource.manager.save(seededRepo);

    return {
      success: true,
      message: `Successfully seeded repository ${repositoryId} by node ${nodeId}`,
      statusCode: 200,
    };
  }

  public static async unseedRepo(nodeId: string, repositoryId: string) {
    const node = await AppDataSource.manager.findOneBy(Node, {
      node_id: nodeId,
      deleted: false,
    });
    if (!node) {
      logger.warn(`No active node found with node_id: ${nodeId}`);
      return {
        success: false,
        error: `No active node found with node_id: ${nodeId}`,
        statusCode: 404,
      };
    }
    let seededRepo = await AppDataSource.manager.findOneBy(
      SeededRadicleRepository,
      {
        repository_id: repositoryId,
        node: node,
        seeding: true,
      },
    );
    if (!seededRepo) {
      return {
        success: false,
        error: `No seeded repository found with repository_id: ${repositoryId} by node ${nodeId}`,
        statusCode: 404,
      };
    }
    const result = await this.execNodeCommand(node, `unseed ${repositoryId}`);
    if (!result) {
      return {
        success: false,
        error: `Failed to unseed repository ${repositoryId} by node ${nodeId}`,
        statusCode: 500,
      };
    }
    seededRepo.seeding_end = DateUtils.mixedDateToUtcDatetimeString(new Date());
    seededRepo.seeding = false;
    await AppDataSource.manager.save(seededRepo);
    return {
      success: true,
      message: `Successfully unseeded repository ${repositoryId} by node ${nodeId}`,
      statusCode: 200,
    };
  }

  public static async assignAvailablePort(node: Node) {
    const node_entry_id = node.id;
    const external_port = 7000 + Number(node_entry_id);
    node.connect_address = `${Config.config().nodesConnectFQDN}:${external_port}`;
    await AppDataSource.manager.save(node);
    return external_port;
  }
}

export default NodesController;
