import {WebhooksDataSource} from "../providers/Database";
import logger from "../middleware/Log";
import {Webhook} from "../entity/RepositoryWebhook.ts";
import {User} from "../entity/User.ts";

class RepositoriesController {

    public static async retrieveWebhooks(repositoryId: string, user: User) {

        try{

            const repoWebhooks = await WebhooksDataSource.manager.find(
                Webhook,
                {
                    where:{
                        repo_id: repositoryId,
                        user_id: user.id,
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


    public static async createWebhooks(repositoryId: string, user: User, payload) {

        try {
            const webhooks = payload.webhooks;

            await WebhooksDataSource.manager.transaction(async (transactionalEntityManager) => {

                for (const webhook of webhooks) {
                    const webhookEntity = new Webhook(
                        repositoryId,
                        webhook.location,
                        webhook.secret,
                        'application/json',
                        JSON.stringify(webhook.triggers),
                        user.id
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

    public static async deleteWebhook(repositoryId: string, user: User, webhookId: string) {
        try {

            const repoWebhooks = await WebhooksDataSource.manager.find(
                Webhook,
                {
                    where:{
                        repo_id: repositoryId,
                        user_id: user.id,
                        uuid: webhookId,
                    }
                }
            );
            if (!repoWebhooks) {
                return {
                    success: false,
                    error: `Webhook with ${webhookId} not found for repository ${repositoryId}`,
                    statusCode: 404
                };
            }

            await WebhooksDataSource.manager.softDelete(Webhook, {uuid: webhookId});

            return {
                success: true,
                message: `Webhook ${webhookId} deleted for repository ${repositoryId}`,
                statusCode: 200
            };

        } catch (error) {
            logger.error(`Failed to delete webhook ${webhookId} for repository ${repositoryId}:`, error);
            return {
                success: false,
                error: `Failed to delete webhook ${webhookId}`,
                statusCode: 500
            };
        }
    }

}

export default RepositoriesController;
