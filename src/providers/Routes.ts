import { Application } from 'express';

import apiRouter from './../routes/Api';
import Config from "./Config.ts";
import logger from "../middleware/Log"

class Routes {

    public setupApi(_express: Application): Application {
        const apiPrefix = Config.config().apiPrefix;
        logger.info('Setting up API Routes...');

        return _express.use(`/${apiPrefix}`, apiRouter);
    }
}

export default new Routes;