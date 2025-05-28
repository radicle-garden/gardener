import express from 'express';

import Routes from './Routes';
import Config from "./Config.ts";
import createError from 'http-errors';

import logger from "../middleware/Log"
import SQLiteStore from "connect-sqlite3";
import session from "express-session";
import {fileURLToPath} from "url";
import path from "path";
import cookieParser from "cookie-parser";
import csrf from "csurf";
import Passport from "./Passport.ts";

const SQLiteStoreSession = SQLiteStore(session);
const databaseStoragePath = Config.config().databaseStoragePath;

class Express {
    /**
     * Create the express object
     */
    public express: express.Application;

    /**
     * Initializes the express server
     */
    constructor () {
        this.express = express();

        this.setupMiddleware();
        this.setupRoutes();
    }

    public setupMiddleware() {
        logger.info('Setting up middleware...');

        // view engine setup
        // Set EJS as the view engine
        const __filename = fileURLToPath(import.meta.url);
        const __dirname = path.dirname(__filename);

        this.express.set('views', path.join(__dirname, '../views'));
        this.express.set('view engine', 'ejs');
        this.express.use(express.static(path.join(__dirname, '../../public')));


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
        this.express.use(session(options));
        this.express.use(cookieParser());
        this.express.use(express.json());
        this.express.use(express.urlencoded({extended: true}));

        this.express.use(csrf());

        this.express = Passport.setup(this.express);

        this.express.use(function (req, res, next) {
            res.locals.csrfToken = req.csrfToken();
            next();
        });

    }

    private setupRoutes (): void {
        this.express = Routes.setupWeb(this.express);
        this.express = Routes.setupApi(this.express);

        // catch 404 and forward to error handler
        // this.express.use(function(req, res, next) {
        //     next(createError(404));
        // });

        // error handler
        // this.express.use(function(err, req, res, next) {
        //     // set locals, only providing error in development
        //     res.locals.message = err.message;
        //     res.locals.error = req.app.get('env') === 'development' ? err : {};
        //
        //     // render the error page
        //     res.status(err.status || 500);
        //     res.render('error');
        // });

    }

    /**
     * Starts the express server
     */
    public init (): any {

        const port : string = Config.config().port;
        const host = '0.0.0.0';

        // Registering Exception / Error Handlers
        // this.express.use(ExceptionHandler.logErrors);
        // this.express.use(ExceptionHandler.clientErrorHandler);
        // this.express.use(ExceptionHandler.errorHandler);
        // this.express = ExceptionHandler.notFoundHandler(this.express);

        // Start the server on the specified port
        this.express.listen(Number(port), host, () => {
            return logger.info(`Server Listening on 'http://${host}:${port}'`);
        }).on('error', (_error) => {
            return logger.error('Error: ', _error.message);
        });


    }
}

/** Export the express module */
export default new Express();