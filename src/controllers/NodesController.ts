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

                const rad_port = await NodesController.assignAvailablePort(persistedNode);

                fs.mkdirSync(node.getRadHome(), { recursive: true });
                await execAsync(`mv ${temporary_rad_home}/* ${node.getRadHome()}/`);

                //update node config to include external address
                const configResult = await NodesController.getConfigForNode(node.node_id);
                if (!configResult.success) {
                    logger.warn(`Failed to retrieve default node config for node ${node.node_id}`);
                    return null;
                }
                const currentConfig = configResult.content

                logger.debug(`Updating node config for ${node.node_id}: ${JSON.stringify(currentConfig)}`);
                currentConfig.node.externalAddresses.push(node.connect_address)

                const nodeConfigResult = await NodesController.updateNodeConfig(user, node.node_id, currentConfig);
                if (!nodeConfigResult.success) {
                    logger.warn(`Failed to update node config for node ${node.node_id}`);
                    return null;
                }

                let templateResult: { success: boolean; error?: undefined; } | { success: boolean; error: any; };

                // Check if running on macOS or Linux
                if (process.platform === 'darwin') {
                    // macOS - use launchd template
                    // For macOS, we need to place the plist in ~/Library/LaunchAgents/ for a user-level service
                    const launchAgentsDir = `${process.env.HOME}/Library/LaunchAgents`;

                    // Ensure expected directories exist
                    fs.mkdirSync(`${node.getRadHome()}/broker/data/reports`, { recursive: true });

                    //ensure script that actually runs the node is copied over in some known (to the app) location
                    fs.copyFileSync('./scripts/run_node.sh', Config.config().systemdUnitsPath + '/run_node.sh')
                    templateResult = await NodesController.writeTemplateToFile('./scripts/run_broker.sh', Config.config().systemdUnitsPath + '/run_broker.sh', {
                        db_path: Config.config().databaseStoragePath + '/webhooks.sqlite'
                    })

                    templateResult = await NodesController.writeTemplateToFile('./launchd.plist.template', `${launchAgentsDir}/${nodeAlias}.plist`, {
                        label: `xyz.radicle.node.${nodeAlias}`,
                        script_path: Config.config().systemdUnitsPath + '/run_node.sh',
                        rad_user: nodeAlias,
                        rad_home: node.getRadHome(),
                        rad_port: String(rad_port),
                        working_dir: node.getRadHome()
                    });

                    if (!templateResult.success) {
                        logger.warn(`failed to write node launchd plist file`);
                        return null;
                    }

                    templateResult = await NodesController.writeTemplateToFile('./launchd.plist.template', `${launchAgentsDir}/${nodeAlias}-broker.plist`, {
                        label: `xyz.radicle.broker.${nodeAlias}`,
                        script_path: Config.config().systemdUnitsPath + '/run_broker.sh',
                        rad_user: nodeAlias,
                        rad_home: node.getRadHome(),
                        rad_port: String(rad_port),
                        working_dir: `${node.getRadHome()}/broker`
                    });

                    if (!templateResult.success) {
                        logger.warn(`failed to write broker launchd plist file`);
                        return null;
                    }

                    // write broker config file
                    fs.copyFileSync('./scripts/broker-config.yaml', `${node.getRadHome()}/broker/broker-config.yaml`);


                    // Set proper permissions for the plist file (644) - this is (surprisingly!!) important for launchd to be able to launch it correctly
                    try {
                        await execAsync(`chmod 755 ${Config.config().systemdUnitsPath}/run_broker.sh`);
                        await execAsync(`chmod 644 ${launchAgentsDir}/${nodeAlias}.plist`);
                        await execAsync(`chmod 644 ${launchAgentsDir}/${nodeAlias}-broker.plist`);
                    } catch (chmodErr) {
                        logger.warn(`failed to set permissions on plist file: ${chmodErr}`);
                    }

                    // Load the plist file with launchctl - this is what actually starts the node
                    try {
                        await execAsync(`launchctl load ${launchAgentsDir}/${nodeAlias}.plist`);
                        logger.info(`Successfully loaded launchd service for ${nodeAlias}`);
                        await execAsync(`launchctl load ${launchAgentsDir}/${nodeAlias}-broker.plist`);
                        logger.info(`Successfully loaded launchd service for ${nodeAlias}-broker`);
                    } catch (loadErr) {
                        logger.warn(`Failed to load launchd service: ${loadErr}`);
                        return null;
                    }
                } else {

                    // Ensure expected directories exist
                    fs.mkdirSync(`${node.getRadHome()}/broker/data/reports`, { recursive: true });

                    // Linux - use quadlet template
                    templateResult = await NodesController.writeTemplateToFile('./radicle-node_quadlet.container.template', Config.config().systemdUnitsPath + `/${nodeAlias}.container`, {
                        rad_home: node.getRadHome(),
                        rad_user: nodeAlias,
                        rad_port: String(rad_port)
                    });

                    if (!templateResult.success) {
                        logger.warn(`failed to write node quadlet file`);
                        return null;
                    }

                    // write broker config file
                    fs.copyFileSync('./scripts/broker-config.yaml', `${node.getRadHome()}/broker/broker-config.yaml`)

                    templateResult = await NodesController.writeTemplateToFile('./broker_quadlet.container.template', Config.config().systemdUnitsPath + `/${nodeAlias}-broker.container`, {
                        rad_home: node.getRadHome(),
                        rad_user: nodeAlias,
                    });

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

            // Delete service file (quadlet for Linux, plist for macOS)
            let serviceFile: fs.PathLike;
            if (process.platform === 'darwin') {
                // For macOS, the plist is in ~/Library/LaunchAgents/
                serviceFile = `${process.env.HOME}/Library/LaunchAgents/${node.alias}.plist`;

                // Try to unload the service first
                try {
                    await execAsync(`launchctl unload ${serviceFile}`);
                    logger.info(`Successfully unloaded launchd service for ${node.alias}`);
                } catch (unloadErr) {
                    logger.warn(`Failed to unload launchd service: ${unloadErr}`);
                    // Continue with deletion even if unload fails
                }
            } else {
                serviceFile = `${Config.config().systemdUnitsPath}/${node.alias}.container`;
            }

            try {
                fs.unlinkSync(serviceFile);
            } catch (err) {
                const fileType = process.platform === 'darwin' ? 'launchd plist' : 'quadlet';
                logger.warn(`Failed to delete ${fileType} file: ${serviceFile}`, err);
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
                logger.warn(`No active node found with node_id: ${nodeId}`);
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

    public static async execNodeCommand(node: Node, command: string) {

        let rad_binary = Config.config().radBinaryPath;

        let env = {
            ...process.env,
            RAD_PASSPHRASE: "",
            RAD_HOME: node.getRadHome()
        };
        if (process.platform === 'darwin') {

            rad_binary = 'podman exec ' + node.alias + '-node ' + rad_binary;

            env = {
                ...process.env,
                RAD_PASSPHRASE: "",
                RAD_HOME: '/radicle'
            };
        }

        try {

            const {stdout: command_stdout, stderr: command_stderr} = await execAsync(`${rad_binary} ${command}`, {env, timeout: 360000});

            if (command_stdout) logger.debug(`Node command output:\n${command_stdout}`);
            if (command_stderr) logger.warn(`Node command err:\n${command_stderr}`);

            return {stdout: command_stdout, stderr: command_stderr};

        } catch (cliError) {
            logger.warn(`Failed to run command: ${cliError} ${cliError.stderr ? cliError.stderr : ''}`);
            return null;
        }
    }

    public static async getNodeStatus(nodeId: string, user: User) {
        try{
            const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, user: user, deleted: false})

            if (!node) {
                logger.warn(`No active node found with node_id: ${nodeId}`);
                return {
                    success: false,
                    error: `No active node found with node_id: ${nodeId}`,
                    statusCode: 404
                };
            }


            const result = await this.execNodeCommand(node, "node status");
            if (result) {
                return {success: true, content: result.stdout, statusCode: 200};
            }else {
                return {success: false, error: `Failed to retrieve node status for node ${nodeId}`, statusCode: 500};
            }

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
                    relations: { seededRepositories: true },
                    where: {
                        node_id: nodeId,
                        deleted: false,
                        seededRepositories: {
                            seeding: true
                        }
                    }
                }
            );
            if (!node) {
                logger.warn(`No seeded repositories found for node with node_id: ${nodeId}`);
                return {
                    success: false,
                    error: `No seeded repositories found for node with node_id: ${nodeId}`,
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
            const node = await AppDataSource.manager.findOne(Node,
                {
                    where: {node_id: nodeId, deleted: false},
                    relations: {pinnedRepositories: true}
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

            try {
                let seededRepo = await AppDataSource.manager.findOneBy(SeededRadicleRepository, {
                    repository_id: repositoryId,
                    node: node,
                    seeding: true
                });

                if (action == "seed" && seededRepo) {
                    return {
                        success: true,
                        message: `Repository ${repositoryId} already seeded by node ${nodeId}`,
                        statusCode: 304
                    }
                } else if (action == "unseed" && !seededRepo) {
                    return {
                        success: false,
                        error: `No seeding policy found for repository ${repositoryId} by node ${nodeId}`,
                        statusCode: 404
                    }
                }

                logger.debug(`${action}ing repository ${repositoryId} by node ${nodeId}`);
                const fetchOption = fetchNode ? `--from ${fetchNode}` : '';
                const scopeOption = seedingScope ? `--scope ${seedingScope}` : '';

                const result = this.execNodeCommand(node,  `${action} ${repositoryId} ${fetchOption} ${scopeOption}`);
                if (!result) {
                    return { success: false, error: `Failed to ${action} repository ${repositoryId} by node ${nodeId}`, statusCode: 500 };
                }


                if (action === 'seed') {
                    seededRepo = new SeededRadicleRepository()
                    seededRepo.repository_id = repositoryId;
                    seededRepo.node = node;
                    seededRepo.seeding = true;
                    seededRepo.seeding_start = DateUtils.mixedDateToUtcDatetimeString(new Date());

                    await AppDataSource.manager.save(seededRepo);
                } else {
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
                template = template.replaceAll(regex, data[key]);
            }

            await writeFile(outputPath, template, 'utf8');
            logger.debug('Service configuration file written successfully!');
            return { success: true };
        } catch (err) {
            logger.error('Error writing service configuration template:', err);
            return { success: false, error: err };
        }
    }


    public static async getReposWhereNodeIsDelegate(nodeId: string) {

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

    public static async assignAvailablePort(node: Node) {
        const node_entry_id = node.id;
        const external_port = 7000 + Number(node_entry_id);
        node.connect_address = `${Config.config().nodesConnectFQDN}:${external_port}`
        await AppDataSource.manager.save(node);
        return external_port;
    }
}

export default NodesController;
