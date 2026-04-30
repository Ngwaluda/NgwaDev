export const typeDefs = `#graphql
  type Service {
    id: ID!
    name: String!
    description: String
    team: String
    environment: String!
    cluster: String!
    namespace: String!
    status: String!
    tags: [String]
    createdAt: String
  }

  type Metric {
    id: ID!
    serviceId: ID!
    metricType: String!
    value: Float!
    unit: String
    recordedAt: String!
  }

  type MetricSummary {
    metricType: String!
    avgValue: Float
    maxValue: Float
    minValue: Float
    latestValue: Float
  }

  type Deployment {
    id: ID!
    serviceId: ID!
    serviceName: String
    version: String!
    triggeredBy: String
    triggerType: String
    status: String!
    startedAt: String
    finishedAt: String
    durationMs: Int
    commitSha: String
    commitMessage: String
    branch: String
    dockerImage: String
  }

  type Log {
    id: ID!
    serviceId: ID!
    deploymentId: ID
    level: String!
    message: String!
    source: String
    loggedAt: String!
  }

  type AlertRule {
    id: ID!
    name: String!
    description: String
    serviceId: ID
    metricType: String!
    threshold: Float!
    operator: String!
    severity: String!
    enabled: Boolean!
    createdAt: String
  }

  type AlertEvent {
    id: ID!
    ruleId: ID!
    ruleName: String
    serviceId: ID
    serviceName: String
    triggeredAt: String!
    resolvedAt: String
    value: Float
    status: String!
  }

  type AnalysisResult {
    id: ID!
    deploymentId: ID!
    summary: String
    probableCause: String
    recommendedAction: String
    prevention: String
    severity: String
    confidence: Float
    affectedComponents: [String]
    createdAt: String
  }

  type DashboardStats {
    totalServices: Int!
    healthyServices: Int!
    degradedServices: Int!
    unhealthyServices: Int!
    deploymentsToday: Int!
    successfulDeploymentsToday: Int!
    activeAlerts: Int!
    criticalAlerts: Int!
  }

  type Query {
    services(environment: String): [Service!]!
    service(id: ID!): Service
    serviceMetrics(serviceId: ID!, metricType: String, limit: Int): [Metric!]!
    serviceMetricSummary(serviceId: ID!): [MetricSummary!]!
    deployments(serviceId: ID, status: String, limit: Int, offset: Int): [Deployment!]!
    deployment(id: ID!): Deployment
    logs(serviceId: ID, deploymentId: ID, level: String, limit: Int): [Log!]!
    alertRules(serviceId: ID): [AlertRule!]!
    activeAlerts: [AlertEvent!]!
    alertHistory(limit: Int): [AlertEvent!]!
    analysisResult(deploymentId: ID!): AnalysisResult
    dashboardStats(environment: String): DashboardStats!
  }
`;
