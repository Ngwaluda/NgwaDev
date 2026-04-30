import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../config/database.js';
import { createError } from '../utils/errors.js';

export const logsRouter = Router();

// GET /api/v1/logs
logsRouter.get('/', async (req, res, next) => {
  try {
    const { serviceId, deploymentId, level, from, to, search, limit = 100, offset = 0 } = req.query;
    let q = 'SELECT * FROM logs WHERE 1=1';
    const params = [];
    if (serviceId)    { params.push(serviceId);    q += ` AND service_id = $${params.length}`; }
    if (deploymentId) { params.push(deploymentId); q += ` AND deployment_id = $${params.length}`; }
    if (level)        { params.push(level);        q += ` AND level = $${params.length}`; }
    if (from)         { params.push(from);         q += ` AND logged_at >= $${params.length}`; }
    if (to)           { params.push(to);           q += ` AND logged_at <= $${params.length}`; }
    if (search)       { params.push(`%${search}%`); q += ` AND message ILIKE $${params.length}`; }
    q += ` ORDER BY logged_at DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(parseInt(limit), parseInt(offset));
    const { rows } = await query(q, params);
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// POST /api/v1/logs — ingest logs from services
const ingestSchema = z.object({
  serviceId: z.string().uuid(),
  deploymentId: z.string().uuid().optional(),
  level: z.enum(['debug', 'info', 'warn', 'error', 'fatal']),
  message: z.string().min(1),
  source: z.string().optional(),
  metadata: z.record(z.unknown()).optional(),
});

logsRouter.post('/', async (req, res, next) => {
  try {
    const data = Array.isArray(req.body) ? req.body : [req.body];
    const validated = data.map(d => ingestSchema.parse(d));

    if (validated.length === 1) {
      const d = validated[0];
      await query(
        `INSERT INTO logs (service_id, deployment_id, level, message, source, metadata)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [d.serviceId, d.deploymentId, d.level, d.message, d.source,
         d.metadata ? JSON.stringify(d.metadata) : null],
      );
    } else {
      const values = validated.map((_, i) =>
        `($${i*6+1},$${i*6+2},$${i*6+3},$${i*6+4},$${i*6+5},$${i*6+6})`).join(',');
      const params = validated.flatMap(d =>
        [d.serviceId, d.deploymentId, d.level, d.message, d.source,
         d.metadata ? JSON.stringify(d.metadata) : null]);
      await query(
        `INSERT INTO logs (service_id, deployment_id, level, message, source, metadata) VALUES ${values}`,
        params);
    }

    res.status(201).json({ message: `${validated.length} log(s) ingested` });
  } catch (err) {
    if (err instanceof z.ZodError) return next(createError(400, 'Validation error', err.issues));
    next(err);
  }
});

// GET /api/v1/logs/stats — log counts by level for a service
logsRouter.get('/stats', async (req, res, next) => {
  try {
    const { serviceId, hours = 24 } = req.query;
    if (!serviceId) return next(createError(400, 'serviceId is required'));
    const { rows } = await query(
      `SELECT level, COUNT(*) as count
       FROM logs
       WHERE service_id = $1 AND logged_at > NOW() - INTERVAL '${parseInt(hours)} hours'
       GROUP BY level ORDER BY count DESC`,
      [serviceId]);
    res.json({ data: rows });
  } catch (err) { next(err); }
});
