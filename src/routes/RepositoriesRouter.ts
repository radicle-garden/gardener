import express from "express";
import logger from "../middleware/Log.ts";
import NodesController from "../controllers/NodesController.ts";
import {User} from "../entity/User.ts";
import RepositoriesController from "../controllers/RepositoriesController.ts";

class RepositoriesRouter {
    public static async retrieveWebhooks(req: express.Request, res: express.Response): Promise<void> {

        const repositoryId = req.params.repositoryId;
        logger.debug(`Retrieving webhooks for repository: ${repositoryId}`);

        const result = await RepositoriesController.retrieveWebhooks(repositoryId);
        res.status(result.statusCode).json(result);
    }

    public static async updateWebhooks(req: express.Request, res: express.Response): Promise<void> {

        const repositoryId = req.params.repositoryId;
        const payload = req.body;
        logger.debug(`Updating webhooks for repository: ${repositoryId}`);

        const result = await RepositoriesController.updateWebhooks(repositoryId, payload);
        res.status(result.statusCode).json(result);
    }
}

export default RepositoriesRouter;