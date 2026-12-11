-- Core Platform Relational Schema Blueprint (PostgreSQL 16+)
-- Note: In AI Studio preview runtime, Core Platform persists to Cloud Firestore
-- due to Cloud SQL Developer Edition quota limits; this DDL maintains schema parity
-- for dedicated PostgreSQL infrastructure deployments.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users_public (
  uid VARCHAR(128) PRIMARY KEY,
  display_name VARCHAR(80) NOT NULL,
  role VARCHAR(32) NOT NULL CHECK (role IN ('super_admin', 'admin', 'moderator', 'operator', 'contestant', 'spectator')),
  status VARCHAR(24) NOT NULL CHECK (status IN ('active', 'suspended', 'pending')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users_private (
  uid VARCHAR(128) PRIMARY KEY REFERENCES users_public(uid) ON DELETE CASCADE,
  email VARCHAR(254) NOT NULL UNIQUE,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admins (
  uid VARCHAR(128) PRIMARY KEY REFERENCES users_public(uid) ON DELETE CASCADE,
  email VARCHAR(254) NOT NULL,
  granted_by VARCHAR(128) NOT NULL REFERENCES users_public(uid),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_settings (
  setting_id VARCHAR(64) PRIMARY KEY,
  brand_name VARCHAR(80) NOT NULL,
  brand_slug VARCHAR(64) NOT NULL,
  environment VARCHAR(24) NOT NULL CHECK (environment IN ('development', 'staging', 'production')),
  api_version VARCHAR(24) NOT NULL,
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  default_locale VARCHAR(8) NOT NULL CHECK (default_locale IN ('fa', 'en')),
  allowed_module_ids JSONB NOT NULL DEFAULT '["core"]'::jsonb,
  updated_by VARCHAR(128) NOT NULL REFERENCES users_public(uid),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS service_registrations (
  service_id VARCHAR(128) PRIMARY KEY,
  module_name VARCHAR(64) NOT NULL,
  version VARCHAR(32) NOT NULL,
  base_url VARCHAR(256) NOT NULL,
  health_path VARCHAR(128) NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('healthy', 'degraded', 'unreachable', 'registered')),
  owner_uid VARCHAR(128) NOT NULL REFERENCES users_public(uid),
  capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_checked_at TIMESTAMPTZ,
  last_latency_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_events (
  event_id VARCHAR(128) PRIMARY KEY,
  correlation_id VARCHAR(128) NOT NULL,
  actor_uid VARCHAR(128) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  module VARCHAR(48) NOT NULL,
  action VARCHAR(64) NOT NULL,
  severity VARCHAR(16) NOT NULL CHECK (severity IN ('info', 'warn', 'error', 'critical')),
  resource_type VARCHAR(48) NOT NULL,
  resource_id VARCHAR(128) NOT NULL,
  outcome VARCHAR(16) NOT NULL CHECK (outcome IN ('success', 'failure', 'denied')),
  summary VARCHAR(280) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_events_actor_created ON audit_events (actor_uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_module_created ON audit_events (module, created_at DESC);
