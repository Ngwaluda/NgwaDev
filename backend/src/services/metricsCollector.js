import cron from 'node-cron';
import { query } from '../config/database.js';
import { getRedisClient } from '../config/redis.js';
import logger from '../utils/logger.js';

/**
 * MetricsCollector
 *
 * In production this would scrape Prometheus, CloudWatch, or a Kubernetes metrics API.
 * For the demo/dev environment, it generates realistic mock data with drift patterns
 * so the dashboard always shows live, interesting data.
 */

const METRIC_TYPES = ['cpu_usage', 'memory_usage', 'request_rate', 'error_rate', 'latency_p95'];

// Persistent "baseline" state per service so metrics drift realistically
const serviceState = new Map();

function getOrInitState(serviceId) {
  if (!serviceState.has(serviceId)) {
    serviceState.set(serviceId, {
      cpu: 20 + Math.random() * 30,
      memory: 30 + Math.random() * 40,
      requestRate: 50 + Math.random() * 200,
      errorRate: Math.random() * 2,
      latencyP95: 50 + Math.random() * 150,
    });
  }
  return serviceState.get(serviceId);
}

function drift(current, min, max, volatility = 0.05) {
  const delta = (Math.random() - 0.5) * 2 * volatility * (max - min);
  return Math.min(max, Math.max(min, current + delta));
}

function generateMetrics(serviceId, status) {
  const s = getOrInitState(serviceId);

  // Simulate degraded/unhealthy services having worse metrics
  const errorMultiplier = status === 'degraded' ? 5 : status === 'unhealthy' ? 15 : 1;

  s.cpu = drift(s.cpu, 5, 95, 0.08);
  s.memory = drift(s.memory, 10, 90, 0.04);
  s.requestRate = drift(s.requestRate, 10, 500, 0.06);
  s.errorRate = drift(s.errorRate * errorMultiplier, 0, 20, 0.1) / errorMultiplier;
  s.latencyP95 = drift(s.latencyP95, 10, 2000, 0.08);

  return {
    cpu_usage: parseFloat(s.cpu.toFixed(2)),
    memory_usage: parseFloat(s.memory.toFixed(2)),
    request_rate: parseFloat(s.requestRate.toFixed(1)),
    error_rate: parseFloat(s.errorRate.toFixed(3)),
    latency_p95: parseFloat(s.latencyP95.toFixed(1)),
  };
}

export function startMetricsCollector(io) {
  logger.info('📊 Starting metrics collector (every 15s)');

  // Run immediately on start, then every 15 seconds
  collectAndBroadcast(io);
  cron.schedule('*/15 * * * * *', () => collectAndBroadcast(io));

  // Nightly log pruning (keep 30 days)
  cron.schedule('0 2 * * *', async () => {
    try {
      const { rowCount } = await query(
        `DELETE FROM logs WHERE logged_at < NOW() - INTERVAL '30 days'`,
      );
      logger.info(`🧹 Pruned ${rowCount} old log entries`);
    } catch (err) {
      logger.error({ err }, 'Log pruning failed');
    }
  });

  // Nightly metric pruning (keep 90 days)
  cron.schedule('0 3 * * *', async () => {
    try {
      const { rowCount } = await query(
        `DELETE FROM metrics WHERE recorded_at < NOW() - INTERVAL '90 days'`,
      );
      logger.info(`🧹 Pruned ${rowCount} old metric records`);
    } catch (err) {
      logger.error({ err }, 'Metric pruning failed');
    }
  });
}

async function collectAndBroadcast(io) {
  try {
    const { rows: services } = await query('SELECT id, name, status FROM services');
    if (!services.length) return;

    const redis = getRedisClient();
    const inserts = [];
    const broadcastPayloads = [];

    for (const svc of services) {
      const metrics = generateMetrics(svc.id, svc.status);

      // Cache latest snapshot in Redis (5-minute TTL)
      await redis.setEx(
        `metrics:latest:${svc.id}`,
        300,
        JSON.stringify({ ...metrics, collectedAt: new Date().toISOString() }),
      );

      // Prepare bulk insert
      for (const [type, value] of Object.entries(metrics)) {
        inserts.push({ serviceId: svc.id, type, value });
      }

      broadcastPayloads.push({ serviceId: svc.id, name: svc.name, metrics });
    }

    // Bulk insert metrics
    if (inserts.length) {
      const values = inserts
        .map((_, i) => `($${i * 3 + 1}, $${i * 3 + 2}, $${i * 3 + 3})`)
        .join(', ');
      const params = inserts.flatMap((r) => [r.serviceId, r.type, r.value]);
      await query(
        `INSERT INTO metrics (service_id, metric_type, value) VALUES ${values}`,
        params,
      );
    }

    // Broadcast to subscribed WebSocket clients
    for (const payload of broadcastPayloads) {
      io.to(`service:${payload.serviceId}`).emit('metrics:tick', payload);
    }

    // Also broadcast summary to the global room
    io.to('global').emit('metrics:summary', {
      services: broadcastPayloads.map((p) => ({ serviceId: p.serviceId, name: p.name, metrics: p.metrics })),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    logger.error({ err }, 'Metrics collection failed');
  }
}
