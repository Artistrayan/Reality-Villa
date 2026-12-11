# Stage 1 Architecture — Core Platform

## 1. Repository Modularity
All modules live inside one Git monorepo with strict ownership boundaries:
- `shared/` — Cross-module primitives, enums, Zod validation schemas, and error codes.
- `contracts/v1/` — Versioned TypeScript interfaces and event contracts (`PlatformEventMap`).
- `core/` — Stage 1 Core Platform implementation (`@platform/core` v1.0.0).
- `database/` — Relational SQL schema parity migrations (`0001_core_platform.sql`).
- `infrastructure/` — Containerization (`Dockerfile.core`, `docker-compose.yml`).
- `tests/` — Independent unit, integration, and security rules test suites.
- `docs/` — Architecture, contract, schema, and operations documentation.

Future modules (`modules/villa-world`, `modules/multiplayer`, `modules/avatar`, `modules/voice`, `modules/spectator`, `modules/camera-streaming`, `modules/season-management`, `modules/voting`, `modules/administration`, `modules/android-client`) will be introduced sequentially in Stages 2–10 and communicate strictly via `contracts/v1/` and Core APIs.

## 2. Replaceable Project Branding
The temporary name **Reality Villa** is never hardcoded into Core domain logic or schema keys. It lives in:
- Environment variables (`PLATFORM_BRAND_NAME`, `PLATFORM_BRAND_SLUG`, `VITE_PLATFORM_BRAND_NAME`)
- Persistent global configuration document (`platform_settings/global`)

Changing the platform name requires only an admin config update or environment change.

## 3. Persistence & Technology Choices
- **Runtime Database & Auth (Active Now)**: Google Cloud SQL Developer Edition quota was exhausted in the target GCP project (`DEVELOPER_EDITION_QUOTA_PER_PROJECT_EXHAUSTED`), so Stage 1 uses **Firebase Authentication** + **Cloud Firestore** (Enterprise edition) enforced by hardened Eight-Pillar `firestore.rules` and accessed via Web Modular SDK + Firestore v1 REST API with caller Bearer tokens.
- **PostgreSQL Parity**: `database/migrations/0001_core_platform.sql` and `infrastructure/docker/docker-compose.yml` maintain exact schema parity for dedicated PostgreSQL 16 + Redis 7 deployments.
- **Backend Runtime**: TypeScript + Express (`server.ts`) mounted on port `3000` with `X-API-Version: 1.0.0` and `X-Correlation-Id`.
