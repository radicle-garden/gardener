import express from "express";
import logger from "../middleware/Log"
import {body, validationResult } from 'express-validator';
import fetch from "node-fetch";
import UsersController from "../controllers/UsersController.ts";
import {User} from "../entity/User.ts";
import S3 from "../providers/S3.ts";
import crypto from "crypto";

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
        if(!createdUser.success) {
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
            logger.warn("Failed to fetch GitHub user:", err);
            res.status(500).send("Failed to fetch GitHub user info.");
        }

    }

    public static async logoutUser(req: express.Request, res: express.Response): Promise<void> {
        req.logout(function(err) {
            if (err) {
                logger.warn("Failed to logout:", err);
                return err;
            }
            res.status(200).send({success: true, message: "Successfully logged out.", statusCode: 200});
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

        const result = await UsersController.updateProfileFor(user)
        res.status(result.statusCode).send(result);
    }

    /**
     * Generate a presigned URL for uploading an avatar image
     */
    public static async getAvatarPresignedUrl(req: express.Request, res: express.Response): Promise<void> {
        try {
            const user = req.user as User;
            const contentType = req.body.contentType;

            if (!contentType) {
                res.status(400).send({
                    success: false,
                    error: "Content type is required",
                    statusCode: 400
                });
                return;
            }

            // Validate content type (must be an image)
            if (!contentType.startsWith('image/')) {
                res.status(400).send({
                    success: false,
                    error: "Only image files are allowed",
                    statusCode: 400
                });
                return;
            }

            // Generate a unique filename
            const fileExtension = contentType.split('/').pop();
            const fileName = `avatars/${user.id}-${crypto.randomBytes(8).toString('hex')}.${fileExtension}`;

            // Generate presigned URL
            const { presignedUrl, fileUrl } = await S3.generatePresignedUrl(
                fileName,
                contentType
            );

            res.status(200).send({
                success: true,
                content: {
                    presignedUrl,
                    fileUrl
                },
                statusCode: 200
            });
        } catch (error) {
            logger.warn("Error generating avatar presigned URL:", error);
            res.status(500).send({
                success: false,
                error: "Failed to generate presigned URL",
                statusCode: 500
            });
        }
    }

    /**
     * Generate a presigned URL for uploading a banner image
     */
    public static async getBannerPresignedUrl(req: express.Request, res: express.Response): Promise<void> {
        try {
            const user = req.user as User;
            const contentType = req.body.contentType;

            if (!contentType) {
                res.status(400).send({
                    success: false,
                    error: "Content type is required",
                    statusCode: 400
                });
                return;
            }

            // Validate content type (must be an image)
            if (!contentType.startsWith('image/')) {
                res.status(400).send({
                    success: false,
                    error: "Only image files are allowed",
                    statusCode: 400
                });
                return;
            }

            // Generate a unique filename
            const fileExtension = contentType.split('/').pop();
            const fileName = `banners/${user.id}-${crypto.randomBytes(8).toString('hex')}.${fileExtension}`;

            // Generate presigned URL
            const { presignedUrl, fileUrl } = await S3.generatePresignedUrl(
                fileName,
                contentType
            );

            res.status(200).send({
                success: true,
                content: {
                    presignedUrl,
                    fileUrl
                },
                statusCode: 200
            });
        } catch (error) {
            logger.warn("Error generating banner presigned URL:", error);
            res.status(500).send({
                success: false,
                error: "Failed to generate presigned URL",
                statusCode: 500
            });
        }
    }

    /**
     * Update user's avatar URL after direct upload to S3
     */
    public static async updateAvatar(req: express.Request, res: express.Response): Promise<void> {
        try {
            const user = req.user as User;
            const fileUrl = req.body.fileUrl;

            if (!fileUrl) {
                res.status(400).send({
                    success: false,
                    error: "File URL is required",
                    statusCode: 400
                });
                return;
            }

            // Update user with new avatar URL
            user.avatar_img = fileUrl;
            const result = await UsersController.updateProfileFor(user);

            res.status(result.statusCode).send(result);
        } catch (error) {
            logger.warn("Error updating avatar:", error);
            res.status(500).send({
                success: false,
                error: "Failed to update avatar",
                statusCode: 500
            });
        }
    }

    /**
     * Update user's banner URL after direct upload to S3
     */
    public static async updateBanner(req: express.Request, res: express.Response): Promise<void> {
        try {
            const user = req.user as User;
            const fileUrl = req.body.fileUrl;

            if (!fileUrl) {
                res.status(400).send({
                    success: false,
                    error: "File URL is required",
                    statusCode: 400
                });
                return;
            }

            // Update user with new banner URL
            user.banner_img = fileUrl;
            const result = await UsersController.updateProfileFor(user);

            res.status(result.statusCode).send(result);
        } catch (error) {
            logger.warn("Error updating banner:", error);
            res.status(500).send({
                success: false,
                error: "Failed to update banner",
                statusCode: 500
            });
        }
    }

    public static async retrieveUser(req: express.Request, res: express.Response): Promise<void> {

        const username: string = req.params.userName;
        const result = await UsersController.retrieveUserByHandle(username);
        res.status(result.statusCode).send(result);
    }

    public static async verifyUserEmail(req: express.Request, res: express.Response): Promise<void> {
        const jsonWebToken = req.query.token

        const result = await UsersController.verifyEmailAddress(jsonWebToken.toString());
        res.status(result.statusCode).send(result);
    }
}
export default UsersRouter;
