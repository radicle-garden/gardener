import { Application } from 'express';

import apiRouter from './../routes/Api';
import webRouter from './../routes/Web';
import Config from "./Config.ts";
import logger from "../middleware/Log"

class Routes {

    public setupWeb(_express: Application): Application {
        logger.info('Setting up Web Routes...');
        return _express.use('/', webRouter);
    }

    public setupApi(_express: Application): Application {
        const apiPrefix = Config.config().apiPrefix;
        logger.info('Setting up API Routes...');

        return _express.use(`/${apiPrefix}`, apiRouter);
    }
}

export default new Routes;