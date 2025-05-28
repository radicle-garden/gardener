import express from "express";
import fs from "fs";
import Ajv from "ajv";
import addFormats from "ajv-formats"

import { exec } from "child_process";
import util from "util";
const execAsync = util.promisify(exec);
import { readFile, writeFile } from 'fs/promises';
import Config from "../providers/Config.ts";
import { AppDataSource } from "../providers/Database"
import { Node } from "../entity/Node";
import logger from "../middleware/Log"
import {SeededRadicleRepository} from "../entity/SeededRadicleRepository.ts";
import {DateUtils} from "typeorm/util/DateUtils.js";
import {User} from "../entity/User.ts";
import {PinnedRadicleRepository} from "../entity/PinnedRadicleRepository.ts";
// import {App} from "octokit";


class NodesController {


    private static async changeSeedingPolicy(action: string, nodeId: string, repositoryId: string, fetchNode?: string, seedingScope?: string) {
        try {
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

    private static async writeTemplateToFile(templatePath: fs.PathLike, outputPath: fs.PathLike, data: { [x: string]: string;}) {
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

    public static async deleteNode(req: express.Request, res: express.Response): Promise<void> {

        const nodeId = req.params.nodeId;
        logger.debug(`Deleting node with node_id: ${nodeId}`);

        try {

            const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, deleted: false})

            if (!node) {
                res.status(404).json({success: false, error: `No node found with node_id: ${nodeId}`, statusCode: 404});
                return;
            }

            // Delete systemd container file
            const quadletFile = `${Config.config().systemdUnitsPath}/${node.alias}.container`;
            try {
                fs.unlinkSync(quadletFile);
            } catch (err) {
                logger.warn(`Failed to delete quadlet file: ${quadletFile}`, err);
                res.status(500).send({success: false, error: `Failed to stop radicle node ${nodeId}`, statusCode: 500});
                return;
            }

            node.deleted = true;
            await AppDataSource.manager.save(node);

            const message = `Successfully deleted node with node_id: ${nodeId}`
            logger.info(message);

            res.status(204).send();

        } catch (error) {
            logger.error("Error deleting node:", error);
            res.status(500).send({success: false, error: `Internal Error deleting node: ${nodeId}`, statusCode: 500});
            return;
        }
    }

    public static async seedRepo(req: express.Request, res: express.Response): Promise<void> {
        const seedResult = await NodesController.changeSeedingPolicy("seed", req.params.nodeId as string, req.params.repositoryId as string, req.query.from as string, req.query.scope as string);
        if (!seedResult.success){
            res.status(seedResult.statusCode).send(seedResult);
            return;
        }
        res.status(201).json(seedResult);
    }

    public static async unseedRepo(req: express.Request, res: express.Response): Promise<void> {
        const unseedResult = await NodesController.changeSeedingPolicy("unseed", req.params.nodeId as string, req.params.repositoryId as string);
        if (!unseedResult.success){
            res.status(unseedResult.statusCode).send(unseedResult);
            return;
        }
        res.status(200).json(unseedResult);
    }

    public static async getNodeConfig(req: express.Request, res: express.Response) {
        const nodeId = req.params.nodeId;
        const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, deleted: false})


        if (!node) {
            res.status(404).json({
                success: false,
                error: `No active node found with node_id: ${nodeId}`,
                statusCode: 404
            });
            return;
        }

        const nodeConfig = JSON.parse(await readFile(`${node.getRadHome()}/config.json`, 'utf8'));

        logger.debug(`Node config for ${nodeId}: ${JSON.stringify(nodeConfig)}`);
        res.status(200).json(nodeConfig);
    }

    public static async updateNodeConfig(req: express.Request, res: express.Response): Promise<void> {
        const user = req.user as User;
        const nodeId = req.params.nodeId;
        const nodeConfig = req.body as string;
        logger.debug(`Updating node config for ${nodeId}: ${JSON.stringify(nodeConfig)}`);
        const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, user: user, deleted: false})

        if (!node) {
            res.status(404).json({
                success: false,
                error: `No active node found with node_id: ${nodeId}`,
                statusCode: 404
            });
            return;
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
                res.status(400).json({
                    success: false,
                    error: `Invalid node configuration: ${ajv.errorsText(validate.errors)}`,
                    statusCode: 400
                });
                return;
            }

            // write the configuration to file
            await writeFile(`${node.getRadHome()}/config.json`, JSON.stringify(nodeConfig, null, 2), 'utf8');

            res.status(202).json({success: true, message: `Node config updated for ${nodeId}`, statusCode: 200});

        } catch (error) {
            logger.error(`Failed to validate/write node config for ${nodeId}:`, error);
            res.status(500).json({success: false, error: `Failed to update node config for ${nodeId}`, statusCode: 500});
        }

    }

    public static async getNode(req: express.Request, res: express.Response) {
        const nodeId = req.params.nodeId;
        const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, deleted: false})


        if (!node) {
            res.status(404).json({
                success: false,
                error: `No active node found with node_id: ${nodeId}`,
                statusCode: 404
            });
            return;
        }

        res.status(200).json({success: true, node: node, statusCode: 200});

    }
    public static async getSeededRepos(req: express.Request, res: express.Response) {
        const nodeId = req.params.nodeId;
        const node = await AppDataSource.manager.findOne(
            Node,
            {
                where: {node_id: nodeId, deleted: false},
                relations: { seededRepositories: true }
            }
        );
        if (!node) {
            res.status(404).json({
                success: false,
                error: `No active node found with node_id: ${nodeId}`,
                statusCode: 404
            });
            return;
        }
        res.status(200).json({success: true, seededRepositories: node.seededRepositories, statusCode: 200});
    }

    public static async getPinnedRepos(req: express.Request, res: express.Response) {
        const nodeId = req.params.nodeId;
        const node = await AppDataSource.manager.findOne(
            Node,
            {
                where: {node_id: nodeId, deleted: false},
                relations: { pinnedRepositories: true }
            }
        );
        if (!node) {
            res.status(404).json({
                success: false,
                error: `No active node found with node_id: ${nodeId}`,
                statusCode: 404
            });
            return;
        }
        res.status(200).json({success: true, pinnedRepositories: node.pinnedRepositories, statusCode: 200});
    }
    public static async pinRepo(req: express.Request, res: express.Response) {
        const nodeId = req.params.nodeId;
        const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, deleted: false})
        if (!node) {
            res.status(404).json({
                success: false,
                error: `No active node found with node_id: ${nodeId}`,
                statusCode: 404
            });
            return;
        }
        const repo: PinnedRadicleRepository = new PinnedRadicleRepository();
        repo.repository_id = req.params.repositoryId;

        if (!node.pinnedRepositories) {
            node.pinnedRepositories = [];
        }
        node.pinnedRepositories.push(repo);

        await AppDataSource.manager.save(node);

        res.status(201).json({success: true, pinnedRepositories: node.pinnedRepositories, statusCode: 200});
    }

    public static async unpinRepo(req: express.Request, res: express.Response) {
        const nodeId = req.params.nodeId;
        const repositoryId = req.params.repositoryId;

        const node = await AppDataSource.manager.findOneBy(Node, {node_id: nodeId, deleted: false})
        if (!node) {
            res.status(404).json({
                success: false,
                error: `No active node found with node_id: ${nodeId}`,
                statusCode: 404
            });
            return;
        }

        const repo = await AppDataSource.manager.findOne(
            PinnedRadicleRepository,
            {
                where: {repository_id: repositoryId, node: node}
            }
        );

        if (!repo) {
            res.status(404).json({
                success: false,
                error: `No pinned repo with id ${repositoryId} found for node_id: ${nodeId}`,
                statusCode: 404
            });
            return;
        }

        await AppDataSource.manager.delete(PinnedRadicleRepository, {repository_id: repositoryId, node: node});

        res.status(204).send();
    }
}

export default NodesController;