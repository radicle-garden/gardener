import express from "express";
import logger from "../middleware/Log"
import {body, validationResult } from 'express-validator';
import fetch from "node-fetch";
import UsersController from "../controllers/UsersController.ts";
import {User} from "../entity/User.ts";

class UsersRouter {

    public static async createUser(req: express.Request, res: express.Response): Promise<void> {

        const result = validationResult(req);
        if (!result.isEmpty()) {
            res.status(400).send({
                success: false,
                error: result.array(),
                statusCode: 400
            });
            return;
        }

        const createdUser = await UsersController.createNewUser(req.body.handle, req.body.email, req.body.password);
        if(!createdUser) {
            res.status(500).send({
                success: false,
                error: "Failed to create user.",
                statusCode: 500
            });
            return;
        }

        res.status(201).send({
            success: true,
            content: User.profileFromUser(createdUser.content),
            statusCode: 201
        });

    }

    public static async getGitHubUser(req: express.Request, res: express.Response): Promise<void> {
        try {
            const response = await fetch("https://api.github.com/user", {
                headers: {
                    Authorization: `token ${req.session.token}`,
                    Accept: "application/vnd.github+json"
                }
            });

            if (response.ok) {
                const userData = await response.json();
                res.json(userData);
            }
        } catch (err) {
            logger.error("Failed to fetch GitHub user:", err);
            res.status(500).send("Failed to fetch GitHub user info.");
        }

    }

    public static async logoutUser(req: express.Request, res: express.Response): Promise<void> {
        req.logout(function(err) {
            if (err) {
                logger.error("Failed to logout:", err);
                return err;
            }
            res.redirect('/login');
        });
    }


    public static async addUserAlias(req: express.Request, res: express.Response): Promise<void> {
        const user = req.user as User;
        const nodeId = req.params.nodeId;
        const alias = req.body.alias;

        const result = await UsersController.addExternalNodeWithAliasTo(nodeId, alias, user);
        res.status(result.statusCode).send(result);

    }

    public static async removeUserAlias(req: express.Request, res: express.Response): Promise<void> {
        const user = req.user as User;
        const nodeId = req.body.nodeId as string;

        const result = await UsersController.removeExternalNodeFrom(nodeId, user);
        res.status(result.statusCode).send(result);

    }

    public static async getProfile(req: express.Request, res: express.Response): Promise<void> {
        const user = req.user as User;

        const result = await UsersController.retrieveProfileOf(user);
        res.status(result.statusCode).send(result);

    }

    public static async updateProfile(req: express.Request, res: express.Response): Promise<void> {
        const user = req.user as User;
        if (req.body.description){
            user.description = req.body.description;
        }
        if (req.body.avatar_img) {
            user.avatar_img = req.body.avatar_img;
        }
        if (req.body.banner_img) {
            user.banner_img = req.body.banner_img;
        }

        const result = await UsersController.updateProfileFor(user)
        res.status(result.statusCode).send(result);

    }

    public static async retrieveUser(req: express.Request, res: express.Response): Promise<void> {

        const user_id: number = Number(req.params.userId);

        const result = await UsersController.retrieveUserById(user_id);
        res.status(result.statusCode).send(result);
    }

    public static async verifyUserEmail(req: express.Request, res: express.Response): Promise<void> {
        const jsonWebToken = req.query.token

        const result = await UsersController.verifyEmailAddress(jsonWebToken.toString());
        res.status(result.statusCode).send(result);
    }
}
export default UsersRouter;
