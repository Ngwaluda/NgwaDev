import cron from 'node-cron';
import { query } from '../config/database.js';
import { getRedisClient } from '../config/redis.js';
import logger from '../utils/logger.js';

export function startAlertEvaluator(io) {
  logger.info('🔔 Starting alert evaluator (every 30s)');
  cron.schedule('*/30 * * * * *', () => evaluateRules(io));
}

async function evaluateRules(io) {
  try {
    const { rows: rules } = await query(
      `SELECT ar.*, s.name as service_name
       FROM alert_rules ar
       JOIN services s ON s.id = ar.service_id
       WHERE ar.enabled = true`,
    );

    for (const rule of rules) {
      const redis = getRedisClient();
      const cached = await redis.get(`metrics:latest:${rule.service_id}`).catch(() => null);
      if (!cached) continue;

      const metrics = JSON.parse(cached);
      const value = metrics[rule.metric_type];
      if (value === undefined) continue;

      const breached = evalOperator(value, rule.operator, rule.threshold);
      const firingKey = `alert:firing:${rule.id}`;
      const alreadyFiring = await redis.exists(firingKey);

      if (breached && !alreadyFiring) {
        // Fire new alert
        const { rows: [event] } = await query(
          `INSERT INTO alert_events (rule_id, service_id, value, status)
           VALUES ($1, $2, $3, 'firing') RETURNING id`,
          [rule.id, rule.service_id, value],
        );
        await redis.setEx(firingKey, 300, event.id);

        const payload = {
          id: event.id,
          ruleId: rule.id,
          ruleName: rule.name,
          serviceId: rule.service_id,
          serviceName: rule.service_name,
          severity: rule.severity,
          metricType: rule.metric_type,
          value,
          threshold: rule.threshold,
          firedAt: new Date().toISOString(),
        };

        io.to('global').emit('alert:fired', payload);
        logger.warn({ alert: payload }, 'Alert fired');

      } else if (!breached && alreadyFiring) {
        // Resolve
        const eventId = await redis.get(firingKey);
        await query(
          `UPDATE alert_events SET status = 'resolved', resolved_at = NOW() WHERE id = $1`,
          [eventId],
        );
        await redis.del(firingKey);
        io.to('global').emit('alert:resolved', { alertId: eventId, ruleId: rule.id });
        logger.info({ ruleId: rule.id }, 'Alert resolved');
      }
    }
  } catch (err) {
    logger.error({ err }, 'Alert evaluation failed');
  }
}

function evalOperator(value, operator, threshold) {
  switch (operator) {
    case 'gt':  return value > threshold;
    case 'gte': return value >= threshold;
    case 'lt':  return value < threshold;
    case 'lte': return value <= threshold;
    case 'eq':  return value === threshold;
    default:    return false;
  }
}
