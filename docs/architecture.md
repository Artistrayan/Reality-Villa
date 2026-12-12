# Stage 1 Architecture — Core Platform (Audited)

## 1. Repository Modularity & Storage Abstraction
All modules live inside one Git monorepo with strict ownership boundaries:
- `shared/` — Cross-module primitives, enums, Zod validation schemas, and error codes.
- `contracts/v1/` — Versioned TypeScript interfaces (`ICoreStorageProvider`, `IIdentityContract`, `IAccessControlContract`, `IConfigContract`, `IServiceRegistryContract`, `IAuditLoggerContract`, `IEventBusContract`, `PlatformEventMap`).
- `core/` — Stage 1 Core Platform implementation (`@platform/core` v1.0.0).
- `database/` — PostgreSQL DDL parity blueprint (`0001_core_platform.sql`) — prepared for external deployment, NOT running simultaneously in this runtime.
- `infrastructure/` — Dockerfiles and Compose definitions — prepared for external deployment, NOT running in preview runtime.
- `tests/` — Independent unit, integration, and security test suites.
- `docs/` — Architecture, contract, schema, and audit documentation.

## 2. Primary Database Decision (Single Source of Truth)
- **Active Primary Database**: **Cloud Firestore** (`ai-studio-19eb4526-36a1-4b2a-a949-67cd483f6cc2`) is the sole active persistent store.
- **No Dual-Write**: PostgreSQL is NOT active simultaneously, eliminating split-brain or synchronization drift.
- **Migration Path Without Core Rewrite**: Core services (`IdentityService`, `PlatformConfigService`, `ServiceRegistryService`, `AuditLoggerService`) depend strictly on `ICoreStorageProvider` (`contracts/v1/core-api.ts`). Migrating to PostgreSQL later requires only implementing a `PostgresCoreStorage` adapter over `ICoreStorageProvider`.
- **Transactions & Atomic Writes**: Multi-document mutations (e.g., role updates synced with `admins` grants) execute via `commitBatch()` using Firestore `:commit`.
- **Backups**: Automated Firestore backups/PITR are managed at the GCP/Firebase Console level (not configured via local scripts in this environment).

## 3. Event Bus Architecture & Honest Limitations
- **Current Implementation (`PlatformEventBus`)**: Strictly **in-memory, single-process, non-durable** (`mode: 'in-memory-non-durable'`).
- **Safeguards Implemented**: Typed `EventEnvelope` with monotonic sequence numbers, idempotency-key deduplication window, bounded retry with isolation, and dead-letter capture (`getDeadLetters()`).
- **Explicit Limitation**: Events in memory are lost on process restart and do not span multiple container replicas.
- **Upgrade Path**: Replace `PlatformEventBus` behind `IEventBusContract` with Redis Streams or Google Cloud Pub/Sub before deploying multi-instance game/voice modules.

## 4. Infrastructure & Service Runtime Status
- **Operational in Runtime**: Express (`server.ts` port 3000), Vite, Cloud Firestore, Firebase Authentication (`verifyIdToken`), Health Checks (`/api/v1/core/health*`), Structured JSON Logging + `audit_events`.
- **Prepared Only (Not Running in Preview Runtime)**: PostgreSQL, Redis, Docker Compose stack, External Prometheus/Grafana Monitoring.

## 5. Rate Limiting & Multi-Node Redis Upgrade Architecture
- **Current Implementation (`InMemoryRateLimitStore`)**: Strictly **in-memory, single-instance** (`mode: 'in-memory-single-instance'`). Valid only when running a single Core Platform server process (such as current preview / Stage 1). It relies on `app.set('trust proxy', 1)` to extract client IP accurately behind Cloud Run / reverse proxies.
- **Multi-Node Limitation**: When deploying `N > 1` Core Platform replicas behind a load balancer, each replica maintains isolated memory buckets, effectively multiplying per-client allowance by `N`.
- **Redis Upgrade Path**: Implement `IRateLimitStore` (`core/src/middleware/security.ts`) backed by Redis using an atomic Lua sliding-window or fixed-window `INCR` + `PEXPIRE` script (`key = rl:{prefix}:{ip}:{windowBucket}`, returning `{ count, resetAtMs }`), sharing state across all horizontal replicas without altering Express route handlers.

## 6. Cross-Platform Clients (Web on GitHub Pages + Native Android)
- Both the Web SPA (`src/`) and Native Android Client (`modules/android-client/`) share the single versioned Backend API (`/api/v1/core/*`).
- All auth verification, RBAC checks, platform settings, and audit logging execute server-side; CORS strictly restricts browser `Origin` headers to configured Web origins while permitting `Origin`-less Native Android HTTP traffic authenticated via Firebase Bearer tokens.
- Full deployment, subpath build, and APK verification procedures live in `docs/multi-platform-deployment.md`.


## 6. Cross-Platform Clients (Web on GitHub Pages + Native Android)
- Both the Web SPA (`src/`) and Native Android Client (`modules/android-client/`) share the single versioned Backend API (`/api/v1/core/*`).
- All auth verification, RBAC checks, platform settings, and audit logging execute server-side; CORS strictly restricts browser `Origin` headers to configured Web origins while permitting `Origin`-less Native Android HTTP traffic authenticated via Firebase Bearer tokens.
- Full deployment, subpath build, and APK verification procedures live in `docs/multi-platform-deployment.md`.

