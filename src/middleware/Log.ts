import winston, {format} from 'winston';
import Config from "../providers/Config.ts";

const _logger: winston.Logger = winston.createLogger({
    transports: [
        new winston.transports.Console(
            {
                format: format.combine(
                    format.timestamp(),
                    format.uncolorize(),
                    format.json()
                ),
                level: Config.config().logLevel,
            },
        ),
    ],
});


export default _logger;