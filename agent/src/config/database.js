import pg from 'pg';
import logger from '../utils/logger.js';

const { Pool } = pg;
let pool;

export async function connectDatabase() {
  pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
  const client = await pool.connect();
  await client.query('SELECT 1');
  client.release();
  logger.info('✅ Agent: PostgreSQL connected');
}

export function query(text, params) {
  if (!pool) throw new Error('Database not initialised');
  return pool.query(text, params);
}
