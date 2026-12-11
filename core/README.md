# @platform/core — Core Platform Module (v1.0.0)

## Responsibilities
1. **Identity & Authentication**: Verifies Firebase Auth ID tokens (`verifyIdToken` + explicit `aud`, `iss`, `uid`, `email_verified` assertions), synchronizes `users_public` and isolated `users_private`.
2. **RBAC Access Control**: Enforces role-to-permission matrix (`super_admin`, `admin`, `moderator`, `operator`, `contestant`, `spectator`) and strict role-assignment hierarchy.
3. **Global Configuration & Replaceable Branding**: Persists `brandName` and `brandSlug` in `platform_settings/global` and `.env`, allowing project renaming without refactoring source code.
4. **Storage Abstraction (`ICoreStorageProvider`)**: Currently backed by `FirestoreCoreStorage`; decouples Core services from database driver for clean future PostgreSQL migration.
5. **Typed Event Bus (`in-memory-non-durable`)**: Sequence-numbered `EventEnvelope`, idempotency deduplication, bounded retries, and dead-letter tracking (upgradeable to Redis Streams / Pub/Sub).
6. **Service Registry & Health Probes**: Tracks registered services with DNS-rebinding SSRF protection and live HTTP health probing.
7. **API Security & Versioning**: `/api/v1/core/*` with sliding-window rate limiting, strict CORS allowlist, defensive HTTP headers, 64KB payload limit, `X-API-Version: 1.0.0`, `X-Correlation-Id`, and `/api/v1/core/openapi.json`.
8. **Immutable Audit Trail**: Structured JSON logs + `audit_events` collection locked against modification/deletion.

## Running & Testing
```bash
npm install
npm run dev          # Starts Express + Vite on port 3000
npm run lint         # TypeScript type-check
npm run lint:rules   # Firebase Security Rules ESLint check
npm test             # Run unit, security, and integration tests
npm run build        # Build production frontend bundle
```
