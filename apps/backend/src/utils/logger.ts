import winston from 'winston';

const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// File transports are dev-only: on Render (and similar hosts) the working
// directory's filesystem is more restrictive than local dev, and this
// constructor runs during the very first import in index.ts — before that
// file's uncaughtException/unhandledRejection handlers exist. A throw here
// previously killed the process with zero log output and no open port ever
// bound (see index.ts's comment on those handlers). Console output is what
// hosting platforms actually capture, so file transports add startup risk
// for no production benefit.
const transports: winston.transport[] = [];

if (process.env.NODE_ENV !== 'production') {
  transports.push(
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
      ),
    }),
    new winston.transports.File({
      filename: 'logs/combined.log',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
      ),
    })
  );
}

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: logFormat,
  defaultMeta: { service: 'budget-managing-backend' },
  transports,
});

logger.add(
  new winston.transports.Console({
    format:
      process.env.NODE_ENV === 'production'
        ? winston.format.combine(winston.format.timestamp(), winston.format.json())
        : winston.format.combine(winston.format.colorize(), winston.format.simple()),
  })
);

export const loggerStream = {
  write: (message: string) => {
    logger.info(message.trim());
  },
};
