# Core Platform Database Schema

## Active Firestore Collections (`firebase-blueprint.json`)
1. `/users_public/{userId}` — Non-PII operational identity (`uid`, `displayName`, `role`, `status`, `createdAt`, `updatedAt`).
2. `/users_private/{userId}` — Isolated PII (`uid`, `email`, `emailVerified`, `lastLoginAt`, `createdAt`, `updatedAt`), readable only by owner or verified admin.
3. `/admins/{userId}` — Trusted administrator grant registry (`uid`, `email`, `grantedBy`, `createdAt`).
4. `/platform_settings/{settingId}` — Global settings & replaceable brand (`settingId`, `brandName`, `brandSlug`, `environment`, `apiVersion`, `maintenanceMode`, `defaultLocale`, `allowedModuleIds`, `updatedBy`, `createdAt`, `updatedAt`).
5. `/service_registrations/{serviceId}` — Registered modules (`serviceId`, `moduleName`, `version`, `baseUrl`, `healthPath`, `status`, `ownerUid`, `capabilities`, `lastCheckedAt`, `lastLatencyMs`, `createdAt`, `updatedAt`).
6. `/audit_events/{eventId}` — Immutable audit trail (`eventId`, `correlationId`, `actorUid`, `actorRole`, `module`, `action`, `severity`, `resourceType`, `resourceId`, `outcome`, `summary`, `createdAt`).

## PostgreSQL Parity Migration
See `database/migrations/0001_core_platform.sql` for the matching relational DDL used in containerized PostgreSQL deployments.
