import express from "express";
import fs from "fs";
import Ajv from "ajv";
import addFormats from "ajv-formats"

import { exec } from "child_process";
import util from "util";
const execAsync = util.promisify(exec);
import { readFile, writeFile } from 'fs/promises';
import dbInstance from "../providers/Database.ts";
import Config from "../providers/Config.ts";

import logger from "../middleware/Log"

class NodesController {


    private static async changeSeedingPolicy(action: string, nodeId: string, repositoryId: string, fetchNode?: string, seedingScope?: string) {
        try {
            // Look up node information
            const node = await (await dbInstance()).get(
                `SELECT *
             FROM radicle_identities
             WHERE node_id = ?
               AND deleted IS NOT true`,
                [nodeId]
            );

            if (!node) {
                return {
                    success: false,
                    error: `No active node found with node_id: ${nodeId}`,
                    statusCode: 404
                };
            }

            const rad_home = Config.config().profileStoragePath + `/radicle_${node.alias}`;
            const rad_binary = Config.config().radBinaryPath;

            const env = {
                ...process.env,
                RAD_PASSPHRASE: "",
                RAD_HOME: rad_home
            };

            try {

                logger.debug(`${action}ing repository ${repositoryId} by node ${nodeId}`);

                const fetchOption = fetchNode ? `--from ${fetchNode}` : '';
                const scopeOption = seedingScope ? `--scope ${seedingScope}` : '';

                const {stdout: output} = await execAsync(`${rad_binary} ${action} ${repositoryId} ${fetchOption} ${scopeOption}`, {env});

                logger.debug(`${action}ing output: ${output}`);

                try{

                    if (action == "seed") {

                        const result = await (await dbInstance()).run(
                            `INSERT INTO seeded_repositories(repository_id,
                                                         node_id,
                                                         seeding,
                                                         seeding_start)
                         VALUES (?, ?, ?, datetime('now'))`,
                            [repositoryId, nodeId, true]
                        );

                        return {
                            success: true,
                            message: `${action} action succeeded for repository ${repositoryId} by node ${nodeId}`,
                            seeding_id: result.lastID
                        };
                    } else {
                        await (await dbInstance()).run(
                            `UPDATE seeded_repositories SET seeding = false, seeding_end = datetime('now')
                         WHERE repository_id = ? AND node_id = ? AND seeding = true`,
                            [repositoryId, nodeId]
                        );

                        return {
                            success: true,
                            message: `${action} action succeeded for repository ${repositoryId} by node ${nodeId}`,
                        };
                    }

                } catch (dbError) {
                    logger.error(`Failed to insert repository ${action} action into database:`, dbError.message || dbError);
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


    public static async createNode(req: express.Request, res: express.Response): Promise<void> {

        const alias: string = String(req.query.alias);
        const user_id: Number = Number(req.session.userId);

        const rad_home = Config.config().profileStoragePath + `/radicle_${alias}`;
        const rad_binary = Config.config().radBinaryPath;

        const env = {
            ...process.env,
            RAD_PASSPHRASE: "",
            RAD_HOME: rad_home
        };

        try {

            logger.debug(`Creating radicle identity for ${alias}`);

            await execAsync(`${rad_binary} auth --alias ${alias}`, {env});

            const {stdout: did} = await execAsync(`${rad_binary} self --did`, {env});
            const {stdout: node_id} = await execAsync(`${rad_binary} self --nid`, {env});
            const {stdout: sshPublicKey} = await execAsync(`${rad_binary} self --ssh-key`, {env});

            logger.info(`Created a new profile! DID: ${did}, Public Key: ${sshPublicKey}, Node ID: ${node_id}`);


            try {
                const identity = await (await dbInstance()).run(
                    `INSERT INTO radicle_identities
                         (did, node_id, ssh_public_key, alias, user_id)
                     VALUES
                         (?, ?, ?, ?, ?)`,
                    [did.trim(), node_id.trim(), sshPublicKey.trim(), alias, user_id]
                );


                const radicle_identity = identity.lastID;
                const rad_port = String(7000 + Number(radicle_identity))


                // create radicle-node config file
                const template = await NodesController.writeTemplateToFile('./radicle-node_quadlet.container.template', Config.config().systemdUnitsPath + `/${alias}.container`, {
                    rad_home: rad_home,
                    rad_user: alias,
                    rad_port: rad_port
                });

                if (!template.success) {
                    res.status(500).send(template);
                    return;
                }

                res.status(200).json({
                    success: true,
                    radicle_identity_id: radicle_identity,
                    rad_home: rad_home,
                    rad_port: rad_port,
                    did: did.trim(),
                    node_id: node_id.trim(),
                    user_id: user_id,
                    ssh_public_key: sshPublicKey.trim()
                });



            } catch (identityErr) {
                res.status(500).json({ success: false, error: "Identity insert error:" + identityErr.message || identityErr});
                return;
            }

        } catch (cliError) {
            res.status(500).json({ success: false, error: "Error during CLI steps:" + cliError.message || cliError});
            return;
        }
    }

    public static async deleteNode(req: express.Request, res: express.Response): Promise<void> {

        const node_id = req.params.nodeId;

        try {
            const identity = await (await dbInstance()).get(
                `SELECT *
                 FROM radicle_identities
                 WHERE node_id = ?`,
                [node_id]
            );

            if (!identity) {
                res.status(404).json({success: false, error: `No node found with node_id: ${node_id}`, statusCode: 404});
                return;
            }

            // Delete systemd container file
            const quadletFile = `${Config.config().systemdUnitsPath}/${identity.alias}.container`;
            try {
                fs.unlinkSync(quadletFile);
            } catch (err) {
                logger.warn(`Failed to delete quadlet file: ${quadletFile}`, err);
                res.status(500).send({success: false, error: `Failed to stop radicle node ${node_id}`, statusCode: 500});
                return;
            }

            // Update database
            await (await dbInstance()).run(
                `UPDATE radicle_identities
                 SET deleted = true
                 WHERE node_id = ?`,
                [node_id]
            );
            const message = `Successfully deleted node with node_id: ${node_id}`
            logger.info(message);

            res.status(200).json({
                success: true,
                message: message
            });

        } catch (error) {
            logger.error("Error deleting node:", error);
            res.status(500).send({success: false, error: `Internal Error deleting node: ${node_id}`, statusCode: 500});
            return;
        }
    }

    public static async seedRepo(req: express.Request, res: express.Response): Promise<void> {
        const seedResult = await NodesController.changeSeedingPolicy("seed", req.params.nodeId as string, req.params.repositoryId as string, req.query.from as string, req.query.scope as string);
        if (!seedResult.success){
            res.status(seedResult.statusCode).send(seedResult);
            return;
        }
        res.status(200).json(seedResult);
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
        const node = await NodesController.findNodeById(nodeId);

        if (!node) {
            res.status(404).json({
                success: false,
                error: `No active node found with node_id: ${nodeId}`,
                statusCode: 404
            });
            return;
        }

        const nodeConfig = JSON.parse(await readFile(Config.config().profileStoragePath + `/radicle_${node.alias}/config.json`, 'utf8'));

        logger.debug(`Node config for ${nodeId}: ${JSON.stringify(nodeConfig)}`);
        res.status(200).json(nodeConfig);
    }

    public static async updateNodeConfig(req: express.Request, res: express.Response): Promise<void> {
        const nodeId = req.params.nodeId;
        const nodeConfig = req.body as string;
        logger.debug(`Updating node config for ${nodeId}: ${JSON.stringify(nodeConfig)}`);
        const node = await NodesController.findNodeById(nodeId);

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
            await writeFile(Config.config().profileStoragePath + `/radicle_${node.alias}/config.json`, JSON.stringify(nodeConfig, null, 2), 'utf8');

            res.status(202).json({success: true, message: `Node config updated for ${nodeId}`, statusCode: 200});

        } catch (error) {
            logger.error(`Failed to validate/write node config for ${nodeId}:`, error);
            res.status(500).json({success: false, error: `Failed to update node config for ${nodeId}`, statusCode: 500});
        }

    }

    private static async findNodeById(nodeId: string) {
        return await (await dbInstance()).get(
            `SELECT *
             FROM radicle_identities
             WHERE node_id = ?
               AND deleted IS NOT true`,
            [nodeId]
        );
    }
}

export default NodesController;