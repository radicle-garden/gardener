import logger from "../middleware/Log"
import {Node} from "../entity/Node";
import {User} from "../entity/User";
import { AppDataSource } from "../providers/Database"
import Email from "../providers/Email.ts";
import jwt, {JwtPayload} from "jsonwebtoken";
import Config from "../providers/Config.ts";
import NodesController from "./NodesController.ts";
import {validate} from "class-validator";

// import {App} from "octokit";

class UsersController {


    public static async removeExternalNodeFrom(nodeId: string, user: User) {
        try {

            const externalUserNode = await AppDataSource.manager.findOneBy(Node, {user: user, node_id: nodeId, external: true, deleted: false} );
            if (!externalUserNode){
                logger.debug(`No external node found with node_id: ${nodeId} for user: ${user.id}`);
                return {success: false, error: `No external node found with node_id: ${nodeId} for user: ${user.id}`, statusCode: 404};
            }

            externalUserNode.deleted = true;
            await AppDataSource.manager.save(externalUserNode);

            const successMessage = `Successfully disassociated node ${nodeId} with user ${user.id}`;
            logger.debug(successMessage);

            return {
                success: true,
                message: successMessage,
                statusCode: 200
            };
        } catch (err) {
            logger.warn(`Failed to disassociate node ${nodeId} with user ${user.id}:`, err);
            return {success: false, error: `Internal error: Failed to disassociate node ${nodeId} with user ${user.id}`, statusCode: 500};
        }
    }
    public static async addExternalNodeWithAliasTo(nodeId: string, alias: string, user: User) {
        logger.debug(`Adding node alias with id: ${nodeId}`);
        const node = new Node(nodeId as string, alias as string, user, false);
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
                logger.warn(`Node ${nodeId} is already associated with another user ${existingAlias.user.id}`);
                return {
                    success: false,
                    error: "Node is already associated with another user",
                    statusCode: 409
                };
            }

            await AppDataSource.manager.save(node);

            logger.info(`Successfully associated node ${node.node_id} with this user.`);
            return {success: true, message: `Successfully associated node ${node.node_id} with this user.`, statusCode: 200};
        } catch (err) {
            logger.warn(`Failed to associate node ${node.node_id} with user ${node.user.id}:`, err);
            return {success: false, error: "Internal error: Failed to associate NodeID with user.", statusCode: 500};
        }
    }

    public static async retrieveProfileOf(user: User) {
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
                return {success: false, error: `No user found with id: ${user.id}`, statusCode: 404};
            }

            return {success: true, content: dbUser, statusCode: 200};
        }catch (err) {
            logger.warn(`Failed to update profile for user ${user.id}:`, err);
            return {success: false, error: "Internal error: Failed to update profile.", statusCode: 500};
        }
    }

    public static async updateProfileFor(user: User) {
        try {
            const dbUser = await AppDataSource.manager.findOneBy(User, {id: user.id, deleted: false});
            if (!dbUser) {
                logger.debug(`No user found with id: ${user.id}`);
                return {success: false, error: `No user found with id: ${user.id}`, statusCode: 404};
            }

            dbUser.banner_img = user.banner_img;
            dbUser.avatar_img = user.avatar_img;
            dbUser.description = user.description;

            const errors = await validate(dbUser)
            if (errors.length > 0) {
                logger.warn(`Failed to update profile for user ${user.id}:`, errors);
                return {
                    success: false,
                    error: `Failed to update profile for user ${user.id}`,
                    content: errors,
                    statusCode: 400
                };
            } else {
                await AppDataSource.manager.save(dbUser);
            }

            logger.debug(`Successfully updated profile for user ${user.id}`);

            return {
                success: true,
                message: `Successfully updated profile for user ${user.id}`,
                content: User.profileFromUser(dbUser),
                statusCode: 200
            };
        }catch (err) {
            logger.warn(`Failed to update profile for user ${user.id}:`, err);
            return {success: false, error: "Internal error: Failed to update profile.", statusCode: 500};
        }

    }
    public static async retrieveUserByHandle(username: string) {
        try {
            const user = await AppDataSource.manager.findOne(
                User,
                {
                    relations: {
                        nodes: true
                    },
                    where: {
                        handle: username,
                        deleted: false,
                        nodes: {
                            deleted: false,
                        },
                    },

                }
            );
            if (!user) {
                logger.debug(`No user found with handle: ${username}`);
                return {success: false, error: `No user found with handle: ${username}`, statusCode: 404};
            }

            return {success: true, content: User.profileFromUser(user), statusCode: 200};

        } catch (err) {
            logger.error(`Failed to retrieve user ${username}:`, err);
            return {success: false, error: "Failed to retrieve user", statusCode: 500};
        }
    }
    public static async createNewUser(handle: string, email: string, password: string) {
        try {

            const newUser = new User();
            newUser.handle = handle;
            newUser.setEmail(email);
            newUser.setPassword(password);
            newUser.deleted = false;
            logger.debug(`Creating user with handle: ${handle} and email: ${email}`);

            const errors = await validate(newUser)
            if (errors.length > 0) {
                logger.warn(`New user validation error: ${errors}`);
                return {success: false, error: `New user validation error: ${errors}`, content: null,  statusCode: 400};
            } else {
                const savedUser = await newUser.save();
                if (!savedUser) {
                    logger.warn(`Failed to save user: ${newUser}`);
                    return {success: false, error: `Failed to save user`, content: null, statusCode: 500};
                }
                const user_id = savedUser.id;

            logger.info(`New user: ${savedUser.email} signed up with id: ${user_id}`);

                if (!await Email.sendVerificationEmail(savedUser.id.toString(), savedUser.email, savedUser.handle)) {
                    logger.warn(`Failed to send email verification code to ${savedUser.email}`);
                    return {success: false, error: `Failed to send verification email`, content: null, statusCode: 500};
                }

                return {
                    success: true,
                    message: `Successfully created user with id: ${user_id}`,
                    content: savedUser,
                    statusCode: 201
                };
            }

        } catch (instErr) {
            logger.warn(`User insert error: ${instErr}`);
            return {success: false, error: `User insert error`, content: null, statusCode: 500};
        }
    }

    public static async verifyEmailAddress(jsonWebToken: string) {
        try {
            const user_to_verify = jwt.verify(jsonWebToken, Config.config().appSecret) as JwtPayload;

            const user = await AppDataSource.manager.findOneBy(User, {id: user_to_verify.id});
            if (!user) {
                logger.warn(`User not found with id: ${user_to_verify.id}`);
                return {success: false, error: `User not found`, statusCode: 404};
            }
            if(user.email_verified){
                logger.debug(`Email already verified for user: ${user.id}`);
                return {success: true, message: `Email already verified`, statusCode: 200};
            }

            user.email_verified = true
            const result = await AppDataSource.manager.save(user);
            if (!result) {
                logger.warn(`Failed to update user: ${user.id}`);
                return {success: false, error: `Failed to update user`, statusCode: 500};
            }

            const node = await NodesController.createNode(user);
            if (!node) {
                logger.warn(`Failed to create node for user: ${user.id}`);
                return {success: false, error: `Failed to create node for user: ${user.id}`, statusCode: 500};
            }

            logger.info(`Successfully verified email address for user: ${user.id}`);
            return {success: true, message: `Email verified successfully`, statusCode: 200};
        }catch(e) {
            logger.warn(`Failed to verify email address:`, e);
            return {success: false, error: `Failed to verify email address`, statusCode: 500};
        }
        
    }
}

export default UsersController;