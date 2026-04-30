import { createClient } from 'redis';
import logger from '../utils/logger.js';

let client;

export async function connectRedis() {
  client = createClient({
    url: process.env.REDIS_URL,
    socket: { reconnectStrategy: (retries) => Math.min(retries * 100, 3000) },
  });

  client.on('error', (err) => logger.error({ err }, 'Redis client error'));
  client.on('reconnecting', () => logger.warn('Redis reconnecting...'));

  await client.connect();
  logger.info('✅ Redis connected');
}

export function getRedisClient() {
  if (!client) throw new Error('Redis not initialised — call connectRedis() first');
  return client;
}
