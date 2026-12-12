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

## Stage 2 Villa World Contracts (`contracts/v1/world-api.ts`, `/api/v1/world`)
- `IVillaWorldContract`: Server-authoritative room/instance management, 7-zone catalog, and online/offline presence tracking over `ICoreStorageProvider`.
- `GET /api/v1/world/health` — Villa World module liveness and zone count
- `GET /api/v1/world/openapi.json` — OpenAPI 3.1 contract specification
- `GET /api/v1/world/public-overview` — Public non-PII 7-zone architecture overview and WebRTC stream status (`not_connected`)
- `GET /api/v1/world/zones` — Authoritative 7 Villa zones and streaming groups (authenticated)
- `GET /api/v1/world/instances` — List active/available rooms (`PLATFORM_READ`)
- `POST /api/v1/world/instances` — Create/register Dedicated Server room (`operator`/`admin`)
- `GET /api/v1/world/instances/:instanceId` — Retrieve room metadata and participant presence
- `GET /api/v1/world/instances/:instanceId/directory` — Non-PII online/offline directory for Spectators and Participants
- `PATCH /api/v1/world/instances/:instanceId/state` — Transition room lifecycle (`provisioning`, `active`, `draining`, `closed`)
- `POST /api/v1/world/instances/:instanceId/join` — Register authenticated non-spectator participant join and online presence
- `POST /api/v1/world/instances/:instanceId/heartbeat` — Report active spatial zone and presence heartbeat (non-spectator)
- `POST /api/v1/world/instances/:instanceId/leave` — Mark participant offline on disconnect or operator kick

## Stage 3 Seasons, Admission, Voting & Account Contracts (`contracts/v1/seasons-api.ts`, `/api/v1/seasons`)
- `ISeasonManagementContract` & `IAccountPreferencesContract` over `ICoreStorageProvider`
- `GET /api/v1/seasons/health` — Seasons module health and SMS verification provider status (`not_connected`)
- `GET /api/v1/seasons/openapi.json` — OpenAPI 3.1 contract specification
- `GET /api/v1/seasons/public` — Public non-PII active/archived seasons summary
- `GET /api/v1/seasons` — Authenticated season list
- `PUT /api/v1/seasons/:seasonId` — Create or update season configuration (`admin`)
- `GET /api/v1/seasons/:seasonId/roster` — Non-PII accepted & eliminated participant roster
- `GET /api/v1/seasons/:seasonId/my-application` — Caller's own application status tracker
- `POST /api/v1/seasons/:seasonId/apply` — Save draft or submit season application (enforces age >= 18 and explicit consent)
- `GET /api/v1/seasons/:seasonId/applications` — List season applications (`admin`/`moderator` only)
- `PATCH /api/v1/seasons/:seasonId/applications/:applicantUid/decision` — Review and admit/waitlist/reject applicant (`admin`)
- `POST /api/v1/seasons/:seasonId/vote` — Cast single verified ballot per season
- `GET /api/v1/seasons/:seasonId/votes/summary` — Caller ballot receipt and tallies
- `GET /api/v1/seasons/account/me` — User preferences and real participation history
- `PUT /api/v1/seasons/account/preferences` — Update privacy, broadcast consent, and notification preferences

