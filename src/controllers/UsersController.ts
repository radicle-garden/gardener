import { validate } from "class-validator";
import jwt, { JwtPayload } from "jsonwebtoken";

import NodesController from "@controllers/NodesController";
import { User } from "@entity/User";
import logger from "@middleware/Log";
import Config from "@providers/Config";
import { AppDataSource } from "@providers/Database";
import Email from "@providers/Email";

class UsersController {
  public static async retrieveUserByHandle(
    username: string,
    publicProfile: boolean,
  ) {
    try {
      const user = await AppDataSource.manager.findOne(User, {
        relations: {
          nodes: true,
        },
        where: {
          handle: username,
          deleted: false,
          nodes: {
            deleted: false,
          },
        },
      });
      if (!user) {
        logger.debug(`No user found with handle: ${username}`);
        return {
          success: false,
          error: `No user found with handle: ${username}`,
          statusCode: 404,
        };
      }

      return {
        success: true,
        content: publicProfile ? User.profileFromUser(user) : user,
        statusCode: 200,
      };
    } catch (err) {
      logger.error(`Failed to retrieve user ${username}:`, err);
      return {
        success: false,
        error: "Failed to retrieve user",
        statusCode: 500,
      };
    }
  }
  public static async createNewUser(
    handle: string,
    email: string,
    password: string,
  ): Promise<{
    success: boolean;
    error?: string;
    content?: User | null;
    statusCode: number;
    message?: string;
  }> {
    try {
      const newUser = new User();
      newUser.handle = handle;
      newUser.setEmail(email);
      newUser.setPassword(password);
      newUser.deleted = false;
      logger.debug(`Creating user with handle: ${handle} and email: ${email}`);

      const errors = await validate(newUser);
      if (errors.length > 0) {
        logger.warn(`New user validation error: ${errors}`);
        return {
          success: false,
          error: `New user validation error: ${errors}`,
          content: null,
          statusCode: 400,
        };
      } else {
        const savedUser = await newUser.save();
        if (!savedUser) {
          logger.warn(`Failed to save user: ${newUser}`);
          return {
            success: false,
            error: `Failed to save user`,
            content: null,
            statusCode: 500,
          };
        }
        const user_id = savedUser.id;

        logger.info(
          `New user: ${savedUser.email} signed up with id: ${user_id}`,
        );

        if (
          !(await Email.sendVerificationEmail(
            savedUser.id.toString(),
            savedUser.email,
            savedUser.handle,
          ))
        ) {
          logger.warn(
            `Failed to send email verification code to ${savedUser.email}`,
          );
          return {
            success: false,
            error: `Failed to send verification email`,
            content: null,
            statusCode: 500,
          };
        }

        return {
          success: true,
          message: `Successfully created user with id: ${user_id}`,
          content: savedUser,
          statusCode: 201,
        };
      }
    } catch (instErr) {
      logger.warn(`User insert error: ${instErr}`);
      return {
        success: false,
        error: `User insert error`,
        content: null,
        statusCode: 500,
      };
    }
  }

  public static async verifyEmailAddress(jsonWebToken: string) {
    try {
      const user_to_verify = jwt.verify(
        jsonWebToken,
        Config.config().appSecret,
      ) as JwtPayload;

      const user = await AppDataSource.manager.findOneBy(User, {
        id: user_to_verify.id,
      });
      if (!user) {
        logger.warn(`User not found with id: ${user_to_verify.id}`);
        return { success: false, error: `User not found`, statusCode: 404 };
      }
      if (user.email_verified) {
        logger.debug(`Email already verified for user: ${user.id}`);
        return {
          success: true,
          message: `Email already verified`,
          statusCode: 200,
        };
      }

      user.email_verified = true;
      const result = await AppDataSource.manager.save(user);
      if (!result) {
        logger.warn(`Failed to update user: ${user.id}`);
        return {
          success: false,
          error: `Failed to update user`,
          statusCode: 500,
        };
      }

      const node = await NodesController.createNode(user);
      if (!node) {
        logger.warn(`Failed to create node for user: ${user.id}`);
        return {
          success: false,
          error: `Failed to create node for user: ${user.id}`,
          statusCode: 500,
        };
      }

      logger.info(`Successfully verified email address for user: ${user.id}`);
      return {
        success: true,
        message: `Email verified successfully`,
        statusCode: 200,
      };
    } catch (e) {
      logger.warn(`Failed to verify email address:`, e);
      return {
        success: false,
        error: `Failed to verify email address`,
        statusCode: 500,
      };
    }
  }
}

export default UsersController;
