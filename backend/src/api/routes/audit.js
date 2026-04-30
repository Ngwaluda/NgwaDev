import { Router } from 'express';
import { query } from '../../config/database.js';
import { requireRole } from '../middleware/auth.js';

export const auditRouter = Router();

// GET /api/v1/audit
auditRouter.get('/', requireRole('admin'), async (req, res, next) => {
  try {
    const { userId, action, resource, limit = 100, offset = 0 } = req.query;
    let q = `SELECT al.*, u.email as user_email
             FROM audit_log al LEFT JOIN users u ON u.id = al.user_id WHERE 1=1`;
    const params = [];
    if (userId)   { params.push(userId);   q += ` AND al.user_id = $${params.length}`; }
    if (action)   { params.push(`%${action}%`); q += ` AND al.action ILIKE $${params.length}`; }
    if (resource) { params.push(resource); q += ` AND al.resource = $${params.length}`; }
    q += ` ORDER BY al.occurred_at DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(parseInt(limit), parseInt(offset));
    const { rows } = await query(q, params);
    res.json({ data: rows });
  } catch (err) { next(err); }
});
