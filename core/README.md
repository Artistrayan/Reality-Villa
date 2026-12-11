# @platform/core — Core Platform Module (v1.0.0)

## Responsibilities
1. **Identity & Authentication**: Verifies Firebase Auth ID tokens cryptographically (`firebase-admin/auth` `verifyIdToken`), synchronizes operational profiles (`users_public`) and isolated PII (`users_private`).
2. **RBAC Access Control**: Enforces role-to-permission policies (`super_admin`, `admin`, `moderator`, `operator`, `contestant`, `spectator`) on every API route.
3. **Global Configuration & Replaceable Branding**: Persists `brandName` and `brandSlug` in `platform_settings/global` and `.env`, allowing project renaming without refactoring source code.
4. **Universal Identifier Management**: Generates and validates typed prefixed IDs and correlation IDs (`^[a-zA-Z0-9_-]{3,128}$`).
5. **Typed Event Bus & Contracts**: Exposes `contracts/v1/core-api.ts` and `PlatformEventBus` so future modules subscribe cleanly without coupling to Core internals.
6. **Service Registry & Health Probes**: Tracks registered services in Firestore with SSRF-protected live HTTP health probing.
7. **Standardized Error Handling & Audit Trail**: Emits structured JSON logs and immutable `audit_events` records with `X-Correlation-Id`.
8. **API Versioning & Discovery**: Serves `/api/v1/core/*` with `X-API-Version: 1.0.0` and `/api/v1/core/openapi.json`.

## Running & Testing
```bash
npm install
npm run dev          # Starts Express + Vite on port 3000
npm run lint         # TypeScript type-check
npm run lint:rules   # Firebase Security Rules ESLint check
npm test             # Run unit & integration test suite
npm run build        # Build production frontend bundle
```
