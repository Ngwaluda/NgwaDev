import pino from 'pino';
import { createRequire } from 'module';

const isDev = process.env.NODE_ENV !== 'production';
const require = createRequire(import.meta.url);

const logger = isDev
  ? pino({
      level: process.env.LOG_LEVEL || 'info',
      transport: {
        target: require.resolve('pino-pretty'),
        options: {
          colorize: true,
        },
      },
    })
  : pino({
      level: process.env.LOG_LEVEL || 'info',
    });

export default logger;