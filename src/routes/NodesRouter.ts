import express from "express";

import NodesController from "@controllers/NodesController";
import { User } from "@entity/User";
import logger from "@middleware/Log";

class NodesRouter {
  public static async seedRepo(
    req: express.Request,
    res: express.Response,
  ): Promise<void> {
    logger.debug(`seed for ${req.params.nodeId}, ${req.params.repositoryId}`);
    const seedResult = await NodesController.seedRepo(
      req.params.nodeId as string,
      req.params.repositoryId as string,
    );
    res.status(seedResult.statusCode).json(seedResult);
  }

  public static async unseedRepo(
    req: express.Request,
    res: express.Response,
  ): Promise<void> {
    logger.debug(`unseed for ${req.params.nodeId}, ${req.params.repositoryId}`);
    const unseedResult = await NodesController.unseedRepo(
      req.params.nodeId as string,
      req.params.repositoryId as string,
    );
    res.status(unseedResult.statusCode).json(unseedResult);
  }

  public static async getNode(req: express.Request, res: express.Response) {
    const nodeId = req.params.nodeId;
    const result = await NodesController.getNodeById(nodeId);
    res.status(result.statusCode).json(result);
  }

  public static async getNodeStatus(
    req: express.Request,
    res: express.Response,
  ) {
    const nodeId = req.params.nodeId;
    const user = req.user as User;
    const result = await NodesController.getNodeStatus(nodeId, user);
    res.status(result.statusCode).json(result);
  }

  public static async getSeededRepos(
    req: express.Request,
    res: express.Response,
  ) {
    const nodeId = req.params.nodeId;
    const result = await NodesController.getSeededReposForNode(nodeId);
    res.status(result.statusCode).json(result);
  }
}

export default NodesRouter;
