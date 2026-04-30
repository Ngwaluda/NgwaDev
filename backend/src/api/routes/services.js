import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../config/database.js';
import { getRedisClient } from '../../config/redis.js';
import { requireRole } from '../middleware/auth.js';
import { createError } from '../utils/errors.js';
import { auditLog } from '../../services/auditService.js';

export const servicesRouter = Router();

// GET /api/v1/services
servicesRouter.get('/', async (req, res, next) => {
  try {
    const { environment, status } = req.query;
    let q = 'SELECT * FROM services WHERE 1=1';
    const params = [];
    if (environment) { params.push(environment); q += ` AND environment = $${params.length}`; }
    if (status)      { params.push(status);      q += ` AND status = $${params.length}`; }
    q += ' ORDER BY environment, name';
    const { rows } = await query(q, params);
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// GET /api/v1/services/:id
servicesRouter.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await query('SELECT * FROM services WHERE id = $1', [req.params.id]);
    if (!rows[0]) return next(createError(404, 'Service not found'));
    res.json({ data: rows[0] });
  } catch (err) { next(err); }
});

// GET /api/v1/services/:id/metrics
servicesRouter.get('/:id/metrics', async (req, res, next) => {
  try {
    const { metricType, from, to, limit = 120 } = req.query;
    let q = `SELECT * FROM metrics WHERE service_id = $1`;
    const params = [req.params.id];
    if (metricType) { params.push(metricType); q += ` AND metric_type = $${params.length}`; }
    if (from)       { params.push(from);       q += ` AND recorded_at >= $${params.length}`; }
    if (to)         { params.push(to);         q += ` AND recorded_at <= $${params.length}`; }
    q += ` ORDER BY recorded_at DESC LIMIT $${params.length + 1}`;
    params.push(parseInt(limit));
    const { rows } = await query(q, params);
    res.json({ data: rows.reverse() });
  } catch (err) { next(err); }
});

// GET /api/v1/services/:id/metrics/latest (from Redis cache)
servicesRouter.get('/:id/metrics/latest', async (req, res, next) => {
  try {
    const redis = getRedisClient();
    const cached = await redis.get(`metrics:latest:${req.params.id}`);
    if (!cached) return res.json({ data: null });
    res.json({ data: JSON.parse(cached) });
  } catch (err) { next(err); }
});

// POST /api/v1/services (admin only)
const createServiceSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  team: z.string().optional(),
  environment: z.enum(['dev', 'staging', 'prod']),
  cluster: z.string().min(1),
  namespace: z.string().default('default'),
  repoUrl: z.string().url().optional(),
  tags: z.array(z.string()).default([]),
});

servicesRouter.post('/', requireRole('admin'), async (req, res, next) => {
  try {
    const data = createServiceSchema.parse(req.body);
    const { rows: [svc] } = await query(
      `INSERT INTO services (name, description, team, environment, cluster, namespace, repo_url, tags)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [data.name, data.description, data.team, data.environment, data.cluster,
       data.namespace, data.repoUrl, data.tags],
    );
    await auditLog({ userId: req.user.id, action: 'service.create', resource: 'service', resourceId: svc.id });
    res.status(201).json({ data: svc });
  } catch (err) {
    if (err instanceof z.ZodError) return next(createError(400, 'Validation error', err.issues));
    next(err);
  }
});

// PATCH /api/v1/services/:id/status
servicesRouter.patch('/:id/status', requireRole('admin', 'engineer'), async (req, res, next) => {
  try {
    const { status } = z.object({ status: z.enum(['healthy', 'degraded', 'unhealthy', 'unknown']) }).parse(req.body);
    const { rows: [svc] } = await query(
      `UPDATE services SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [status, req.params.id],
    );
    if (!svc) return next(createError(404, 'Service not found'));
    res.json({ data: svc });
  } catch (err) {
    if (err instanceof z.ZodError) return next(createError(400, 'Validation error', err.issues));
    next(err);
  }
});

// DELETE /api/v1/services/:id
servicesRouter.delete('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const { rowCount } = await query('DELETE FROM services WHERE id = $1', [req.params.id]);
    if (!rowCount) return next(createError(404, 'Service not found'));
    await auditLog({ userId: req.user.id, action: 'service.delete', resource: 'service', resourceId: req.params.id });
    res.status(204).send();
  } catch (err) { next(err); }
});
