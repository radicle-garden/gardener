import express from "express";
import { query, validationResult } from 'express-validator';
import fetch from "node-fetch";
import logger from "../middleware/Log"
import {Node} from "../entity/Node";
import {User} from "../entity/User";
import { AppDataSource } from "../providers/Database"
// import {App} from "octokit";


class UsersController {

    public static async createUser(req: express.Request, res: express.Response): Promise<void> {
        const email = req.query.email as string;
        const password = req.query.password as string;


        query('email', 'The E-mail field is required.').notEmpty();
        query('email', 'This E-mail is not valid').isEmail();
        query('password', 'The password cannot be blank.').notEmpty();
        query('password', 'Password length must be at least 12 characters').isLength({ min: 12 });
        query('confirmPassword', 'Confirmation Password cannot be blank').notEmpty();
        query('confirmPassword', 'Password & Confirmation password do not match').equals(req.query.password as string);
        query('email').escape()

        const result = validationResult(req);
        if (!result.isEmpty()) {
            res.send({ errors: result.array() });
            return;
        }


        try {

            const newUser = new User();
            newUser.email = email;
            newUser.password_hash = password;

            const savedUser = await newUser.save();

            const user_id = savedUser.id;

            req.session.userId = user_id;
            logger.info(`New user: ${email} signed up with id: ${user_id}`);

            res.status(200).json({ success: true, user_id: user_id });
        } catch (instErr) {
            logger.error("User insert error:", instErr.message);
            res.status(500).json({ success: false, error: "User insert error:" + instErr.message });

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
        req.session.destroy((err) => {
            if (err) {
                logger.error("Failed to destroy session:", err);
            }
            res.redirect("/"); // or show a "logged out" page
        });
    }


    public static async retrieveUserNodes(req: express.Request, res: express.Response): Promise<void> {

        const user_id: number = Number(req.params.userId);
        try {
            const user = await AppDataSource.manager.findOneBy(User, {id: Number(req.session.userId), deleted: false})

            const userNodes = await AppDataSource.manager.findBy(Node, {
                user: user,
                external: false,
                deleted: false
            });

            if (!userNodes || userNodes.length == 0) {
                logger.debug(`No nodes found for user ${user_id}`);
                res.status(404).json({success: false, error: `No nodes found for user ${user_id}`, statusCode: 404});
                return;
            }

            res.status(200).json({success: true, nodes: userNodes, statusCode: 200});
        } catch (err) {
            logger.error(`Failed to retrieve nodes for user ${user_id}:`, err);
            res.status(500).json({success: false, error: "Failed to retrieve nodes", statusCode: 500});
        }
    }

    public static async retrieveAlsoKnownAs(req: express.Request, res: express.Response): Promise<void> {
        const user_id: number = Number(req.params.userId);
        const user = await AppDataSource.manager.findOneBy(User, {id: Number(req.session.userId), deleted: false})

        try {

            const externalUserNodes = await AppDataSource.manager.findBy(Node, {external: true, user: user, deleted: false});

            if (!externalUserNodes || externalUserNodes.length == 0) {
                logger.debug(`No external nodes found for user ${user_id}`);
                res.status(404).json({success: false, error: `No external nodes found for user ${user_id}`, statusCode: 404});
                return;
            }

            res.status(200).json({success: true, nodes: externalUserNodes, statusCode: 200});
        } catch (err) {
            logger.error(`Failed to retrieve external nodes for user ${user_id}:`, err);
            res.status(500).json({success: false, error: "Failed to retrieve external nodes", statusCode: 500});
        }
    }

    public static async addUserAlias(req: express.Request, res: express.Response): Promise<void> {
        const user = await AppDataSource.manager.findOneBy(User, {id: Number(req.params.userId), deleted: false})

        const node = new Node(req.query.nodeId as string, req.query.alias as string, user, false);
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
        const user_id: number = Number(req.params.userId);
        const user = await AppDataSource.manager.findOneBy(User, {id: user_id, deleted: false})
        const nodeId = req.query.nodeId as string;

        try {

            const externalUserNode = await AppDataSource.manager.findOneBy(Node, {user: user, node_id: nodeId, external: true, deleted: false} );

            if (!externalUserNode){
                logger.debug(`No external node found with node_id: ${nodeId} for user: ${user_id}`);
                res.status(404).json({success: false, error: `No external node found with node_id: ${nodeId} for user: ${user_id}`, statusCode: 404});
                return;
            }
            externalUserNode.deleted = true;
            await AppDataSource.manager.save(externalUserNode);
            const successMessage = `Successfully disassociated node ${nodeId} with user ${user_id}`;
            logger.debug(successMessage);

            res.status(200).json({
                success: true,
                message: successMessage,
                statusCode: 200
            });
        } catch (err) {
            logger.warn(`Failed to disassociate node ${nodeId} with user ${user_id}:`, err);
            res.status(500).json({success: false, error: "Internal error: Failed to disassociate NodeID with user.", statusCode: 500});
        }
    }

}

export default UsersController;