# Denison — System Architecture

> Version 1.0 | Last updated: 2026-04

---

## Table of Contents
1. [System Overview](#1-system-overview)
2. [Component Breakdown](#2-component-breakdown)
3. [Data Flow Diagrams](#3-data-flow-diagrams)
4. [Database Schema](#4-database-schema)
5. [API Design](#5-api-design)
6. [AI Agent Architecture](#6-ai-agent-architecture)
7. [Infrastructure Topology](#7-infrastructure-topology)
8. [Security Model](#8-security-model)
9. [Architectural Decision Records (ADRs)](#9-architectural-decision-records)

---

## 1. System Overview

Denison is a **polyglot microservice platform** composed of four core services:

| Service | Technology | Role |
|---|---|---|
| `frontend` | Next.js 14, React 18, Tailwind CSS | User-facing dashboard SPA |
| `backend` | Node.js 18, Express, GraphQL, Socket.IO | API gateway + business logic |
| `agent` | Node.js 18 + OpenAI SDK | AI log analysis microservice |
| `infrastructure` | Terraform, Helm, AWS | Cloud provisioning & orchestration |

All services communicate via a shared internal Docker network in local dev and via Kubernetes Services + AWS PrivateLink in production.

---

## 2. Component Breakdown

### 2.1 Frontend (`/frontend`)
- **Framework**: Next.js 14 (App Router) for SSR and file-system routing
- **UI**: React 18 with Tailwind CSS utility classes
- **State**: Zustand for global app state; React Query for server state / caching
- **Real-time**: Socket.IO client connected to the backend WebSocket gateway
- **Charts**: Recharts for time-series metrics; custom SVG for topology views
- **Auth**: JWT stored in httpOnly cookies; automatic silent refresh

### 2.2 Backend (`/backend`)
- **REST API**: Express.js — handles auth, CRUD operations, alerting rules
- **GraphQL**: Apollo Server — flexible querying for metrics, deployments, and audit logs
- **WebSocket Gateway**: Socket.IO — pushes live metric ticks and alert events to connected clients
- **Job Scheduler**: node-cron — scrapes mock cluster metrics every 15s; prunes old logs nightly
- **Queue**: Bull (Redis-backed) — async job processing for AI analysis requests
- **Caching**: Redis — caches recent metric snapshots and active session tokens

### 2.3 AI Agent (`/agent`)
- **Runtime**: Standalone Node.js HTTP microservice
- **LLM Integration**: OpenAI GPT-4o (configurable to use a local Ollama endpoint)
- **Input**: Raw log strings, deployment event payloads
- **Output**: Structured JSON with `summary`, `probable_cause`, `recommended_action`, `severity`
- **Fallback**: If OpenAI is unavailable, uses a rules-based heuristics engine

### 2.4 Infrastructure (`/infrastructure`)
- **Provisioning**: Terraform 1.7 with remote state in S3 + DynamoDB lock table
- **Container Orchestration**: AWS EKS (Kubernetes 1.29)
- **Database**: AWS RDS PostgreSQL 15 (Multi-AZ in prod)
- **Cache**: AWS ElastiCache Redis 7
- **Secrets**: AWS Secrets Manager
- **Object Storage**: S3 for log archives and Terraform state
- **CDN**: CloudFront for the frontend static assets
- **Monitoring**: CloudWatch + Prometheus + Grafana (deployed via Helm)

---

## 3. Data Flow Diagrams

### 3.1 Real-time Metrics Flow

```
[AWS CloudWatch / Mock Collector]
          │
          ▼  (every 15s via cron)
[Backend: MetricsCollector Service]
          │
          ├──▶ [PostgreSQL] ← persist timeseries snapshot
          │
          └──▶ [Redis Pub/Sub] ──▶ [Socket.IO Server] ──▶ [All connected dashboards]
```

### 3.2 Deployment Event Flow

```
[GitHub Actions Webhook]
          │
          ▼
[Backend: POST /api/v1/deployments/webhook]
          │
          ├──▶ [PostgreSQL: deployments table] ← record event
          │
          ├──▶ [Redis Queue: alert-jobs] ← enqueue alert evaluation
          │
          └──▶ [Socket.IO broadcast: deployment:update]
                          │
                          ▼
              [Frontend: DeploymentPanel updates live]
```

### 3.3 AI Root Cause Analysis Flow

```
[User clicks "Analyze" on failed deployment]
          │
          ▼
[Frontend: POST /api/v1/analysis/request]
          │
          ▼
[Backend: enqueue job → Bull Queue]
          │
          ▼
[Agent Service: receives job payload]
          │
          ├── Fetch logs from PostgreSQL for that deployment window
          ├── Format structured prompt
          └──▶ [OpenAI API / Local Ollama]
                          │
                          ▼
              [Agent returns structured JSON analysis]
                          │
                          ▼
              [Backend: store result, emit Socket.IO event]
                          │
                          ▼
              [Frontend: AnalysisModal renders AI report]
```

---

## 4. Database Schema

### PostgreSQL

```sql
-- Users & Auth
CREATE TABLE users (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email       TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role        TEXT CHECK (role IN ('admin','engineer','viewer')) DEFAULT 'viewer',
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  last_login  TIMESTAMPTZ
);

CREATE TABLE refresh_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL
);

-- Services / Clusters
CREATE TABLE services (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  environment TEXT CHECK (environment IN ('dev','staging','prod')) NOT NULL,
  cluster     TEXT NOT NULL,
  namespace   TEXT NOT NULL,
  status      TEXT DEFAULT 'healthy',
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Metrics
CREATE TABLE metrics (
  id          BIGSERIAL PRIMARY KEY,
  service_id  UUID REFERENCES services(id),
  metric_type TEXT NOT NULL,   -- cpu_usage, memory_usage, request_rate, error_rate
  value       NUMERIC NOT NULL,
  unit        TEXT,
  recorded_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_metrics_service_time ON metrics (service_id, recorded_at DESC);

-- Deployments
CREATE TABLE deployments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id  UUID REFERENCES services(id),
  version     TEXT NOT NULL,
  triggered_by TEXT,
  status      TEXT DEFAULT 'pending',  -- pending, running, success, failed, rolled_back
  started_at  TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  commit_sha  TEXT,
  branch      TEXT,
  metadata    JSONB
);

-- Logs
CREATE TABLE logs (
  id          BIGSERIAL PRIMARY KEY,
  service_id  UUID REFERENCES services(id),
  deployment_id UUID REFERENCES deployments(id),
  level       TEXT CHECK (level IN ('debug','info','warn','error','fatal')),
  message     TEXT NOT NULL,
  metadata    JSONB,
  logged_at   TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_logs_service_time ON logs (service_id, logged_at DESC);
CREATE INDEX idx_logs_deployment ON logs (deployment_id);

-- Alerts
CREATE TABLE alert_rules (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  service_id  UUID REFERENCES services(id),
  metric_type TEXT NOT NULL,
  threshold   NUMERIC NOT NULL,
  operator    TEXT CHECK (operator IN ('gt','lt','eq','gte','lte')),
  severity    TEXT CHECK (severity IN ('info','warning','critical')),
  channels    JSONB,  -- [{"type":"slack","webhook":"..."}]
  enabled     BOOLEAN DEFAULT TRUE
);

CREATE TABLE alert_events (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id     UUID REFERENCES alert_rules(id),
  service_id  UUID REFERENCES services(id),
  triggered_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  value       NUMERIC,
  status      TEXT DEFAULT 'firing'  -- firing, resolved
);

-- AI Analysis
CREATE TABLE analysis_results (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deployment_id UUID REFERENCES deployments(id),
  requested_by  UUID REFERENCES users(id),
  summary       TEXT,
  probable_cause TEXT,
  recommended_action TEXT,
  severity      TEXT,
  raw_response  JSONB,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Audit Log
CREATE TABLE audit_log (
  id          BIGSERIAL PRIMARY KEY,
  user_id     UUID REFERENCES users(id),
  action      TEXT NOT NULL,
  resource    TEXT,
  resource_id TEXT,
  metadata    JSONB,
  ip_address  TEXT,
  occurred_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 5. API Design

### REST Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/auth/login` | Public | Issue JWT + refresh token |
| POST | `/api/v1/auth/refresh` | Cookie | Rotate access token |
| DELETE | `/api/v1/auth/logout` | JWT | Revoke refresh token |
| GET | `/api/v1/services` | JWT | List all services |
| GET | `/api/v1/services/:id/metrics` | JWT | Time-series metrics for service |
| GET | `/api/v1/deployments` | JWT | Paginated deployment history |
| POST | `/api/v1/deployments/webhook` | API Key | Receive GitHub Actions webhook |
| POST | `/api/v1/deployments/:id/rollback` | JWT (Engineer+) | Trigger rollback |
| GET | `/api/v1/logs` | JWT | Filtered log query |
| POST | `/api/v1/analysis/request` | JWT | Queue AI analysis job |
| GET | `/api/v1/analysis/:id` | JWT | Fetch analysis result |
| GET | `/api/v1/alerts/rules` | JWT | List alert rules |
| POST | `/api/v1/alerts/rules` | JWT (Admin) | Create alert rule |
| GET | `/api/v1/audit` | JWT (Admin) | Audit log |
| GET | `/api/v1/health` | Public | Service health check |

### WebSocket Events (Socket.IO)

| Event | Direction | Payload |
|---|---|---|
| `metrics:tick` | Server → Client | `{ serviceId, metrics: {...} }` |
| `deployment:update` | Server → Client | `{ deployment }` |
| `alert:fired` | Server → Client | `{ alert, service }` |
| `alert:resolved` | Server → Client | `{ alertId }` |
| `analysis:complete` | Server → Client | `{ analysisId, deploymentId }` |
| `subscribe:service` | Client → Server | `{ serviceId }` |

---

## 6. AI Agent Architecture

The agent is a dedicated HTTP microservice that accepts analysis requests and returns structured insights.

### Prompt Design

```
System: You are a senior site reliability engineer analyzing deployment logs.
        Given the following log data, identify the root cause of the failure.
        Respond ONLY in valid JSON.

User:   Service: {serviceName}
        Environment: {environment}
        Deployment version: {version}
        Error window: {startTime} to {endTime}
        
        Logs:
        {logSnippet}
        
        Respond with:
        {
          "summary": "One sentence description of what happened",
          "probable_cause": "Technical root cause",
          "recommended_action": "Step-by-step fix",
          "severity": "critical | warning | info",
          "confidence": 0.0-1.0
        }
```

### Fallback Heuristics

If the OpenAI API is unreachable, the agent applies pattern matching:
- `OOMKilled` → Memory limit exceeded recommendation
- `CrashLoopBackOff` → Container startup error checklist
- `ImagePullBackOff` → Registry auth and image tag validation
- HTTP 5xx spike → Database connection pool or downstream dependency check

---

## 7. Infrastructure Topology

### Production AWS Architecture

```
                        ┌──────────────┐
                        │  CloudFront  │
                        │    (CDN)     │
                        └──────┬───────┘
                               │
                        ┌──────▼───────┐
                        │   S3 Bucket  │
                        │ (Next.js     │
                        │  static)     │
                        └──────────────┘

     Internet ──▶  [ALB] ──▶  [EKS Node Group]
                                    │
                    ┌───────────────┼───────────────┐
                    │               │               │
              [backend pod]   [agent pod]   [frontend pod]
                    │               │               
              ┌─────▼──────┐  ┌────▼──────┐
              │  RDS        │  │ElastiCache│
              │  Postgres   │  │  Redis    │
              │  (Multi-AZ) │  │           │
              └─────────────┘  └───────────┘

              [AWS Secrets Manager] ← all services fetch secrets at startup
              [CloudWatch]          ← all pod logs stream here
              [GitHub Actions]      ← CI/CD pushes Docker images to ECR
```

---

## 8. Security Model

### Authentication & Authorization
- **JWT** (15-minute expiry) + **httpOnly Refresh Tokens** (7-day expiry, rotated on use)
- **RBAC**: Admin (all) > Engineer (deploy, rollback, view) > Viewer (read-only)
- All sensitive routes validate JWT and check role claims

### Network Security
- All inter-service traffic within VPC private subnets
- ALB terminates TLS; internal traffic is plaintext within the cluster
- Security Groups restrict RDS/Redis to only EKS node CIDR
- No direct public access to database or cache layers

### Secrets Management
- Zero hardcoded secrets — all pulled from AWS Secrets Manager at pod startup
- Terraform outputs no sensitive values in plaintext state (sensitive = true)
- Docker images scanned via Trivy in CI before push to ECR

### Input Validation
- All API inputs validated with Zod schemas
- SQL injection protection via parameterized queries (pg driver)
- Rate limiting via express-rate-limit on auth endpoints

---

## 9. Architectural Decision Records

### ADR-001: WebSockets over Server-Sent Events
**Decision**: Use Socket.IO (WebSocket) rather than SSE for real-time updates.
**Rationale**: Bidirectional communication enables clients to subscribe to specific services, reducing broadcast noise. Socket.IO's room abstraction maps cleanly to our service/environment model.

### ADR-002: GraphQL for Metric Queries, REST for Actions
**Decision**: GraphQL for flexible data reads; REST for mutations and webhooks.
**Rationale**: Metric queries vary widely in shape across dashboard views. GraphQL eliminates over-fetching. REST is simpler for webhooks and external integrations.

### ADR-003: Bull Queue for AI Analysis Jobs
**Decision**: Use Bull (Redis-backed) rather than direct synchronous AI calls.
**Rationale**: OpenAI API latency is 2-10 seconds. Synchronous HTTP would block the API and time out on slow networks. Bull enables retry logic, job prioritization, and progress tracking.

### ADR-004: Separate Agent Microservice for AI
**Decision**: The AI analysis logic lives in its own Node.js microservice, not embedded in the backend.
**Rationale**: Allows independent scaling, separate API key scoping, and easier model swapping (OpenAI → Ollama) without backend deployment.

### ADR-005: PostgreSQL over TimescaleDB
**Decision**: Use standard PostgreSQL with a composite index on (service_id, recorded_at) rather than TimescaleDB.
**Rationale**: Reduces operational complexity. At expected data volumes (<1M metric rows/day), a properly indexed PostgreSQL table performs adequately. TimescaleDB can be adopted later if needed.
