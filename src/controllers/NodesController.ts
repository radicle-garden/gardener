import fs from "fs";
import Ajv from 'ajv/dist/2020'
import addFormats from "ajv-formats"

import {exec} from "child_process";
import util from "util";
import {readFile, writeFile} from 'fs/promises';
import Config from "../providers/Config.ts";
import {AppDataSource} from "../providers/Database"
import {Node} from "../entity/Node";
import logger from "../middleware/Log"
import {SeededRadicleRepository} from "../entity/SeededRadicleRepository.ts";
import {DateUtils} from "typeorm/util/DateUtils.js";
import {User} from "../entity/User.ts";
import {PinnedRadicleRepository} from "../entity/PinnedRadicleRepository.ts";

const execAsync = util.promisify(exec);

// import {App} from "octokit";


class NodesController {

    public static async createNode(user: User): Promise<Node> {

        const nodeAlias = `${user.handle}_seed`;


        const temporary_rad_home = Config.config().profileStoragePath + `/radicle_${nodeAlias}`;
        const rad_binary = Config.config().radBinaryPath;

        const env = {
            ...process.env,
            RAD_PASSPHRASE: "",
            RAD_HOME: temporary_rad_home
        };

        try {

            logger.debug(`Creating radicle identity for ${user}`);

            await execAsync(`${rad_binary} auth --alias ${nodeAlias}`, {env});

            const node_id = (await execAsync(`${rad_binary} self --nid`, {env})).stdout.trim();
            const {stdout: sshPublicKey} = await execAsync(`${rad_binary} self --ssh-key`, {env});

            logger.info(`Created a new profile! Public Key: ${sshPublicKey}, Node ID: ${node_id}`);


            try {
                logger.debug(`Creating new node with id: ${node_id}`);
                const node = new Node(node_id, nodeAlias, user, false)
                const persistedNode = await AppDataSource.manager.save(node);

                const radicle_identity = persistedNode.id;
                const rad_port = String(7000 + Number(radicle_identity))

                fs.mkdirSync(node.getRadHome(), { recursive: true });
                await execAsync(`mv ${temporary_rad_home}/* ${node.getRadHome()}/`);


                // create radicle-node config file
                const template = await NodesController.writeTemplateToFile('./radicle-node_quadlet.container.template', Config.config().systemdUnitsPath + `/${nodeAlias}.container`, {
                    rad_home: node.getRadHome(),
                    rad_user: nodeAlias,
                    rad_port: rad_port
                });

                if (!template.success) {
                    logger.warn(`failed to write quadlet file`);
                    return null;
                }

                return node;



            } catch (nodeInsertErr) {
                logger.error(`Failed to insert node into database: ${nodeInsertErr}`);
                return null;
            }

        } catch (cliError) {
            logger.error("Error during CLI steps:" + cliError.message);
            return null;
        }
    }


    public static async updateNodeConfig(user: User, nodeId: string, nodeConfig: string) {

        logger.debug(`Updating node config for ${nodeId}: ${JSON.stringify(nodeConfig)}`);
        const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, user: user, deleted: false})

        if (!node) {
            logger.warn(`No active node found with node_id: ${nodeId}`);
            return {
                success: false,
                error: `No active node found with node_id: ${nodeId}`,
                statusCode: 404
            };
        }

        try {

            // validate input against config schema
            const schema = JSON.parse(await readFile('./public/node-config-schema.json', 'utf8'));
            const ajv = new Ajv();
            addFormats(ajv, {mode: "fast"})
            ajv.addFormat('uint32', /\d+/)
            ajv.addFormat('uint', /\d+/)
            ajv.addFormat('uint64', /\d+/)
            const validate = ajv.compile(schema);

            if (!validate(nodeConfig)) {
                logger.debug(`Invalid node configuration: ${ajv.errorsText(validate.errors)} for node: ${nodeId}`)
                return {
                    success: false,
                    error: `Invalid node configuration: ${ajv.errorsText(validate.errors)}`,
                    statusCode: 400
                };
            }

            // write the configuration to file
            await writeFile(`${node.getRadHome()}/config.json`, JSON.stringify(nodeConfig, null, 2), 'utf8');

            return {success: true, message: `Node config updated for ${nodeId}`, statusCode: 202};

        } catch (error) {
            const errorMessage = `Failed to validate/write node config for ${nodeId}:`;
            logger.error(errorMessage, error);
            return {success: false, error: errorMessage, statusCode: 500};
        }

    }

    public static async getConfigForNode(nodeId: string) {
        try {

            const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, deleted: false})
            if (!node) {
                logger.warn(`No active node found with node_id: ${nodeId}`);
                return {
                    success: false,
                    error: `No active node found with node_id: ${nodeId}`,
                    statusCode: 404
                };
            }

            const nodeConfig = JSON.parse(await readFile(`${node.getRadHome()}/config.json`, 'utf8'));

            logger.debug(`Node config for ${nodeId}: ${JSON.stringify(nodeConfig)}`);
            return {success: true, content: nodeConfig, statusCode: 200};

        } catch (error) {
            const errorMessage = `Error retrieving node config: ${error} for ${nodeId}`;
            logger.error(errorMessage);
            return {success: false, error: errorMessage, statusCode: 500};
        }
    }

    public static async deleteNodeById(nodeId: string) {
        try {

            const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, deleted: false})
            if (!node) {
                return {success: false, error: `No node found with node_id: ${nodeId}`, statusCode: 404};
            }

            // Delete systemd container file
            const quadletFile = `${Config.config().systemdUnitsPath}/${node.alias}.container`;
            try {
                fs.unlinkSync(quadletFile);
            } catch (err) {
                logger.warn(`Failed to delete quadlet file: ${quadletFile}`, err);
                return {success: false, error: `Failed to stop radicle node ${nodeId}`, statusCode: 500};
            }

            node.deleted = true;
            await AppDataSource.manager.save(node);

            const message = `Successfully deleted node with node_id: ${nodeId}`
            logger.info(message);
            return {success: true, statusCode: 204};

        } catch (error) {
            logger.error("Error deleting node:", error);
            return {success: false, error: `Internal Error deleting node: ${nodeId}`, statusCode: 500};
        }
    }

    public static async getNodeById(nodeId: string) {
        try{
            const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, deleted: false})

            if (!node) {
                return {
                    success: false,
                    error: `No active node found with node_id: ${nodeId}`,
                    statusCode: 404
                };
            }

            return {success: true, content: node, statusCode: 200};

        }catch(dbError){
            const errorMessage = `Failed to retrieve node ${nodeId}`;
            logger.warn(errorMessage, dbError);
            return {success: false, error: errorMessage, statusCode: 500};
        }

}
    public static async getSeededReposForNode(nodeId: string) {
        try{
            const node = await AppDataSource.manager.findOne(
                Node,
                {
                    where: {node_id: nodeId, deleted: false},
                    relations: { seededRepositories: true }
                }
            );
            if (!node) {
                return {
                    success: false,
                    error: `No active node found with node_id: ${nodeId}`,
                    statusCode: 404
                };
            }
            logger.debug(`Retrieved seeded repositories for node ${nodeId}: ${JSON.stringify(node.seededRepositories)}`);
            return {success: true, content: node.seededRepositories, statusCode: 200};
        }catch(dbError){
            const errorMessage = `Failed to retrieve seeded repositories for node ${nodeId}`;
            logger.warn(errorMessage, dbError);
            return {success: false, error: errorMessage, statusCode: 500};
        }

}

    public static async getPinnedReposForNode(nodeId: string) {
        try {

            const node = await AppDataSource.manager.findOne(
                Node,
                {
                    where: {node_id: nodeId, deleted: false},
                    relations: { pinnedRepositories: true }
                }
            );
            if (!node) {
                logger.warn(`No active node found with node_id: ${nodeId}`);
                return {
                    success: false,
                    error: `No active node found with node_id: ${nodeId}`,
                    statusCode: 404
                };
            }
            logger.debug(`Retrieved pinned repositories for node ${nodeId}: ${JSON.stringify(node.pinnedRepositories)}`);

            const repositoryIds = node.pinnedRepositories.map(repo => repo.repository_id);
            return {success: true, content: repositoryIds, statusCode: 200};
        }catch(dbError){
            const errorMessage = `Failed to retrieve pinned repositories for node ${nodeId}`;
            logger.warn(errorMessage, dbError);
            return {success: false, error: errorMessage, statusCode: 500};
        }

    }
    public static async pinRepoById(nodeId: string, repositoryId: string) {
        try {
            const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, deleted: false})
            if (!node) {
                return {
                    success: false,
                    error: `No active node found with node_id: ${nodeId}`,
                    statusCode: 404
                };
            }
            const repo: PinnedRadicleRepository = new PinnedRadicleRepository();
            repositoryId = (!repositoryId.startsWith("rad:")) ? `rad:${repositoryId}` : repositoryId;
            repo.repository_id = repositoryId;

            if (!node.pinnedRepositories) {
                node.pinnedRepositories = [];
            }
            node.pinnedRepositories.push(repo);

            await AppDataSource.manager.save(node);

            const configResult = await NodesController.getConfigForNode(nodeId);
            if (!configResult.success) {
                logger.warn(`Failed to retrieve node config for node ${nodeId}`);
                return {
                    success: false,
                    error: `Failed to retrieve node config for node ${nodeId}`,
                    statusCode: 500
                };
            }
            const config = configResult.content;

            // Ensure web.pinned.repositories exists
            if (!config.web) config.web = {};
            if (!config.web.pinned) config.web.pinned = {};
            if (!config.web.pinned.repositories) config.web.pinned.repositories = [];

            // Add repository to pinned list if not already present
            if (!config.web.pinned.repositories.includes(repositoryId)) {
                config.web.pinned.repositories.push(repositoryId);
            }

            const updateResult = await NodesController.updateNodeConfig(node.user, nodeId, config)
            if (!updateResult.success) {
                return {
                    success: false,
                    error: `Failed to write new node config for node ${nodeId}`,
                    statusCode: 500
                };
            }


            return {
                success: true,
                message: `Successfully pinned repository ${repositoryId} to node ${nodeId}`,
                statusCode: 201
            };
        }catch(dbError){
            const errorMessage = `Failed to pin repository ${repositoryId} to node ${nodeId}`;
            logger.warn(errorMessage, dbError);
            return {success: false, error: errorMessage, statusCode: 500};
        }
    }

    public static async unpinRepoById(nodeId: string, repositoryId: string) {
        try {
            const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, deleted: false})
            if (!node) {
                logger.warn(`No active node found with node_id: ${nodeId}`);
                return {
                    success: false,
                    error: `No active node found with node_id: ${nodeId}`,
                    statusCode: 404
                };
            }
            repositoryId = (!repositoryId.startsWith("rad:")) ? `rad:${repositoryId}` : repositoryId;

            const repo = await AppDataSource.manager.findOneBy(
                PinnedRadicleRepository,
                {repository_id: repositoryId, node: node}
            );

            if (!repo) {
                return {
                    success: false,
                    error: `No pinned repo with id ${repositoryId} found for node_id: ${nodeId}`,
                    statusCode: 404
                };
            }

            await AppDataSource.manager.delete(PinnedRadicleRepository, {repository_id: repositoryId, node: node});

            return { success: true, message: `Successfully unpinned repository ${repositoryId} from node ${nodeId}`, statusCode: 200}

        }catch(dbError){
            const errorMessage = `Failed to delete pinned repository ${repositoryId} from node ${nodeId}`;
            logger.warn(errorMessage, dbError);
            return {success: false, error: errorMessage, statusCode: 500};
        }

    }

    public static async changeSeedingPolicy(action: string, nodeId: string, repositoryId: string, fetchNode?: string, seedingScope?: string) {
        try {
            // Look up node information
            const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, deleted: false})

            if (!node) {
                logger.warn(`No active node found with node_id: ${nodeId}`);
                return {
                    success: false,
                    error: `No active node found with node_id: ${nodeId}`,
                    statusCode: 404
                };
            }

            const rad_binary = Config.config().radBinaryPath;

            const env = {
                ...process.env,
                RAD_PASSPHRASE: "",
                RAD_HOME: node.getRadHome()
            };

            try {

                logger.debug(`${action}ing repository ${repositoryId} by node ${nodeId}`);

                const fetchOption = fetchNode ? `--from ${fetchNode}` : '';
                const scopeOption = seedingScope ? `--scope ${seedingScope}` : '';

                const {stdout: output} = await execAsync(`${rad_binary} ${action} ${repositoryId} ${fetchOption} ${scopeOption}`, {env});

                logger.debug(`${action}ing output: ${output}`);

                try{

                    if (action == "seed") {
                        const seededRepo = new SeededRadicleRepository()
                        seededRepo.repository_id = repositoryId;
                        seededRepo.node = node;
                        seededRepo.seeding = true;

                        seededRepo.seeding_start = DateUtils.mixedDateToUtcDatetimeString(new Date());

                        await AppDataSource.manager.save(seededRepo);


                    } else {

                        const seededRepo = await AppDataSource.manager.findOneBy(SeededRadicleRepository, {
                            repository_id: repositoryId,
                            node: node,
                            seeding: true
                        })

                        if (!seededRepo) {
                            return {
                                success: false,
                                error: `No seeding policy found for repository ${repositoryId} by node ${nodeId}`,
                                statusCode: 404
                            }
                        }

                        seededRepo.seeding_end = DateUtils.mixedDateToUtcDatetimeString(new Date());
                        seededRepo.seeding = false;
                        await AppDataSource.manager.save(seededRepo);

                    }
                    return {
                        success: true,
                        message: `${action} action succeeded for repository ${repositoryId} by node ${nodeId}`,
                        statusCode: 200
                    };


                } catch (dbError) {
                    logger.error(`Failed to insert repository ${action} action into database: ${dbError}`);
                    return {
                        success: false,
                        error: `Failed to insert repository ${action} action for ${repositoryId} by node ${nodeId} into database`,
                        statusCode: 500
                    };
                }

            } catch (cliError) {
                logger.error(`Failed to execute ${action} command:`, cliError.message || cliError);
                return {
                    success: false,
                    error: `Failed to execute ${action} command for repository ${repositoryId} by node ${nodeId}`,
                    statusCode: 500
                };
            }

        } catch (error) {
            logger.error(`Error starting repository ${action}: couldn't look up node`, error);
            return {
                success: false,
                error: `Failed to start repository ${action}: ${repositoryId} by node ${nodeId}`,
                statusCode: 500
            };
        }
    }

    public static async writeTemplateToFile(templatePath: fs.PathLike, outputPath: fs.PathLike, data: { [x: string]: string;}) {
        try {
            let template = await readFile(templatePath, 'utf8');

            for (const key in data) {
                const regex = new RegExp(`\\$\\{${key}\\}`, 'g');
                template = template.replace(regex, data[key]);
            }

            await writeFile(outputPath, template, 'utf8');
            logger.debug('Quadlet file written successfully!');
            return { success: true };
        } catch (err) {
            logger.error('Error writing quadlet template:', err);
            return { success: false, error: err };
        }
    }


    public static async getReposWhereNodeIsDelegate(nodeId: string) {

        // Look up node information
        const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, deleted: false})

        if (!node) {
            return {
                success: false,
                error: `No active node found with node_id: ${nodeId}`,
                statusCode: 404
            };
        }

        const rad_binary = Config.config().radBinaryPath;

        const env = {
            ...process.env,
            RAD_PASSPHRASE: "",
            RAD_HOME: node.getRadHome()
        };

        try {

            logger.debug(`Retrieving delegate repos list for node ${nodeId}`);

            const {stdout: output} = await execAsync(
                `${rad_binary} ls --public | awk 'NR>3 {print $3}' | while read rid; do
                             if rad inspect --rid "$rid" --delegates | ggrep -q "${nodeId}"; then
                               echo "\${rid:4}"
                             fi
                           done`,
                {env}
            );

            logger.debug(`Delegate repos output: ${output}`);
            return {
                success: true,
                message: JSON.stringify(output.split('\n').filter(line => line.trim() !== ''), null, 2),
                statusCode: 200
            };

        }catch(cliError){
            logger.warn(`Failed to execute ls command: ${cliError}`);
            return {
                success: false,
                error: `Failed to execute ls command for node ${nodeId}`,
                statusCode: 500
            };
        }
    }
}

export default NodesController;