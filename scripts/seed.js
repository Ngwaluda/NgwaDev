#!/usr/bin/env node
/**
 * Denison — Demo Data Seeder
 * Populates the database with realistic services, deployments, logs,
 * metrics, alert rules, and alert events for a convincing demo.
 */
import 'dotenv/config';
import pg from 'pg';

const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const SERVICES = [
  { name: 'api-gateway',       description: 'Public-facing API gateway and rate limiter', team: 'Platform',  environment: 'prod',    cluster: 'prod-eks-us-east-1',    namespace: 'api',         status: 'healthy',   tags: ['critical','external','lb'] },
  { name: 'user-service',      description: 'User auth, profiles, and session management', team: 'Identity',  environment: 'prod',    cluster: 'prod-eks-us-east-1',    namespace: 'identity',    status: 'healthy',   tags: ['auth','pii'] },
  { name: 'payment-service',   description: 'Payment processing, billing, and invoicing', team: 'Commerce',  environment: 'prod',    cluster: 'prod-eks-us-east-1',    namespace: 'commerce',    status: 'degraded',  tags: ['critical','pci','revenue'] },
  { name: 'notification-svc',  description: 'Email, SMS, push notifications dispatch',    team: 'Platform',  environment: 'prod',    cluster: 'prod-eks-us-east-1',    namespace: 'platform',    status: 'healthy',   tags: ['async','email','sms'] },
  { name: 'analytics-worker',  description: 'Event ingestion and data pipeline worker',   team: 'Data',      environment: 'prod',    cluster: 'prod-eks-us-east-1',    namespace: 'data',        status: 'healthy',   tags: ['batch','kafka'] },
  { name: 'search-service',    description: 'Elasticsearch-backed product search',        team: 'Commerce',  environment: 'prod',    cluster: 'prod-eks-us-east-1',    namespace: 'commerce',    status: 'healthy',   tags: ['elasticsearch'] },
  { name: 'inventory-service', description: 'Stock levels and warehouse management',      team: 'Commerce',  environment: 'prod',    cluster: 'prod-eks-us-east-1',    namespace: 'commerce',    status: 'healthy',   tags: ['inventory'] },
  { name: 'api-gateway',       description: 'Staging API gateway',                        team: 'Platform',  environment: 'staging', cluster: 'staging-eks-us-east-1', namespace: 'api',         status: 'healthy',   tags: ['staging'] },
  { name: 'user-service',      description: 'Staging user service',                       team: 'Identity',  environment: 'staging', cluster: 'staging-eks-us-east-1', namespace: 'identity',    status: 'unhealthy', tags: ['staging'] },
  { name: 'payment-service',   description: 'Staging payment service',                    team: 'Commerce',  environment: 'staging', cluster: 'staging-eks-us-east-1', namespace: 'commerce',    status: 'healthy',   tags: ['staging'] },
  { name: 'api-gateway',       description: 'Dev API gateway',                            team: 'Platform',  environment: 'dev',     cluster: 'dev-eks-us-east-1',     namespace: 'default',     status: 'healthy',   tags: ['dev'] },
  { name: 'user-service',      description: 'Dev user service',                           team: 'Identity',  environment: 'dev',     cluster: 'dev-eks-us-east-1',     namespace: 'default',     status: 'healthy',   tags: ['dev'] },
];

const LOG_TEMPLATES = [
  { level: 'info',  messages: [
    'Request processed successfully', 'Cache hit for key user:session:{id}',
    'Database query completed in {ms}ms', 'Health check passed',
    'Worker job {id} completed', 'Connection pool: {n}/20 active',
  ]},
  { level: 'warn',  messages: [
    'Slow query detected: {ms}ms exceeded threshold', 'Redis cache miss for key: metrics:{id}',
    'Retry attempt {n}/3 for external API call', 'Memory usage at 72% of limit',
    'Rate limit approaching for client {id}', 'Circuit breaker half-open, testing upstream',
  ]},
  { level: 'error', messages: [
    'Failed to connect to downstream service: ECONNREFUSED', 'Unhandled promise rejection in worker thread',
    'JWT verification failed: TokenExpiredError', 'Database connection timed out after 5000ms',
    'Payment gateway returned 503 Service Unavailable', 'OOMKilled: container exceeded memory limit',
  ]},
  { level: 'debug', messages: [
    'Incoming request: GET /api/v1/users/{id}', 'Auth middleware: token validated for user {id}',
    'Cache write: metrics:latest:{id} TTL=300', 'GraphQL resolver: services query resolved in {ms}ms',
  ]},
];

function randomFrom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function randomInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function ago(minutes) { return new Date(Date.now() - minutes * 60 * 1000); }
function fillTemplate(msg) {
  return msg
    .replace('{id}',  Math.random().toString(36).slice(2, 10))
    .replace('{ms}',  randomInt(50, 2000))
    .replace('{n}',   randomInt(1, 3));
}

async function seed() {
  const client = await pool.connect();
  console.log('\n🌱 Denison Seeder\n');

  try {
    // ── Services ──────────────────────────────────────────────────────────
    console.log('Seeding services…');
    const serviceIds = [];
    for (const svc of SERVICES) {
      const { rows: [existing] } = await client.query(
        'SELECT id FROM services WHERE name = $1 AND environment = $2', [svc.name, svc.environment]);
      if (existing) { serviceIds.push({ id: existing.id, ...svc }); continue; }
      const { rows: [s] } = await client.query(
        `INSERT INTO services (name, description, team, environment, cluster, namespace, status, tags)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [svc.name, svc.description, svc.team, svc.environment, svc.cluster, svc.namespace, svc.status, svc.tags]);
      serviceIds.push({ id: s.id, ...svc });
    }
    console.log(`  ✅ ${serviceIds.length} services`);

    // ── Metrics ───────────────────────────────────────────────────────────
    console.log('Seeding metrics (90 days history)…');
    const METRIC_TYPES = ['cpu_usage','memory_usage','request_rate','error_rate','latency_p95'];
    let metricCount = 0;

    for (const svc of serviceIds.slice(0, 7)) { // prod services only
      const baseState = {
        cpu_usage:    20 + Math.random() * 40,
        memory_usage: 25 + Math.random() * 45,
        request_rate: 40 + Math.random() * 200,
        error_rate:   Math.random() * 1.5,
        latency_p95:  60 + Math.random() * 200,
      };

      // Write one record per 15-minute window for 90 days
      const INTERVALS = 90 * 24 * 4; // 4 per hour
      const rows = [];

      for (let i = INTERVALS; i >= 0; i -= 1) {
        const ts = new Date(Date.now() - i * 15 * 60 * 1000);
        // Random walk drift
        baseState.cpu_usage    = Math.min(98, Math.max(2,  baseState.cpu_usage    + (Math.random() - 0.5) * 3));
        baseState.memory_usage = Math.min(95, Math.max(5,  baseState.memory_usage + (Math.random() - 0.5) * 2));
        baseState.request_rate = Math.min(500,Math.max(5,  baseState.request_rate + (Math.random() - 0.5) * 15));
        baseState.error_rate   = Math.min(15, Math.max(0,  baseState.error_rate   + (Math.random() - 0.5) * 0.3));
        baseState.latency_p95  = Math.min(3000,Math.max(10,baseState.latency_p95  + (Math.random() - 0.5) * 30));

        // payment-service spike during "incident"
        if (svc.name === 'payment-service' && i < 40 && i > 10) {
          baseState.cpu_usage    = Math.min(98, baseState.cpu_usage + 30);
          baseState.error_rate   = Math.min(15, baseState.error_rate + 4);
          baseState.latency_p95  = Math.min(3000, baseState.latency_p95 + 500);
        }

        for (const mt of METRIC_TYPES) {
          rows.push(`('${svc.id}','${mt}',${baseState[mt].toFixed(3)},'${ts.toISOString()}')`);
        }
      }

      // Batch insert in chunks of 5000
      for (let i = 0; i < rows.length; i += 5000) {
        const chunk = rows.slice(i, i + 5000).join(',');
        await client.query(
          `INSERT INTO metrics (service_id, metric_type, value, recorded_at) VALUES ${chunk} ON CONFLICT DO NOTHING`);
        metricCount += Math.min(5000, rows.length - i);
      }
    }
    console.log(`  ✅ ${metricCount.toLocaleString()} metric records`);

    // ── Deployments ───────────────────────────────────────────────────────
    console.log('Seeding deployments…');
    const VERSIONS = ['1.7.2','1.8.0','1.8.1','1.9.0','1.9.1','2.0.0','2.0.1','2.1.0','2.1.1','2.2.0'];
    const BRANCHES = ['main','develop','feature/auth-revamp','feature/pay-refactor','hotfix/timeout-fix','feat/new-dashboard'];
    const STATUSES = ['success','success','success','success','success','failed','rolled_back'];
    const TRIGGERS = ['ci-bot','deploy-bot','alice@company.com','bob@company.com'];

    const deploymentIds = [];
    for (const svc of serviceIds.slice(0, 7)) {
      for (let d = 0; d < 20; d++) {
        const startedAt = ago(randomInt(10, 60 * 24 * 30)); // up to 30 days ago
        const status    = randomFrom(STATUSES);
        const durationMs = randomInt(45000, 480000);
        const { rows: [dep] } = await client.query(
          `INSERT INTO deployments
             (service_id, version, triggered_by, trigger_type, status,
              started_at, finished_at, duration_ms, commit_sha, commit_message, branch)
           VALUES ($1,$2,$3,'push',$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
          [svc.id, randomFrom(VERSIONS), randomFrom(TRIGGERS), status,
           startedAt, new Date(startedAt.getTime() + durationMs), durationMs,
           Math.random().toString(16).slice(2, 10),
           randomFrom(['fix: resolve memory leak in webhook handler','feat: add retry logic to payment client',
             'chore: upgrade node to 18.20','refactor: extract auth middleware','fix: handle null pointer in user service']),
           randomFrom(BRANCHES)]);
        deploymentIds.push({ id: dep.id, serviceId: svc.id, status });
      }
    }
    console.log(`  ✅ ${deploymentIds.length} deployments`);

    // ── Logs ──────────────────────────────────────────────────────────────
    console.log('Seeding logs…');
    let logCount = 0;
    const logRows = [];

    for (const svc of serviceIds.slice(0, 7)) {
      const svcDeps = deploymentIds.filter(d => d.serviceId === svc.id);
      for (let i = 0; i < 300; i++) {
        const template = randomFrom(LOG_TEMPLATES);
        const msg      = fillTemplate(randomFrom(template.messages));
        const ts       = ago(randomInt(0, 60 * 24 * 7)); // last 7 days
        const dep      = Math.random() > 0.5 ? randomFrom(svcDeps) : null;
        logRows.push(`('${svc.id}',${dep ? `'${dep.id}'` : 'NULL'},'${template.level}','${msg.replace(/'/g,"''")}','${ts.toISOString()}')`);
      }
    }

    // Batch insert logs
    for (let i = 0; i < logRows.length; i += 2000) {
      const chunk = logRows.slice(i, i + 2000).join(',');
      await client.query(
        `INSERT INTO logs (service_id, deployment_id, level, message, logged_at) VALUES ${chunk}`);
      logCount += Math.min(2000, logRows.length - i);
    }
    console.log(`  ✅ ${logCount} log entries`);

    // ── Alert Rules ───────────────────────────────────────────────────────
    console.log('Seeding alert rules…');
    const prodServices = serviceIds.filter(s => s.environment === 'prod');
    const apiGw = prodServices.find(s => s.name === 'api-gateway');
    const paySvc = prodServices.find(s => s.name === 'payment-service');

    const alertRules = [
      { name: 'High CPU — api-gateway',      serviceId: apiGw?.id,  metricType: 'cpu_usage',    threshold: 80,  operator: 'gt',  severity: 'critical' },
      { name: 'Memory alert — api-gateway',  serviceId: apiGw?.id,  metricType: 'memory_usage', threshold: 85,  operator: 'gt',  severity: 'warning' },
      { name: 'Error rate spike — payments', serviceId: paySvc?.id, metricType: 'error_rate',   threshold: 5,   operator: 'gt',  severity: 'critical' },
      { name: 'High latency — payments',     serviceId: paySvc?.id, metricType: 'latency_p95',  threshold: 800, operator: 'gt',  severity: 'warning' },
      { name: 'Low request rate — any svc',  serviceId: null,       metricType: 'request_rate', threshold: 5,   operator: 'lt',  severity: 'warning' },
    ];

    const alertRuleIds = [];
    for (const rule of alertRules) {
      if (!rule.serviceId && rule.serviceId !== null) continue;
      const { rows: [r] } = await client.query(
        `INSERT INTO alert_rules (name, service_id, metric_type, threshold, operator, severity, enabled)
         VALUES ($1,$2,$3,$4,$5,$6,true) RETURNING id`,
        [rule.name, rule.serviceId, rule.metricType, rule.threshold, rule.operator, rule.severity]);
      alertRuleIds.push({ id: r.id, serviceId: rule.serviceId, severity: rule.severity });
    }
    console.log(`  ✅ ${alertRuleIds.length} alert rules`);

    // ── Alert Events ──────────────────────────────────────────────────────
    console.log('Seeding alert events…');
    for (const rule of alertRuleIds.slice(0, 3)) {
      // 1 firing, 2 resolved
      await client.query(
        `INSERT INTO alert_events (rule_id, service_id, value, status, triggered_at)
         VALUES ($1,$2,$3,'firing',NOW() - INTERVAL '8 minutes')`,
        [rule.id, rule.serviceId, rule.severity === 'critical' ? 91.2 : 6.4]);

      await client.query(
        `INSERT INTO alert_events (rule_id, service_id, value, status, triggered_at, resolved_at)
         VALUES ($1,$2,$3,'resolved',NOW() - INTERVAL '3 hours',NOW() - INTERVAL '2 hours')`,
        [rule.id, rule.serviceId, 88]);
    }
    console.log(`  ✅ Alert events created`);

    console.log('\n🎉 Seed complete — Denison is ready!\n');
    console.log('  Login: admin@denison.local');
    console.log('  Password: denison-dev-2026\n');

  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch(err => { console.error('Seed failed:', err); process.exit(1); });
