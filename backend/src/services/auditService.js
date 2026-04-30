import { query } from '../config/database.js';
import logger from '../utils/logger.js';

export async function auditLog({ userId, action, resource, resourceId, metadata, ip, userAgent }) {
  try {
    await query(
      `INSERT INTO audit_log (user_id, action, resource, resource_id, metadata, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [userId || null, action, resource || null, resourceId || null,
       metadata ? JSON.stringify(metadata) : null, ip || null, userAgent || null],
    );
  } catch (err) {
    logger.error({ err }, 'Failed to write audit log');
  }
}
