import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../config/database.js';
import { createError } from '../utils/errors.js';
import logger from '../../utils/logger.js';

export const analysisRouter = Router();

// POST /api/v1/analysis/request — triggers AI RCA
analysisRouter.post('/request', async (req, res, next) => {
  try {
    const { deploymentId } = z.object({ deploymentId: z.string().uuid() }).parse(req.body);

    const { rows: [deployment] } = await query(
      `SELECT d.*, s.id as service_id FROM deployments d
       JOIN services s ON s.id = d.service_id WHERE d.id = $1`, [deploymentId]);
    if (!deployment) return next(createError(404, 'Deployment not found'));

    // Check if analysis already exists
    const { rows: [existing] } = await query(
      'SELECT id FROM analysis_results WHERE deployment_id = $1 ORDER BY created_at DESC LIMIT 1',
      [deploymentId]);
    if (existing) return res.json({ data: { analysisId: existing.id, cached: true } });

    // Call the AI agent service
    const agentUrl = process.env.AGENT_URL || 'http://agent:5000';
    const agentResp = await fetch(`${agentUrl}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deploymentId,
        serviceId: deployment.service_id,
        requestedBy: req.user.id,
      }),
    });

    if (!agentResp.ok) {
      const errBody = await agentResp.text();
      logger.error({ status: agentResp.status, body: errBody }, 'Agent analysis failed');
      return next(createError(502, 'AI analysis service error'));
    }

    const result = await agentResp.json();
    res.json({ data: result });
  } catch (err) {
    if (err instanceof z.ZodError) return next(createError(400, 'Validation error', err.issues));
    next(err);
  }
});

// GET /api/v1/analysis/:deploymentId
analysisRouter.get('/:deploymentId', async (req, res, next) => {
  try {
    const { rows: [result] } = await query(
      `SELECT ar.*, u.email as requested_by_email
       FROM analysis_results ar
       LEFT JOIN users u ON u.id = ar.requested_by
       WHERE ar.deployment_id = $1
       ORDER BY ar.created_at DESC LIMIT 1`,
      [req.params.deploymentId]);
    if (!result) return next(createError(404, 'Analysis not found'));
    res.json({ data: result });
  } catch (err) { next(err); }
});
