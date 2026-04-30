-- ============================================================
-- Denison — Initial Database Schema
-- Migration: 001_initial_schema.sql
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─── USERS & AUTH ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name     TEXT,
  role          TEXT CHECK (role IN ('admin','engineer','viewer')) NOT NULL DEFAULT 'viewer',
  avatar_url    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login    TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires ON refresh_tokens (expires_at);

-- ─── SERVICES ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS services (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  description TEXT,
  team        TEXT,
  environment TEXT CHECK (environment IN ('dev','staging','prod')) NOT NULL,
  cluster     TEXT NOT NULL,
  namespace   TEXT NOT NULL DEFAULT 'default',
  repo_url    TEXT,
  status      TEXT CHECK (status IN ('healthy','degraded','unhealthy','unknown')) NOT NULL DEFAULT 'healthy',
  tags        TEXT[] DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── METRICS ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS metrics (
  id          BIGSERIAL PRIMARY KEY,
  service_id  UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  metric_type TEXT NOT NULL,
  value       NUMERIC(12,4) NOT NULL,
  unit        TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_metrics_service_time ON metrics (service_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_metrics_type ON metrics (metric_type, recorded_at DESC);

-- ─── DEPLOYMENTS ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS deployments (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id    UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  version       TEXT NOT NULL,
  triggered_by  TEXT,
  trigger_type  TEXT CHECK (trigger_type IN ('push','manual','scheduled','rollback')) DEFAULT 'push',
  status        TEXT CHECK (status IN ('pending','running','success','failed','rolled_back','cancelled')) NOT NULL DEFAULT 'pending',
  started_at    TIMESTAMPTZ,
  finished_at   TIMESTAMPTZ,
  duration_ms   INTEGER,
  commit_sha    TEXT,
  commit_message TEXT,
  branch        TEXT,
  pipeline_url  TEXT,
  docker_image  TEXT,
  metadata      JSONB DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_deployments_service ON deployments (service_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_deployments_status ON deployments (status, started_at DESC);

-- ─── LOGS ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS logs (
  id            BIGSERIAL PRIMARY KEY,
  service_id    UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  deployment_id UUID REFERENCES deployments(id) ON DELETE SET NULL,
  level         TEXT CHECK (level IN ('debug','info','warn','error','fatal')) NOT NULL,
  message       TEXT NOT NULL,
  source        TEXT,
  metadata      JSONB,
  logged_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_logs_service_time ON logs (service_id, logged_at DESC);
CREATE INDEX IF NOT EXISTS idx_logs_deployment ON logs (deployment_id, logged_at DESC);
CREATE INDEX IF NOT EXISTS idx_logs_level ON logs (level, logged_at DESC);

-- ─── ALERTS ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS alert_rules (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  description TEXT,
  service_id  UUID REFERENCES services(id) ON DELETE CASCADE,
  metric_type TEXT NOT NULL,
  threshold   NUMERIC NOT NULL,
  operator    TEXT CHECK (operator IN ('gt','lt','eq','gte','lte')) NOT NULL,
  duration_s  INTEGER DEFAULT 60,
  severity    TEXT CHECK (severity IN ('info','warning','critical')) NOT NULL,
  channels    JSONB DEFAULT '[]',
  enabled     BOOLEAN NOT NULL DEFAULT TRUE,
  created_by  UUID REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alert_events (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id      UUID NOT NULL REFERENCES alert_rules(id) ON DELETE CASCADE,
  service_id   UUID REFERENCES services(id) ON DELETE SET NULL,
  triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at  TIMESTAMPTZ,
  value        NUMERIC,
  status       TEXT CHECK (status IN ('firing','resolved','silenced')) NOT NULL DEFAULT 'firing',
  acknowledged BOOLEAN DEFAULT FALSE,
  acknowledged_by UUID REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_alert_events_status ON alert_events (status, triggered_at DESC);

-- ─── AI ANALYSIS ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS analysis_results (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deployment_id      UUID NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
  requested_by       UUID REFERENCES users(id),
  summary            TEXT,
  probable_cause     TEXT,
  recommended_action TEXT,
  prevention         TEXT,
  severity           TEXT,
  confidence         NUMERIC(3,2),
  affected_components TEXT[],
  raw_response       JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_analysis_deployment ON analysis_results (deployment_id);

-- ─── AUDIT LOG ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_log (
  id          BIGSERIAL PRIMARY KEY,
  user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  resource    TEXT,
  resource_id TEXT,
  metadata    JSONB,
  ip_address  TEXT,
  user_agent  TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_log (user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_log (action, occurred_at DESC);

-- ─── TEAMS ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS teams (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT UNIQUE NOT NULL,
  description TEXT,
  slack_channel TEXT,
  oncall_email  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS team_members (
  team_id   UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role      TEXT CHECK (role IN ('lead','member')) DEFAULT 'member',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (team_id, user_id)
);

-- ─── NOTIFICATIONS ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  body        TEXT,
  type        TEXT CHECK (type IN ('alert','deployment','analysis','system')) NOT NULL,
  resource_id TEXT,
  read        BOOLEAN DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, read, created_at DESC);

-- ─── SEED: Default Admin User ──────────────────────────────
-- Password: denison-dev-2026  (bcrypt hash)
INSERT INTO users (email, password_hash, full_name, role)
VALUES (
  'admin@denison.local',
  '$2a$10$kkdtwMNEPJ2ELEncTOKj2e54wNH5Fr4PWIbBBsAudpqAhX4LwYIq.',
  'Denison Admin',
  'admin'
) ON CONFLICT (email) DO NOTHING;

-- ─── SEED: Demo Services ───────────────────────────────────
INSERT INTO services (name, description, team, environment, cluster, namespace, status, tags) VALUES
  ('api-gateway',       'Public-facing API gateway',          'Platform',  'prod',    'prod-eks-us-east-1',    'api',         'healthy',   ARRAY['critical','external']),
  ('user-service',      'User auth & profile management',     'Identity',  'prod',    'prod-eks-us-east-1',    'identity',    'healthy',   ARRAY['auth']),
  ('payment-service',   'Payment processing & billing',       'Commerce',  'prod',    'prod-eks-us-east-1',    'commerce',    'degraded',  ARRAY['critical','pci']),
  ('notification-svc',  'Email, SMS, and push notifications', 'Platform',  'prod',    'prod-eks-us-east-1',    'platform',    'healthy',   ARRAY['async']),
  ('analytics-worker',  'Event processing & data pipeline',   'Data',      'prod',    'prod-eks-us-east-1',    'data',        'healthy',   ARRAY['batch']),
  ('api-gateway',       'Staging API gateway',                'Platform',  'staging', 'staging-eks-us-east-1', 'api',         'healthy',   ARRAY['staging']),
  ('user-service',      'Staging user service',               'Identity',  'staging', 'staging-eks-us-east-1', 'identity',    'unhealthy', ARRAY['staging'])
ON CONFLICT DO NOTHING;
