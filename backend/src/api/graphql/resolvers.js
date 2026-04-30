import { query } from '../../config/database.js';

export const resolvers = {
  Query: {
    services: async (_, { environment }) => {
      const q = environment
        ? 'SELECT * FROM services WHERE environment = $1 ORDER BY name'
        : 'SELECT * FROM services ORDER BY environment, name';
      const { rows } = await query(q, environment ? [environment] : []);
      return rows.map(camelService);
    },

    service: async (_, { id }) => {
      const { rows } = await query('SELECT * FROM services WHERE id = $1', [id]);
      return rows[0] ? camelService(rows[0]) : null;
    },

    serviceMetrics: async (_, { serviceId, metricType, limit = 60 }) => {
      let q = `SELECT * FROM metrics WHERE service_id = $1`;
      const params = [serviceId];
      if (metricType) { q += ` AND metric_type = $2`; params.push(metricType); }
      q += ` ORDER BY recorded_at DESC LIMIT $${params.length + 1}`;
      params.push(limit);
      const { rows } = await query(q, params);
      return rows.map(r => ({
        id: r.id, serviceId: r.service_id, metricType: r.metric_type,
        value: parseFloat(r.value), unit: r.unit, recordedAt: r.recorded_at,
      }));
    },

    serviceMetricSummary: async (_, { serviceId }) => {
      const { rows } = await query(
        `SELECT metric_type,
           AVG(value)::numeric(10,2) as avg_value,
           MAX(value)::numeric(10,2) as max_value,
           MIN(value)::numeric(10,2) as min_value
         FROM metrics
         WHERE service_id = $1 AND recorded_at > NOW() - INTERVAL '1 hour'
         GROUP BY metric_type`,
        [serviceId],
      );
      return rows.map(r => ({
        metricType: r.metric_type,
        avgValue: parseFloat(r.avg_value),
        maxValue: parseFloat(r.max_value),
        minValue: parseFloat(r.min_value),
      }));
    },

    deployments: async (_, { serviceId, status, limit = 20, offset = 0 }) => {
      let q = `SELECT d.*, s.name as service_name FROM deployments d
               JOIN services s ON s.id = d.service_id WHERE 1=1`;
      const params = [];
      if (serviceId) { params.push(serviceId); q += ` AND d.service_id = $${params.length}`; }
      if (status)    { params.push(status);    q += ` AND d.status = $${params.length}`; }
      q += ` ORDER BY d.started_at DESC NULLS LAST LIMIT $${params.length+1} OFFSET $${params.length+2}`;
      params.push(limit, offset);
      const { rows } = await query(q, params);
      return rows.map(camelDeployment);
    },

    deployment: async (_, { id }) => {
      const { rows } = await query(
        `SELECT d.*, s.name as service_name FROM deployments d
         JOIN services s ON s.id = d.service_id WHERE d.id = $1`, [id]);
      return rows[0] ? camelDeployment(rows[0]) : null;
    },

    logs: async (_, { serviceId, deploymentId, level, limit = 100 }) => {
      let q = 'SELECT * FROM logs WHERE 1=1';
      const params = [];
      if (serviceId)    { params.push(serviceId);    q += ` AND service_id = $${params.length}`; }
      if (deploymentId) { params.push(deploymentId); q += ` AND deployment_id = $${params.length}`; }
      if (level)        { params.push(level);        q += ` AND level = $${params.length}`; }
      q += ` ORDER BY logged_at DESC LIMIT $${params.length+1}`;
      params.push(limit);
      const { rows } = await query(q, params);
      return rows.map(r => ({
        id: r.id, serviceId: r.service_id, deploymentId: r.deployment_id,
        level: r.level, message: r.message, source: r.source, loggedAt: r.logged_at,
      }));
    },

    alertRules: async (_, { serviceId }) => {
      const q = serviceId
        ? 'SELECT * FROM alert_rules WHERE service_id = $1 ORDER BY name'
        : 'SELECT * FROM alert_rules ORDER BY name';
      const { rows } = await query(q, serviceId ? [serviceId] : []);
      return rows.map(camelAlertRule);
    },

    activeAlerts: async () => {
      const { rows } = await query(
        `SELECT ae.*, ar.name as rule_name, s.name as service_name
         FROM alert_events ae
         JOIN alert_rules ar ON ar.id = ae.rule_id
         LEFT JOIN services s ON s.id = ae.service_id
         WHERE ae.status = 'firing'
         ORDER BY ae.triggered_at DESC`,
      );
      return rows.map(camelAlertEvent);
    },

    alertHistory: async (_, { limit = 50 }) => {
      const { rows } = await query(
        `SELECT ae.*, ar.name as rule_name, s.name as service_name
         FROM alert_events ae
         JOIN alert_rules ar ON ar.id = ae.rule_id
         LEFT JOIN services s ON s.id = ae.service_id
         ORDER BY ae.triggered_at DESC LIMIT $1`, [limit]);
      return rows.map(camelAlertEvent);
    },

    analysisResult: async (_, { deploymentId }) => {
      const { rows } = await query(
        'SELECT * FROM analysis_results WHERE deployment_id = $1 ORDER BY created_at DESC LIMIT 1',
        [deploymentId]);
      if (!rows[0]) return null;
      const r = rows[0];
      return {
        id: r.id, deploymentId: r.deployment_id, summary: r.summary,
        probableCause: r.probable_cause, recommendedAction: r.recommended_action,
        prevention: r.prevention, severity: r.severity, confidence: r.confidence
          ? parseFloat(r.confidence) : null,
        affectedComponents: r.affected_components, createdAt: r.created_at,
      };
    },

    dashboardStats: async (_, { environment }) => {
      const envClause = environment ? `WHERE environment = $1` : '';
      const params = environment ? [environment] : [];
      const { rows: [stats] } = await query(
        `SELECT
           COUNT(*) as total_services,
           COUNT(*) FILTER (WHERE status = 'healthy') as healthy_services,
           COUNT(*) FILTER (WHERE status = 'degraded') as degraded_services,
           COUNT(*) FILTER (WHERE status = 'unhealthy') as unhealthy_services
         FROM services ${envClause}`, params);

      const { rows: [deplStats] } = await query(
        `SELECT
           COUNT(*) FILTER (WHERE started_at::date = CURRENT_DATE) as deployments_today,
           COUNT(*) FILTER (WHERE started_at::date = CURRENT_DATE AND status = 'success') as successful_today
         FROM deployments`);

      const { rows: [alertStats] } = await query(
        `SELECT
           COUNT(*) as active_alerts,
           COUNT(*) FILTER (WHERE ar.severity = 'critical') as critical_alerts
         FROM alert_events ae
         JOIN alert_rules ar ON ar.id = ae.rule_id
         WHERE ae.status = 'firing'`);

      return {
        totalServices: parseInt(stats.total_services),
        healthyServices: parseInt(stats.healthy_services),
        degradedServices: parseInt(stats.degraded_services),
        unhealthyServices: parseInt(stats.unhealthy_services),
        deploymentsToday: parseInt(deplStats.deployments_today),
        successfulDeploymentsToday: parseInt(deplStats.successful_today),
        activeAlerts: parseInt(alertStats.active_alerts),
        criticalAlerts: parseInt(alertStats.critical_alerts),
      };
    },
  },
};

// ─── Camel-case mappers ───────────────────────────────────────────────────────
function camelService(r) {
  return { id: r.id, name: r.name, description: r.description, team: r.team,
    environment: r.environment, cluster: r.cluster, namespace: r.namespace,
    status: r.status, tags: r.tags, createdAt: r.created_at };
}
function camelDeployment(r) {
  return { id: r.id, serviceId: r.service_id, serviceName: r.service_name,
    version: r.version, triggeredBy: r.triggered_by, triggerType: r.trigger_type,
    status: r.status, startedAt: r.started_at, finishedAt: r.finished_at,
    durationMs: r.duration_ms, commitSha: r.commit_sha, commitMessage: r.commit_message,
    branch: r.branch, dockerImage: r.docker_image };
}
function camelAlertRule(r) {
  return { id: r.id, name: r.name, description: r.description, serviceId: r.service_id,
    metricType: r.metric_type, threshold: parseFloat(r.threshold), operator: r.operator,
    severity: r.severity, enabled: r.enabled, createdAt: r.created_at };
}
function camelAlertEvent(r) {
  return { id: r.id, ruleId: r.rule_id, ruleName: r.rule_name, serviceId: r.service_id,
    serviceName: r.service_name, triggeredAt: r.triggered_at, resolvedAt: r.resolved_at,
    value: r.value ? parseFloat(r.value) : null, status: r.status };
}
