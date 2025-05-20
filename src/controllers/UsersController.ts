import express from "express";
import { query, validationResult } from 'express-validator';
import fetch from "node-fetch";
import dbInstance from "../providers/Database";
import logger from "../middleware/Log"
import Node from "../models/Node.ts";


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

            const insertUser = `
                INSERT INTO users (
                    email, password_hash
                ) VALUES (?, ?)
            `;

            const user = await (await dbInstance()).run(
                insertUser,
                [
                    email,
                    password
                ]
            );
            const user_id = user.lastID;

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
        const userId = req.params.userId;

        try {
            const selectUserNodes = `
                SELECT nodes.id,
                       nodes.node_id,
                       nodes.did,
                       nodes.alias,
                       nodes.ssh_public_key,
                       nodes.user_id,
                       nodes.deleted
                FROM nodes,
                     users
                WHERE nodes.user_id = users.id
                  AND users.id = ?
            `;

            const nodes = await (await dbInstance()).all<Array<Node>>(
                selectUserNodes,
                [userId]
            );

            if (!nodes || nodes.length == 0) {
                logger.debug(`No nodes found for user ${userId}`);
                res.status(404).json({success: false, error: `No nodes found for user ${userId}`, statusCode: 404});
                return;
            }

            res.status(200).json({success: true, nodes: nodes, statusCode: 200});
        } catch (err) {
            logger.error(`Failed to retrieve nodes for user ${userId}:`, err);
            res.status(500).json({success: false, error: "Failed to retrieve nodes", statusCode: 500});
        }
    }

    public static async retrieveAlsoKnownAs(req: express.Request, res: express.Response): Promise<void> {
        const userId = req.params.userId;

        try {
            const selectAlsoKnownAs = `
                SELECT *
                FROM external_nodes
                WHERE user_id = ?
            `;

            const nodes = await (await dbInstance()).all(
                selectAlsoKnownAs,
                [userId]
            );

            if (!nodes || nodes.length == 0) {
                logger.debug(`No external nodes found for user ${userId}`);
                res.status(404).json({success: false, error: `No external nodes found for user ${userId}`, statusCode: 404});
                return;
            }

            res.status(200).json({success: true, nodes: nodes, statusCode: 200});
        } catch (err) {
            logger.error(`Failed to retrieve external nodes for user ${userId}:`, err);
            res.status(500).json({success: false, error: "Failed to retrieve external nodes", statusCode: 500});
        }
    }

    public static async addUserAlias(req: express.Request, res: express.Response): Promise<void> {
        const node = new Node(req.query.nodeId as string, req.query.alias as string, Number(req.params.userId), false);

        try {
            const db = await dbInstance();

            const checkExisting = `
                SELECT user_id
                FROM external_nodes
                WHERE node_id = ?
                  AND deleted = false
            `;

            const existing = await db.get(checkExisting, [node.nodeId]);
            if (existing) {
                res.status(409).json({
                    success: false,
                    error: "Node is already associated with another user",
                    statusCode: 409
                });
                return;
            }


            const updateUserNodes = `
                INSERT INTO external_nodes(node_id, did, alias, user_id, ssh_public_key, deleted)
                VALUES (?, ?, ?, ?, ?, false)
            `;
            await db.run(
                updateUserNodes,
                [node.nodeId, node.didKey, node.alias, node.userId, node.sshPublicKey ]
            );
            res.status(200).json({success: true, message: `Successfully associated node ${node.nodeId} with this user.`, statusCode: 200});
        } catch (err) {
            logger.warn(`Failed to associate node ${node.nodeId} with user ${node.userId}:`, err);
            res.status(500).json({success: false, error: "Internal error: Failed to associate NodeID with user.", statusCode: 500});
        }
    }

    public static async removeUserAlias(req: express.Request, res: express.Response): Promise<void> {
        const userId = req.params.userId;
        const nodeId = req.query.nodeId;

        try {
            const db = await dbInstance();

            const updateUserNodes = `
                UPDATE external_nodes
                SET deleted = true
                WHERE node_id = ?
                  AND user_id = ?
                  AND deleted = false
            `;
            await db.run(
                updateUserNodes,
                [nodeId, userId]
            );
            res.status(200).json({
                success: true,
                message: `Successfully disassociated node ${nodeId} from user ${userId}`,
                statusCode: 200
            });
        } catch (err) {
            logger.warn(`Failed to disassociate node ${nodeId} with user ${userId}:`, err);
            res.status(500).json({success: false, error: "Internal error: Failed to disassociate NodeID with user.", statusCode: 500});
        }
    }

}

export default UsersController;