import bcrypt from 'bcryptjs';
import { connectDatabase, query, getPool } from '../src/config/database.js';

const email = process.env.ADMIN_EMAIL || 'admin@denison.local';
const password = process.env.ADMIN_PASSWORD || 'denison-dev-2026';

await connectDatabase();

const hash = await bcrypt.hash(password, 10);
await query('UPDATE users SET password_hash = $1 WHERE email = $2', [hash, email]);

const { rows } = await query('SELECT email, role FROM users WHERE email = $1', [email]);
console.log({ updated: rows[0], password });

await getPool().end();

