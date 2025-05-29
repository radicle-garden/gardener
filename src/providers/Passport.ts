import passport from 'passport';
import { Strategy as LocalStrategy } from 'passport-local';
import logger from "../middleware/Log"

import { AppDataSource } from "./Database"
import * as express from "express";
import {User} from "../entity/User.ts";



class Passport {
    public static setup(_express: express.Application): express.Application {
        logger.info('Setting up Passport...');

        // _express.use(passport.initialize());
        _express.use(passport.authenticate('session'));

        passport.use(new LocalStrategy({ usernameField: "email"}, async function verify (email, password, done) {
            try {
                logger.debug(`Authenticating user with email: ${email}`);
                if (!email) { return done(null, false) }
                const user = await AppDataSource.manager.findOne(
                    User,
                    { where: {email: email, deleted: false},
                     relations: { nodes: true }
                    }
                );
                if (!user) {
                    logger.debug(`User not found with email: ${email}`);
                    return done(null, false, { message: 'User not found.' });
                }

                if (!user.email_verified) {
                    logger.debug(`Email not verified for user: ${email}`);
                    return done(null, false, {message: 'Please verify your email address to login.'});
                }

                if (user.verifyPassword(password)) {
                    return done(null, user);
                } else {
                    logger.debug(`Incorrect username or password for: ${email}`);
                    return done(null, false, { message: 'Incorrect username or password.' });
                }

            } catch (err) {
                return done(err);
            }

        }));


        passport.serializeUser(function(user: User, done){
            process.nextTick(function() {
                logger.debug(`serializeUser: ${user.id}`);
                done(null, user);
            });
        });

        passport.deserializeUser(function (user: User, done) {
            process.nextTick(function() {
                logger.debug(`deSerializeUser: ${user.id}`);
                // const dbUser = AppDataSource.manager.findOneBy(User, {id: user.id})
                return done(null, user);
            });
        });


        return _express;
    }

    public static isAuthenticated (req: express.Request, res: express.Response, next: () => any): any {
        logger.debug("auth check");
        if (req.user) {
            return next();
        } else {
            return res.redirect('/login');
        }
    }
}

export default Passport;