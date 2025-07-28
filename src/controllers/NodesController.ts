import addFormats from "ajv-formats";
import Ajv from "ajv/dist/2020";
import { exec } from "child_process";
import fs from "fs";
import { readFile, writeFile } from "fs/promises";
import { DateUtils } from "typeorm/util/DateUtils.js";
import util from "util";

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

        //update node config to include external address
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

        let templateResult:
          | { success: boolean; error?: undefined }
          | { success: boolean; error: any };

        // Check if running on macOS or Linux
        if (process.platform === "darwin") {
          // macOS - use launchd template
          // For macOS, we need to place the plist in ~/Library/LaunchAgents/ for a user-level service
          const launchAgentsDir = `${process.env.HOME}/Library/LaunchAgents`;

          // Ensure expected directories exist
          fs.mkdirSync(`${radHome}/broker/data/reports`, {
            recursive: true,
          });

          //ensure script that actually runs the node is copied over in some known (to the app) location
          fs.copyFileSync(
            "./scripts/run_node.sh",
            Config.config().systemdUnitsPath + "/run_node.sh",
          );
          templateResult = await NodesController.writeTemplateToFile(
            "./scripts/run_broker.sh",
            Config.config().systemdUnitsPath + "/run_broker.sh",
            {
              db_path: Config.config().databaseStoragePath + "/webhooks.sqlite",
            },
          );

          templateResult = await NodesController.writeTemplateToFile(
            "./launchd.plist.template",
            `${launchAgentsDir}/${nodeAlias}.plist`,
            {
              label: `xyz.radicle.node.${nodeAlias}`,
              script_path: Config.config().systemdUnitsPath + "/run_node.sh",
              rad_user: nodeAlias,
              rad_home: radHome,
              rad_port: String(rad_port),
              working_dir: radHome,
            },
          );

          if (!templateResult.success) {
            logger.warn(`failed to write node launchd plist file`);
            return null;
          }

          templateResult = await NodesController.writeTemplateToFile(
            "./launchd.plist.template",
            `${launchAgentsDir}/${nodeAlias}-broker.plist`,
            {
              label: `xyz.radicle.broker.${nodeAlias}`,
              script_path: Config.config().systemdUnitsPath + "/run_broker.sh",
              rad_user: nodeAlias,
              rad_home: radHome,
              rad_port: String(rad_port),
              working_dir: `${radHome}/broker`,
            },
          );

          if (!templateResult.success) {
            logger.warn(`failed to write broker launchd plist file`);
            return null;
          }

          // write broker config file
          fs.copyFileSync(
            "./scripts/broker-config.yaml",
            `${radHome}/broker/broker-config.yaml`,
          );

          // Set proper permissions for the plist file (644) - this is (surprisingly!!) important for launchd to be able to launch it correctly
          try {
            await execAsync(
              `chmod 755 ${Config.config().systemdUnitsPath}/run_broker.sh`,
            );
            await execAsync(`chmod 644 ${launchAgentsDir}/${nodeAlias}.plist`);
            await execAsync(
              `chmod 644 ${launchAgentsDir}/${nodeAlias}-broker.plist`,
            );
          } catch (chmodErr) {
            logger.warn(`failed to set permissions on plist file: ${chmodErr}`);
          }

          // Load the plist file with launchctl - this is what actually starts the node
          try {
            await execAsync(
              `launchctl load ${launchAgentsDir}/${nodeAlias}.plist`,
            );
            logger.info(`Successfully loaded launchd service for ${nodeAlias}`);
            await execAsync(
              `launchctl load ${launchAgentsDir}/${nodeAlias}-broker.plist`,
            );
            logger.info(
              `Successfully loaded launchd service for ${nodeAlias}-broker`,
            );
          } catch (loadErr) {
            logger.warn(`Failed to load launchd service: ${loadErr}`);
            return null;
          }
        } else {
          // Ensure expected directories exist
          fs.mkdirSync(`${radHome}/broker/data/reports`, {
            recursive: true,
          });

          // Linux - use quadlet template
          templateResult = await NodesController.writeTemplateToFile(
            "./radicle-node_quadlet.container.template",
            Config.config().systemdUnitsPath + `/${nodeAlias}.container`,
            {
              rad_home: radHome,
              rad_user: nodeAlias,
              rad_port: String(rad_port),
            },
          );

          if (!templateResult.success) {
            logger.warn(`failed to write node quadlet file`);
            return null;
          }

          // write broker config file
          fs.copyFileSync(
            "./scripts/broker-config.yaml",
            `${radHome}/broker/broker-config.yaml`,
          );

          templateResult = await NodesController.writeTemplateToFile(
            "./broker_quadlet.container.template",
            Config.config().systemdUnitsPath + `/${nodeAlias}-broker.container`,
            {
              rad_home: radHome,
              rad_user: nodeAlias,
            },
          );

          if (!templateResult.success) {
            logger.warn(`failed to write broker quadlet file`);
            return null;
          }
        }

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
      // validate input against config schema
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

      // write the configuration to file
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
    let rad_binary = Config.config().radBinaryPath;

    let env = {
      ...process.env,
      RAD_PASSPHRASE: "",
      RAD_HOME: node.getRadHome(),
    };
    if (process.platform === "darwin") {
      rad_binary = "podman exec " + node.alias + "-node " + rad_binary;

      env = {
        ...process.env,
        RAD_PASSPHRASE: "",
        RAD_HOME: "/radicle",
      };
    }

    try {
      const { stdout: command_stdout, stderr: command_stderr } =
        await execAsync(`${rad_binary} ${command}`, { env, timeout: 360000 });

      if (command_stdout)
        logger.debug(`Node command output:\n${command_stdout}`);
      if (command_stderr) logger.warn(`Node command err:\n${command_stderr}`);

      return { stdout: command_stdout, stderr: command_stderr };
    } catch (cliError: unknown) {
      const stderr = (cliError as { stderr?: string }).stderr ?? "";
      logger.warn(`Failed to run command: ${cliError} ${stderr}`);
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

  public static async writeTemplateToFile(
    templatePath: fs.PathLike,
    outputPath: fs.PathLike,
    data: { [x: string]: string },
  ) {
    try {
      let template = await readFile(templatePath, "utf8");

      for (const key in data) {
        const regex = new RegExp(`\\$\\{${key}\\}`, "g");
        template = template.replaceAll(regex, data[key]);
      }

      await writeFile(outputPath, template, "utf8");
      logger.debug("Service configuration file written successfully!");
      return { success: true };
    } catch (err) {
      logger.error("Error writing service configuration template:", err);
      return { success: false, error: err };
    }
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
