import pg from 'pg';
import logger from '../utils/logger.js';

const { Pool } = pg;

let pool;

export async function connectDatabase() {
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  pool.on('error', (err) => {
    logger.error({ err }, 'Unexpected PostgreSQL pool error');
  });

  // Test connection
  const client = await pool.connect();
  await client.query('SELECT 1');
  client.release();
  logger.info('✅ PostgreSQL connected');
}

export function query(text, params) {
  if (!pool) throw new Error('Database not initialised — call connectDatabase() first');
  return pool.query(text, params);
}

export function getPool() {
  return pool;
}
