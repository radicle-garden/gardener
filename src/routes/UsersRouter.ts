import express from "express";
import logger from "../middleware/Log"
import {body, validationResult } from 'express-validator';
import fetch from "node-fetch";
import UsersController from "../controllers/UsersController.ts";
import {User} from "../entity/User.ts";

class UsersRouter {

    public static async createUser(req: express.Request, res: express.Response): Promise<void> {

        body('handle', `The user's handle field is required.`).notEmpty();
        body('email', 'The E-mail field is required.').notEmpty();
        body('email', 'This E-mail is not valid').isEmail();
        body('password', 'The password cannot be blank.').notEmpty();
        body('password', 'Password length must be at least 12 characters').isLength({ min: 4 });
        // body('confirmPassword', 'Confirmation Password cannot be blank').notEmpty();
        // body('confirmPassword', 'Password & Confirmation password do not match').equals(req.query.password as string);
        body('email').escape()

        const result = validationResult(req);
        if (!result.isEmpty()) {
            res.send({ errors: result.array() });
            return;
        }

        const createdUser = await UsersController.createNewUser(req.body.handle, req.body.email, req.body.password);

        req.login(createdUser, function(err) {
            if (err) {
                logger.error(`User login error: ${err}`);
                res.status(500).json({ success: false, error: "User login error." });
            } else {
                res.redirect('/profile');
            }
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



}
export default UsersRouter;
