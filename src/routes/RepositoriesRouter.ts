import express from "express";
import logger from "../middleware/Log.ts";
import NodesController from "../controllers/NodesController.ts";
import {User} from "../entity/User.ts";
import RepositoriesController from "../controllers/RepositoriesController.ts";

class RepositoriesRouter {
    public static async retrieveWebhooks(req: express.Request, res: express.Response): Promise<void> {

        const repositoryId = req.params.repositoryId;
        const user = req.user as User;
        logger.debug(`Retrieving webhooks for repository: ${repositoryId}`);

        const result = await RepositoriesController.retrieveWebhooks(repositoryId, user);
        res.status(result.statusCode).json(result);
    }

    public static async createWebhooks(req: express.Request, res: express.Response): Promise<void> {

        const repositoryId = req.params.repositoryId;
        const payload = req.body;
        const user = req.user as User;
        logger.debug(`Creating webhooks for repository: ${repositoryId}`);

        const result = await RepositoriesController.createWebhooks(repositoryId, user, payload);
        res.status(result.statusCode).json(result);
    }

    public static async deleteWebhook(req: express.Request, res: express.Response): Promise<void> {

        const repositoryId = req.params.repositoryId;
        const webhookId = req.params.webhookId;
        const user = req.user as User;
        logger.debug(`Deleting webhook ${webhookId} for repository: ${repositoryId}`);

        const result = await RepositoriesController.deleteWebhook(repositoryId, user, webhookId);
        res.status(result.statusCode).json(result);
    }
}

export default RepositoriesRouter;