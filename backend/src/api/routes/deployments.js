import { Router } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { query } from '../../config/database.js';
import { authenticateToken, requireRole, requireApiKey } from '../middleware/auth.js';
import { createError } from '../utils/errors.js';
import { auditLog } from '../../services/auditService.js';
import logger from '../../utils/logger.js';

export const deploymentsRouter = Router();

// GET /api/v1/deployments
deploymentsRouter.get('/', authenticateToken, async (req, res, next) => {
  try {
    const { serviceId, status, limit = 20, offset = 0 } = req.query;
    let q = `SELECT d.*, s.name as service_name, s.environment
             FROM deployments d JOIN services s ON s.id = d.service_id WHERE 1=1`;
    const params = [];
    if (serviceId) { params.push(serviceId); q += ` AND d.service_id = $${params.length}`; }
    if (status)    { params.push(status);    q += ` AND d.status = $${params.length}`; }
    q += ` ORDER BY d.started_at DESC NULLS LAST LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(parseInt(limit), parseInt(offset));
    const { rows } = await query(q, params);
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// GET /api/v1/deployments/:id
deploymentsRouter.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT d.*, s.name as service_name, s.environment
       FROM deployments d JOIN services s ON s.id = d.service_id WHERE d.id = $1`,
      [req.params.id]);
    if (!rows[0]) return next(createError(404, 'Deployment not found'));
    res.json({ data: rows[0] });
  } catch (err) { next(err); }
});

// POST /api/v1/deployments/webhook  — receives GitHub Actions events (API key auth)
const webhookSchema = z.object({
  service: z.string(),
  environment: z.enum(['dev', 'staging', 'prod']).optional(),
  version: z.string(),
  branch: z.string().optional(),
  status: z.enum(['pending', 'running', 'success', 'failed', 'cancelled']),
  triggeredBy: z.string().optional(),
  commitSha: z.string().optional(),
  commitMessage: z.string().optional(),
  pipelineUrl: z.string().url().optional(),
  dockerImage: z.string().optional(),
});

deploymentsRouter.post('/webhook', requireApiKey, async (req, res, next) => {
  try {
    const data = webhookSchema.parse(req.body);

    // Find service by name + environment
    const envFilter = data.environment ? `AND environment = $2` : '';
    const envParams = data.environment ? [data.service, data.environment] : [data.service];
    const { rows: [svc] } = await query(
      `SELECT id FROM services WHERE name = $1 ${envFilter} LIMIT 1`, envParams);

    if (!svc) {
      logger.warn({ service: data.service }, 'Webhook received for unknown service');
      return res.status(202).json({ message: 'Service not found, event ignored' });
    }

    // Upsert deployment record
    const { rows: [deployment] } = await query(
      `INSERT INTO deployments
         (service_id, version, triggered_by, trigger_type, status, started_at, commit_sha,
          commit_message, branch, pipeline_url, docker_image)
       VALUES ($1,$2,$3,'push',$4,
         CASE WHEN $4 IN ('running','pending') THEN NOW() ELSE NULL END,
         $5,$6,$7,$8,$9)
       RETURNING *`,
      [svc.id, data.version, data.triggeredBy || 'github-actions', data.status,
       data.commitSha, data.commitMessage, data.branch, data.pipelineUrl, data.dockerImage],
    );

    // If terminal state, set finished_at and duration
    if (['success', 'failed', 'cancelled'].includes(data.status)) {
      await query(
        `UPDATE deployments SET finished_at = NOW(),
         duration_ms = EXTRACT(EPOCH FROM (NOW() - started_at)) * 1000
         WHERE id = $1`, [deployment.id]);
    }

    // Emit real-time update via global broadcast (io is not directly available here —
    // the metrics collector pattern passes io via closure; in production use Redis pub/sub)
    logger.info({ deploymentId: deployment.id, status: data.status }, 'Deployment webhook processed');
    res.json({ data: { deploymentId: deployment.id } });
  } catch (err) {
    if (err instanceof z.ZodError) return next(createError(400, 'Validation error', err.issues));
    next(err);
  }
});

// POST /api/v1/deployments/:id/rollback
deploymentsRouter.post('/:id/rollback', authenticateToken, requireRole('admin', 'engineer'), async (req, res, next) => {
  try {
    const { rows: [original] } = await query(
      `SELECT d.*, s.name as service_name FROM deployments d
       JOIN services s ON s.id = d.service_id WHERE d.id = $1`, [req.params.id]);
    if (!original) return next(createError(404, 'Deployment not found'));

    // Find previous successful deployment for this service
    const { rows: [prev] } = await query(
      `SELECT version FROM deployments
       WHERE service_id = $1 AND status = 'success' AND id != $2
       ORDER BY finished_at DESC LIMIT 1`,
      [original.service_id, req.params.id]);

    const rollbackVersion = prev ? prev.version : original.version;

    const { rows: [rollback] } = await query(
      `INSERT INTO deployments
         (service_id, version, triggered_by, trigger_type, status, started_at)
       VALUES ($1, $2, $3, 'rollback', 'running', NOW()) RETURNING *`,
      [original.service_id, rollbackVersion, req.user.email],
    );

    await auditLog({
      userId: req.user.id, action: 'deployment.rollback',
      resource: 'deployment', resourceId: rollback.id,
      metadata: { originalId: req.params.id, rollbackVersion },
    });

    res.status(201).json({ data: rollback });
  } catch (err) { next(err); }
});
