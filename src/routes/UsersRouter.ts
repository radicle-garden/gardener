import express from "express";
import { validationResult } from "express-validator";

import UsersController from "@controllers/UsersController";
import { User } from "@entity/User";
import logger from "@middleware/Log";

class UsersRouter {
  public static async createUser(
    req: express.Request,
    res: express.Response,
  ): Promise<void> {
    const result = validationResult(req);
    if (!result.isEmpty()) {
      res.status(400).send({
        success: false,
        error: result.array(),
        statusCode: 400,
      });
      return;
    }

    const createdUser = await UsersController.createNewUser(
      req.body.handle,
      req.body.email,
      req.body.password,
    );
    if (!createdUser.success || !createdUser.content) {
      res.status(createdUser.statusCode).send(createdUser);
      return;
    }

    res.status(201).send({
      success: true,
      content: User.profileFromUser(createdUser.content),
      statusCode: 201,
    });
  }

  public static async logoutUser(
    req: express.Request,
    res: express.Response,
  ): Promise<void> {
    req.logout(function (err) {
      if (err) {
        logger.warn("Failed to logout:", err);
        return err;
      }
      res.status(200).send({
        success: true,
        message: "Successfully logged out.",
        statusCode: 200,
      });
    });
  }

  public static async getProfile(
    req: express.Request,
    res: express.Response,
  ): Promise<void> {
    const user = req.user as User;
    const result = await UsersController.retrieveUserByHandle(
      user.handle,
      false,
    );
    res.status(result.statusCode).send(result);
  }

  public static async retrieveUser(
    req: express.Request,
    res: express.Response,
  ): Promise<void> {
    const username: string = req.params.userName;
    const result = await UsersController.retrieveUserByHandle(username, true);
    res.status(result.statusCode).send(result);
  }

  public static async verifyUserEmail(
    req: express.Request,
    res: express.Response,
  ): Promise<void> {
    const jsonWebToken = req.query.token;
    if (!jsonWebToken || !jsonWebToken.toString()) {
      res.status(400).send({
        success: false,
        error: "No token provided",
        statusCode: 400,
      });
      return;
    }
    const result = await UsersController.verifyEmailAddress(
      jsonWebToken.toString(),
    );
    res.status(result.statusCode).send(result);
  }
}
export default UsersRouter;
