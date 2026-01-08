import * as dotenv from "dotenv";
import { Application } from "express";
import * as path from "path";

class Config {
  public static config() {
    const __dirname = path.resolve();

    dotenv.config({ path: path.join(__dirname, "./.env") });

    const profileStoragePath = process.env.PROFILE_STORAGE_PATH;
    const databaseStoragePath = process.env.DATABASE_STORAGE_PATH;
    const radBinaryPath = process.env.RAD_BINARY_PATH || "rad";
    const host = process.env.HOST || "0.0.0.0";
    const port = process.env.PORT || 3000;
    const apiPrefix = process.env.API_PREFIX || "api";
    const logLevel = process.env.LOG_LEVEL || "info";
    const resendApiKey = process.env.RESEND_API_KEY;
    const emailSenderAddress = process.env.EMAIL_SENDER_ADDRESS;
    const frontendUrl = process.env.FRONTEND_URL;
    const nodesConnectFQDN = process.env.NODES_CONNECT_FQDN;
    const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(",") ?? [
      "http://localhost:5173",
    ];
    const appSecret = process.env.APP_SECRET || "default_secret_change_me";
    const jwtExpiresIn = process.env.JWT_EXPIRES_IN || "15m";
    const nodeEnv = process.env.NODE_ENV || "production";
    const dockerHost = process.env.DOCKER_HOST || "unix:///var/run/docker.sock";
    const radicleNodeContainer =
      process.env.RADICLE_NODE_CONTAINER ||
      "quay.io/radicle_garden/radicle-node:1.5.0";
    const radicleHttpdContainer =
      process.env.RADICLE_HTTPD_CONTAINER ||
      "quay.io/radicle_garden/radicle-httpd:0.22.0";

    return {
      appSecret,
      apiPrefix,
      databaseStoragePath,
      host,
      port,
      profileStoragePath,
      radBinaryPath,
      logLevel,
      resendApiKey,
      emailSenderAddress,
      jwtExpiresIn,
      frontendUrl,
      nodesConnectFQDN,
      allowedOrigins,
      nodeEnv,
      dockerHost,
      radicleNodeContainer,
      radicleHttpdContainer,
    };
  }

  public static init(_express: Application): Application {
    _express.locals.app = this.config();
    return _express;
  }
}

export default Config;
