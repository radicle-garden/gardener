import * as express from 'express';
import session from 'express-session';

// import Passport from '../providers/Passport';

import SQLiteStore from 'connect-sqlite3';
import Config from "../providers/Config.ts";
const SQLiteStoreSession = SQLiteStore(session);
const databaseStoragePath = Config.config().databaseStoragePath;

import logger from '../middleware/Log';

class Http {

    private static requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
        if (req.session && req.session.token) {
            next(); // user is authenticated, proceed to the route
        } else {
            res.redirect("/");
        }
    }

    public static setup(_express: express.Application): express.Application {
        logger.info('Setting up HTTP middleware...');

        const options = {
            store: new SQLiteStoreSession({
                db: 'gardener_app_sessions.sqlite',
                dir: databaseStoragePath,
            }) as session.Store,
            secret: Config.config().sessionStoreSecret,
            resave: false,
            cookie: {
                maxAge: 1209600000 // 2 weeks
            },
            saveUninitialized: false,
        };
        _express.use(session(options));

    _express.use(express.json());


        // _express = Passport.mountPackage(_express);

        return _express;
    }
}

export default Http;