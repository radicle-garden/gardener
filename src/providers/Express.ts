import SQLiteStore from "connect-sqlite3";
import cookieParser from "cookie-parser";
import cors from "cors";
import { doubleCsrf } from "csrf-csrf";
import express from "express";
import session from "express-session";

import logger from "@middleware/Log";
import Config from "@providers/Config";
import Passport from "@providers/Passport";
import Routes from "@providers/Routes";

const SQLiteStoreSession = SQLiteStore(session);
const databaseStoragePath = Config.config().databaseStoragePath;

const { generateCsrfToken, doubleCsrfProtection } = doubleCsrf({
  getSecret: () => Config.config().appSecret,
  getSessionIdentifier: req => req.session?.id || "",
  cookieName: "__Host-csrf",
  cookieOptions: {
    httpOnly: true,
    sameSite: "strict",
    secure: Config.config().nodeEnv === "production",
    path: "/",
  },
  getCsrfTokenFromRequest: req =>
    req.body?._csrf || (req.headers["x-csrf-token"] as string),
});

export { generateCsrfToken };

class Express {
  public express: express.Express;

  constructor() {
    this.express = express() as express.Express;
    this.initStandard();
  }

  private initStandard() {
    this.setupMiddleware();
    this.setupRoutes();
  }

  public setupMiddleware() {
    logger.info("Setting up middleware...");

    this.express.use(
      session({
        store: new SQLiteStoreSession({
          db: "garden_app_sessions.sqlite",
          dir: databaseStoragePath,
        }) as session.Store,
        secret: Config.config().appSecret,
        resave: false,
        cookie: {
          maxAge: 1209600000, // 2 weeks
        },
        saveUninitialized: false,
      }),
    );
    this.express.use(cookieParser());
    this.express.use(express.json());
    this.express.use(express.urlencoded({ extended: true }));
    this.express.use(
      cors({
        origin: Config.config().allowedOrigins,
        credentials: true,
      }),
    );
    this.express.use(doubleCsrfProtection);

    this.express = Passport.setup(this.express) as express.Express;

    this.express.use(function (req, res, next) {
      res.locals.csrfToken = generateCsrfToken(req, res);
      next();
    });
  }

  private setupRoutes(): void {
    this.express = Routes.setupApi(this.express) as express.Express;
  }

  public init(): any {
    const port = Config.config().port;
    const host = Config.config().host;

    this.express
      .listen(Number(port), host, () => {
        return logger.info(`Server Listening on 'http://${host}:${port}'`);
      })
      .on("error", _error => {
        return logger.error(`Error: ${_error}`);
      });
  }
}

export default new Express();
