import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../config/database.js';
import { requireRole } from '../middleware/auth.js';
import { createError } from '../utils/errors.js';
import { auditLog } from '../../services/auditService.js';

export const alertsRouter = Router();

// GET /api/v1/alerts/rules
alertsRouter.get('/rules', async (req, res, next) => {
  try {
    const { serviceId } = req.query;
    const q = serviceId
      ? `SELECT ar.*, s.name as service_name FROM alert_rules ar
         LEFT JOIN services s ON s.id = ar.service_id WHERE ar.service_id = $1 ORDER BY ar.name`
      : `SELECT ar.*, s.name as service_name FROM alert_rules ar
         LEFT JOIN services s ON s.id = ar.service_id ORDER BY ar.name`;
    const { rows } = await query(q, serviceId ? [serviceId] : []);
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// POST /api/v1/alerts/rules
const ruleSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  serviceId: z.string().uuid().optional(),
  metricType: z.string().min(1),
  threshold: z.number(),
  operator: z.enum(['gt', 'lt', 'eq', 'gte', 'lte']),
  durationS: z.number().default(60),
  severity: z.enum(['info', 'warning', 'critical']),
  channels: z.array(z.object({ type: z.string(), webhook: z.string().optional(), to: z.string().optional() })).default([]),
  enabled: z.boolean().default(true),
});

alertsRouter.post('/rules', requireRole('admin'), async (req, res, next) => {
  try {
    const data = ruleSchema.parse(req.body);
    const { rows: [rule] } = await query(
      `INSERT INTO alert_rules (name, description, service_id, metric_type, threshold, operator,
         duration_s, severity, channels, enabled, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [data.name, data.description, data.serviceId, data.metricType, data.threshold,
       data.operator, data.durationS, data.severity, JSON.stringify(data.channels),
       data.enabled, req.user.id],
    );
    await auditLog({ userId: req.user.id, action: 'alert_rule.create', resource: 'alert_rule', resourceId: rule.id });
    res.status(201).json({ data: rule });
  } catch (err) {
    if (err instanceof z.ZodError) return next(createError(400, 'Validation error', err.issues));
    next(err);
  }
});

// PATCH /api/v1/alerts/rules/:id
alertsRouter.patch('/rules/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
    const { rows: [rule] } = await query(
      'UPDATE alert_rules SET enabled = $1 WHERE id = $2 RETURNING *', [enabled, req.params.id]);
    if (!rule) return next(createError(404, 'Alert rule not found'));
    res.json({ data: rule });
  } catch (err) {
    if (err instanceof z.ZodError) return next(createError(400, 'Validation error', err.issues));
    next(err);
  }
});

// DELETE /api/v1/alerts/rules/:id
alertsRouter.delete('/rules/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const { rowCount } = await query('DELETE FROM alert_rules WHERE id = $1', [req.params.id]);
    if (!rowCount) return next(createError(404, 'Alert rule not found'));
    await auditLog({ userId: req.user.id, action: 'alert_rule.delete', resource: 'alert_rule', resourceId: req.params.id });
    res.status(204).send();
  } catch (err) { next(err); }
});

// GET /api/v1/alerts/events  — active and recent alert events
alertsRouter.get('/events', async (req, res, next) => {
  try {
    const { status = 'firing', limit = 50 } = req.query;
    const { rows } = await query(
      `SELECT ae.*, ar.name as rule_name, ar.severity, s.name as service_name
       FROM alert_events ae
       JOIN alert_rules ar ON ar.id = ae.rule_id
       LEFT JOIN services s ON s.id = ae.service_id
       WHERE ae.status = $1
       ORDER BY ae.triggered_at DESC LIMIT $2`,
      [status, parseInt(limit)]);
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// POST /api/v1/alerts/events/:id/acknowledge
alertsRouter.post('/events/:id/acknowledge', requireRole('admin', 'engineer'), async (req, res, next) => {
  try {
    const { rows: [event] } = await query(
      `UPDATE alert_events SET acknowledged = true, acknowledged_by = $1
       WHERE id = $2 RETURNING *`,
      [req.user.id, req.params.id]);
    if (!event) return next(createError(404, 'Alert event not found'));
    res.json({ data: event });
  } catch (err) { next(err); }
});
