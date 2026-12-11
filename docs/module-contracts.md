# Module Communication Contracts (v1.0.0)

Every module depends only on `contracts/v1/core-api.ts`, `shared/types/core.ts`, and `design/tokens.json`.

## Core Platform Contracts
- `ICoreStorageProvider`: Persistence contract (`FirestoreCoreStorage` active now; replaceable by PostgreSQL adapter).
- `IIdentityContract`: Token verification, profile hydration, and hierarchy-enforced role assignment.
- `IAccessControlContract`: Role-to-permission evaluation (`PermissionScope`).
- `IConfigContract`: Reading and updating `PlatformSettings` (including `brandName`).
- `IServiceRegistryContract`: Registering module base URLs, capabilities, and running SSRF-guarded health probes.
- `IAuditLoggerContract`: Writing and reading immutable `AuditEvent` records.
- `IEventBusContract`: Typed pub/sub over `PlatformEventMap` (`mode: 'in-memory-non-durable'`).

## Reserved Stage 2–10 Event Topics
- `villa.world.zone_loaded`
- `multiplayer.session.player_joined`
- `season.state.transitioned`
- `voting.ballot.cast`

## Core HTTP API Endpoints (`/api/v1/core`)
- `GET /api/v1/core/health` — Readiness & dependency health report
- `GET /api/v1/core/health/live` — Process liveness & runtime modes (`storageEngine`, `eventBusMode`)
- `GET /api/v1/core/health/ready` — Dependency readiness probe
- `GET /api/v1/core/openapi.json` — OpenAPI 3.1 contract specification
- `GET /api/v1/core/config/public` — Public brand name, slug, environment, API version
- `GET /api/v1/core/config` — Authenticated global platform settings
- `PUT /api/v1/core/config` — Admin-only update of brand & platform settings
- `GET /api/v1/core/identity/me` — Verify token, sync user profile, return permissions
- `PATCH /api/v1/core/identity/me` — Update own display name
- `GET /api/v1/core/identity/users` — List operational user profiles (`admin`/`moderator`)
- `PATCH /api/v1/core/identity/users/:uid/role` — Assign role and account status (`admin`/`super_admin` hierarchy)
- `GET /api/v1/core/rbac/matrix` — Retrieve canonical RBAC permission matrix
- `GET /api/v1/core/services` — List registered module services
- `POST /api/v1/core/services` — Register or update a module service (`admin`)
- `POST /api/v1/core/services/:serviceId/probe` — Probe a service health endpoint (`admin`/`operator`)
- `GET /api/v1/core/audit` — Retrieve scoped immutable audit log entries
