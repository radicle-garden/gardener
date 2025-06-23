import express from "express";
import logger from "../middleware/Log.ts";
import NodesController from "../controllers/NodesController.ts";
import {User} from "../entity/User.ts";

class NodesRouter {
    public static async deleteNode(req: express.Request, res: express.Response): Promise<void> {

        const nodeId = req.params.nodeId;
        logger.debug(`Deleting node with node_id: ${nodeId}`);

        const result = await NodesController.deleteNodeById(nodeId);
        res.status(result.statusCode).json(result);
    }

    public static async seedRepo(req: express.Request, res: express.Response): Promise<void> {
        logger.debug(`seed for ${req.params.nodeId}, ${req.params.repositoryId}`);
        const seedResult = await NodesController.changeSeedingPolicy("seed", req.params.nodeId as string, req.params.repositoryId as string, req.query.from as string, req.query.scope as string);
        res.status(seedResult.statusCode).json(seedResult);
    }

    public static async unseedRepo(req: express.Request, res: express.Response): Promise<void> {
        logger.debug(`unseed for ${req.params.nodeId}, ${req.params.repositoryId}`);
        const unseedResult = await NodesController.changeSeedingPolicy("unseed", req.params.nodeId as string, req.params.repositoryId as string);
        res.status(unseedResult.statusCode).json(unseedResult);
    }

    public static async getNodeConfig(req: express.Request, res: express.Response) {
        const nodeId = req.params.nodeId;
        const configResult = await NodesController.getConfigForNode(nodeId);
        res.status(configResult.statusCode).json(configResult);
    }


    public static async getNode(req: express.Request, res: express.Response) {
        const nodeId = req.params.nodeId;
        const result = await NodesController.getNodeById(nodeId);
        res.status(result.statusCode).json(result);

    }
    public static async getNodeStatus(req: express.Request, res: express.Response) {
        const nodeId = req.params.nodeId;
        const user = req.user as User;
        const result = await NodesController.getNodeStatusById(nodeId, user);
        res.status(result.statusCode).json(result);

    }
    public static async getSeededRepos(req: express.Request, res: express.Response) {
        const nodeId = req.params.nodeId;
        const result = await NodesController.getSeededReposForNode(nodeId);
        res.status(result.statusCode).json(result);

    }

    public static async getPinnedRepos(req: express.Request, res: express.Response) {
        const nodeId = req.params.nodeId;
        const result = await NodesController.getPinnedReposForNode(nodeId);
        res.status(result.statusCode).json(result);
    }

    public static async pinRepo(req: express.Request, res: express.Response) {
        const nodeId = req.params.nodeId;
        const repositoryId = req.params.repositoryId;

        const result = await NodesController.pinRepoById(nodeId, repositoryId);
        res.status(result.statusCode).json(result);
    }

    public static async unpinRepo(req: express.Request, res: express.Response) {
        const nodeId = req.params.nodeId;
        const repositoryId = req.params.repositoryId;

        const result = await NodesController.unpinRepoById(nodeId, repositoryId);
        res.status(result.statusCode).json(result);
    }

    public static async getReposWhereDelegate(req: express.Request, res: express.Response) {
        const nodeId = req.params.nodeId;

        const result = await NodesController.getReposWhereNodeIsDelegate(nodeId);
        res.status(result.statusCode).json(result);
    }

}

export default NodesRouter;