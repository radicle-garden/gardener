import express from 'express';

import Routes from './Routes';
import Config from "./Config.ts";

import logger from "../middleware/Log"
import SQLiteStore from "connect-sqlite3";
import session from "express-session";
import {fileURLToPath} from "url";
import path from "path";
import cookieParser from "cookie-parser";
import cors from "cors";
import csrf from "csurf";
import Passport from "./Passport.ts";
import expressOasGenerator, { SPEC_OUTPUT_FILE_BEHAVIOR, HandleResponsesOptions } from 'express-oas-generator';

const SQLiteStoreSession = SQLiteStore(session);
const databaseStoragePath = Config.config().databaseStoragePath;

class Express {
    public express: express.Express;

    constructor () {
        this.express = express() as express.Express;

        // Initialize the application with or without OpenAPI generation based on environment
        if (Config.config().nodeEnv === 'development') {
            this.initWithOpenApiGenerator();
        } else {
            this.initStandard();
        }
    }

    private initStandard() {
        // Standard initialization without OpenAPI generation
        this.setupMiddleware();
        this.setupRoutes();
    }

    private initWithOpenApiGenerator() {
        logger.info('Setting up express-oas-generator for OpenAPI spec generation...');

        // Advanced setup configuration
        const options: HandleResponsesOptions = {
            swaggerDocumentOptions: {
                info: {
                    title: 'Radicle Garden API',
                    version: '1.0.0',
                    description: 'API documentation for Radicle Garden'
                }
            },
            // The predefinedSpec will be populated by the Playwright tests
            predefinedSpec: {},
            specOutputPath: './public/api-docs/swagger.json',
            specOutputFileBehavior: SPEC_OUTPUT_FILE_BEHAVIOR.PRESERVE,
            alwaysServeDocs: true,
            swaggerUiServePath: 'api-docs'
        };

        // Use the advanced setup that separates requests and responses
        expressOasGenerator.handleResponses(this.express as any, options);

        this.initStandard();

        // Register request handler (after routes)
        expressOasGenerator.handleRequests();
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
                db: 'garden_app_sessions.sqlite',
                dir: databaseStoragePath,
            }) as session.Store,
            secret: Config.config().appSecret,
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
        this.express.use(cors({
            origin: Config.config().allowedOrigins,
            credentials: true,
        }))

        this.express.use(csrf());

        this.express = Passport.setup(this.express) as express.Express;

        this.express.use(function (req, res, next) {
            res.locals.csrfToken = req.csrfToken();
            next();
        });

    }

    private setupRoutes (): void {
        this.express = Routes.setupWeb(this.express) as express.Express;
        this.express = Routes.setupApi(this.express) as express.Express;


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

        const port = Config.config().port;
        const host = Config.config().host;

        // Registering Exception / Error Handlers
        // this.express.use(ExceptionHandler.logErrors);
        // this.express.use(ExceptionHandler.clientErrorHandler);
        // this.express.use(ExceptionHandler.errorHandler);
        // this.express = ExceptionHandler.notFoundHandler(this.express);

        // Start the server on the specified port
        this.express.listen(Number(port), host, () => {
            return logger.info(`Server Listening on 'http://${host}:${port}'`);
        }).on('error', (_error) => {
            return logger.error(`Error: ${_error}`);
        });


    }
}

/** Export the express module */
export default new Express();
