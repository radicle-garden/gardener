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
import {Webhook} from "../entity/RepositoryWebhook.ts";

const execAsync = util.promisify(exec);

// import {App} from "octokit";


class RepositoriesController {

    public static async retrieveWebhooks(repositoryId: string) {

        try{

            const repoWebhooks = await AppDataSource.manager.find(
                Webhook,
                {
                    where:{
                        repo_id: repositoryId,
                        deleted:false
                    }
                }
            );
            if (!repoWebhooks) {
                return {
                    success: false,
                    error: `No webhooks found for repository ${repositoryId}`,
                    statusCode: 404
                };
            }

            return {
                success: true,
                content: repoWebhooks.map(webhook => webhook.publicWebhookInfo()),
                statusCode: 200
            };

        } catch (error) {
            logger.error(`Failed to retrieve webhooks for repository ${repositoryId}:`, error);
            return {
                success: false,
                error: `Failed to update retrieve`,
                statusCode: 500
            };
        }    }


    public static async updateWebhooks(repositoryId: string, payload) {
        //         enum WebhookTriggerEvent {
        //             PATCH_CREATED = 'Patch Created',
        //             PATCH_UPDATED = 'Patch Updated',
        //             BRANCH_UPDATED = 'Branch Updated',
        //             BRANCH_DELETED = 'Branch Deleted',
        //             TAG_CREATED = 'Tag Created',
        //             TAG_UPDATED = 'Tag Updated',
        //             TAG_DELETED = 'Tag Deleted',
        //         }
        //
        //         request body:
        //         {
        //             "webhooks": [{
        //             "location": string,
        //             "secret": string,
        //             "triggers": [{
        //                 "event": WebhookTrigger,
        //                 "branch": string?
        //             }
        //         }]
        //         }

        try {
            const webhooks = payload.webhooks;

            await AppDataSource.manager.transaction(async (transactionalEntityManager) => {

                await transactionalEntityManager.delete(Webhook, {repo_id: repositoryId});

                for (const webhook of webhooks) {
                    const webhookEntity = new Webhook(
                        repositoryId,
                        webhook.location,
                        webhook.secret,
                        'application/json',
                        JSON.stringify(webhook.triggers),
                        false
                    );
                    await transactionalEntityManager.save(webhookEntity);
                }
            });

            return {
                success: true,
                message: `Webhooks updated for repository ${repositoryId}`,
                statusCode: 200
            };

        } catch (error) {
            logger.error(`Failed to update webhooks for repository ${repositoryId}:`, error);
            return {
                success: false,
                error: `Failed to update webhooks`,
                statusCode: 500
            };
        }
    }

}

export default RepositoriesController;
