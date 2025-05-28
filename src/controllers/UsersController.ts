import express from "express";
import {body, validationResult } from 'express-validator';
import fetch from "node-fetch";
import logger from "../middleware/Log"
import {Node} from "../entity/Node";
import {IUser, User} from "../entity/User";
import { AppDataSource } from "../providers/Database"
import passport from 'passport';
import NodesController from "./NodesController.ts";

// import {App} from "octokit";


class UsersController {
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


        try {

            logger.debug(`Creating user with handle: ${req.body.handle} and email: ${req.body.email}`);
            const newUser = new User();
            newUser.handle = req.body.handle as string;
            newUser.email = req.body.email as string;
            newUser.setPassword(req.body.password as string);

            const savedUser = await newUser.save();
            const user_id = savedUser.id;

            logger.info(`New user: ${savedUser.email} signed up with id: ${user_id}`);

            const node = await NodesController.createNode(savedUser);

            req.login(savedUser, function(err) {
                if (err) {
                    logger.error(`User login error: ${err}`);
                    res.status(500).json({ success: false, error: "User login error." });
                } else {
                    res.redirect('/profile');
                }
            });
        } catch (instErr) {
            logger.error(`User insert error: ${instErr}`);
            res.status(500).json({ success: false, error: "User insert error." });

        }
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
        logger.debug(`Adding node alias with id: ${nodeId}`);
        const node = new Node(nodeId as string, req.body.alias as string, user, false);
        node.external = true;

        try {
            const existingAlias = await AppDataSource.manager.findOneBy(
                Node,
                [
                    {node_id: node.node_id, external: true, deleted: false},
                    {alias: node.alias, external: true, deleted: false}
                ]
            );

            if (existingAlias) {
                res.status(409).json({
                    success: false,
                    error: "Node is already associated with another user",
                    statusCode: 409
                });
                return;
            }

            await AppDataSource.manager.save(node);

            res.status(200).json({success: true, message: `Successfully associated node ${node.node_id} with this user.`, statusCode: 200});
        } catch (err) {
            logger.warn(`Failed to associate node ${node.node_id} with user ${node.user.id}:`, err);
            res.status(500).json({success: false, error: "Internal error: Failed to associate NodeID with user.", statusCode: 500});
        }
    }

    public static async removeUserAlias(req: express.Request, res: express.Response): Promise<void> {
        const user = req.user as User;
        const nodeId = req.body.nodeId as string;

        try {

            const externalUserNode = await AppDataSource.manager.findOneBy(Node, {user: user, node_id: nodeId, external: true, deleted: false} );

            if (!externalUserNode){
                logger.debug(`No external node found with node_id: ${nodeId} for user: ${user.id}`);
                res.status(404).json({success: false, error: `No external node found with node_id: ${nodeId} for user: ${user.id}`, statusCode: 404});
                return;
            }
            externalUserNode.deleted = true;
            await AppDataSource.manager.save(externalUserNode);
            const successMessage = `Successfully disassociated node ${nodeId} with user ${user.id}`;
            logger.debug(successMessage);

            res.status(200).json({
                success: true,
                message: successMessage,
                statusCode: 200
            });
        } catch (err) {
            logger.warn(`Failed to disassociate node ${nodeId} with user ${user.id}:`, err);
            res.status(500).json({success: false, error: "Internal error: Failed to disassociate NodeID with user.", statusCode: 500});
        }
    }

    public static async getProfile(req: express.Request, res: express.Response): Promise<void> {
        const user = req.user as User;

        try {
            const dbUser = await AppDataSource.manager.findOne(
                User,
                {
                    where: {id: user.id, deleted: false},
                    relations: {nodes: true}
                }
            );
            if (!dbUser) {
                logger.debug(`No user found with id: ${user.id}`);
                res.status(404).json({success: false, error: `No user found with id: ${user.id}`, statusCode: 404});
                return;
            }


            res.status(200).json(User.profileFromUser(dbUser));
        }catch (err) {
            logger.warn(`Failed to update profile for user ${user.id}:`, err);
            res.status(500).json({success: false, error: "Internal error: Failed to update profile.", statusCode: 500});
        }

    }

    public static async updateProfile(req: express.Request, res: express.Response): Promise<void> {

        const user = req.user as User;

        try {
            const dbUser = await AppDataSource.manager.findOneBy(User, {id: user.id, deleted: false});
            if (!dbUser) {
                logger.debug(`No user found with id: ${user.id}`);
                res.status(404).json({success: false, error: `No user found with id: ${user.id}`, statusCode: 404});
                return;
            }
            if (req.body.description){
                dbUser.description = req.body.description;
            }
            if (req.body.avatar_img) {
                dbUser.avatar_img = req.body.avatar_img;
            }
            if (req.body.banner_img) {
                dbUser.banner_img = req.body.banner_img;
            }

            await AppDataSource.manager.save(dbUser);
            res.status(200).json({
                success: true,
                message: `Successfully updated profile for user ${user.id}`,
                statusCode: 200
            });
        }catch (err) {
            logger.warn(`Failed to update profile for user ${user.id}:`, err);
            res.status(500).json({success: false, error: "Internal error: Failed to update profile.", statusCode: 500});
        }
    }

    public static async retrieveUser(req: express.Request, res: express.Response): Promise<void> {

        const user_id: number = Number(req.params.userId);
        try {
            const user = await AppDataSource.manager.findOne(
                User,
                {
                    where: {id: user_id, deleted: false},
                    relations: { nodes: true }
                }
            );

            res.status(200).json({success: true, user: User.profileFromUser(user), statusCode: 200});
        } catch (err) {
            logger.error(`Failed to retrieve user ${user_id}:`, err);
            res.status(500).json({success: false, error: "Failed to retrieve user", statusCode: 500});
        }
    }
}

export default UsersController;