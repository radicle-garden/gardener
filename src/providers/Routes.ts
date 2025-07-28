import { Application } from "express";

import logger from "@middleware/Log";
import Config from "@providers/Config";
import apiRouter from "@routes/Api";

class Routes {
  public setupApi(_express: Application): Application {
    const apiPrefix = Config.config().apiPrefix;
    logger.info("Setting up API Routes...");
    return _express.use(`/${apiPrefix}`, apiRouter);
  }
}

export default new Routes();
