import express from "express";
import { query, validationResult } from 'express-validator';
import fetch from "node-fetch";
import dbInstance from "../providers/Database";
import logger from "../middleware/Log"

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



}

export default UsersController;