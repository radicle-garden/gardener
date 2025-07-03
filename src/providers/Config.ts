import { Application } from 'express';
import * as path from 'path';
import * as dotenv from 'dotenv';

class Config {
    /**
     * Makes env configs available for your app
     * throughout the app's runtime
     */
    public static config() {
        const __dirname = path.resolve();

        dotenv.config({ path: path.join(__dirname, './.env') });

        const profileStoragePath = process.env.PROFILE_STORAGE_PATH;
        const systemdUnitsPath = process.env.SYSTEMD_UNITS_PATH;
        const databaseStoragePath = process.env.DATABASE_STORAGE_PATH;
        const radBinaryPath = process.env.RAD_BINARY_PATH || 'rad';
        const host = process.env.HOST || '0.0.0.0';
        const port = process.env.PORT || 3000;
        const apiPrefix = process.env.API_PREFIX || 'api';
        const logLevel = process.env.LOG_LEVEL || 'info';
        const resendApiKey = process.env.RESEND_API_KEY;
        const emailSenderAddress = process.env.EMAIL_SENDER_ADDRESS;
        const frontendUrl = process.env.FRONTEND_URL;
        const nodesConnectFQDN = process.env.NODES_CONNECT_FQDN;
        const allowedOrigins = process.env.ALLOWED_ORIGINS || ['http://localhost:5173'];
        const appSecret = process.env.APP_SECRET || 'default_secret_change_me';
        const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '15m';
        const nodeEnv = process.env.NODE_ENV || 'production';
        const s3Endpoint = process.env.S3_ENDPOINT;
        const s3Region = process.env.S3_REGION;
        const s3AccessKeyId = process.env.S3_ACCESS_KEY_ID;
        const s3SecretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
        const s3BucketName = process.env.S3_BUCKET_NAME;
        const s3PublicUrl = process.env.S3_PUBLIC_URL;


        return {
            appSecret,
            apiPrefix,
            databaseStoragePath,
            host,
            port,
            profileStoragePath,
            radBinaryPath,
            systemdUnitsPath,
            logLevel,
            resendApiKey,
            emailSenderAddress,
            jwtExpiresIn,
            frontendUrl,
            nodesConnectFQDN,
            allowedOrigins,
            nodeEnv,
            s3Endpoint,
            s3Region,
            s3AccessKeyId,
            s3SecretAccessKey,
            s3BucketName,
            s3PublicUrl
            // maxUploadLimit,
            // maxParameterLimit,
            // queueMonitor,
            // queueMonitorHttpPort
        };
    }

    /**
     * Injects your config to the app's locals
     */
    public static init (_express: Application): Application {
        _express.locals.app = this.config();
        return _express;
    }
}

export default Config;
