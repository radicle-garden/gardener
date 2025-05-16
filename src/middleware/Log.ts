import winston, {format} from 'winston';

const _logger: winston.Logger = winston.createLogger({
    transports: [
        new winston.transports.Console({
            format: format.combine(
                format.timestamp(),
                format.uncolorize(),
                format.json()
            )
        }),
    ],
});


export default _logger;