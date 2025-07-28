import * as express from "express";
import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";

import { User } from "@entity/User";
import logger from "@middleware/Log";
import { AppDataSource } from "@providers/Database";

class Passport {
  public static setup(_express: express.Application): express.Application {
    logger.info("Setting up Passport...");

    _express.use(passport.authenticate("session"));

    passport.use(
      new LocalStrategy({ usernameField: "email" }, async function verify(
        email,
        password,
        done,
      ) {
        try {
          logger.debug(`Authenticating user with email: ${email}`);
          if (!email) {
            return done(null, false);
          }
          const user = await AppDataSource.manager.findOne(User, {
            where: { email: email, deleted: false },
            relations: { nodes: true },
          });
          if (!user) {
            logger.debug(`User not found with email: ${email}`);
            return done(null, false, { message: "User not found." });
          }

          if (!user.email_verified) {
            logger.debug(`Email not verified for user: ${email}`);
            return done(null, false, {
              message: "Please verify your email address to login.",
            });
          }

          if (user.verifyPassword(password)) {
            return done(null, user);
          } else {
            logger.debug(`Incorrect username or password for: ${email}`);
            return done(null, false, {
              message: "Incorrect username or password.",
            });
          }
        } catch (err) {
          return done(err);
        }
      }),
    );

    passport.serializeUser((user, done) => {
      const u = user as User;
      logger.debug(`serializeUser: ${u.id}`);
      done(null, u.id);
    });

    passport.deserializeUser(async (id, done) => {
      try {
        const user = await AppDataSource.manager.findOne(User, {
          where: { id: id as number, deleted: false },
          relations: { nodes: true },
        });
        if (!user) {
          return done(null, false);
        }
        return done(null, user);
      } catch (err) {
        return done(err);
      }
    });

    return _express;
  }

  public static isAuthenticated(
    req: express.Request,
    res: express.Response,
    next: () => any,
  ): any {
    if (req.user) {
      return next();
    } else {
      return res
        .status(401)
        .send({ success: false, error: "Unauthorized", statusCode: 401 });
    }
  }
}

export default Passport;
