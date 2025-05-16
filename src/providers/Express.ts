import express from 'express';

import Routes from './Routes';
import Http from "../middleware/Http.js";
import Config from "./Config.ts";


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

    private setupMiddleware (): void {
        this.express = Http.setup(this.express);
    }

    private setupRoutes (): void {
        // this.express = Routes.setupWeb(this.express);
        this.express = Routes.setupApi(this.express);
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
            return console.log('\x1b[33m%s\x1b[0m', `Server Listening on 'http://${host}:${port}'`);
        }).on('error', (_error) => {
            return console.log('Error: ', _error.message);
        });


    }
}

/** Export the express module */
export default new Express();