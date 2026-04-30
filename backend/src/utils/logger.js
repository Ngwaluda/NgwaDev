import pino from 'pino';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

const logger = pino({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  ...(process.env.NODE_ENV !== 'production' && {
    transport: {
      target: require.resolve('pino-pretty'),
      options: { colorize: true, ignore: 'pid,hostname' },
    },
  }),
});

export default logger;
