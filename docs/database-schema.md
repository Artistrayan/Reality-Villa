# Core Platform Database Schema & Architecture Decision

## Primary Database: Cloud Firestore (Active)
All persistent Core Platform data lives in Cloud Firestore (`ai-studio-19eb4526-36a1-4b2a-a949-67cd483f6cc2`), accessed via `ICoreStorageProvider` (`FirestoreCoreStorage`) forwarding verified user Bearer tokens so `firestore.rules` enforces database-level authorization.

### Active Collections (`firebase-blueprint.json`)
1. `/users_public/{userId}` — Non-PII operational identity (`uid`, `displayName`, `role`, `status`, `createdAt`, `updatedAt`).
2. `/users_private/{userId}` — Isolated PII (`uid`, `email`, `emailVerified`, `lastLoginAt`, `createdAt`, `updatedAt`), readable only by owner or verified admin.
3. `/admins/{userId}` — Trusted administrator grant registry (`uid`, `email`, `grantedBy`, `createdAt`).
4. `/platform_settings/{settingId}` — Global settings & replaceable brand (`settingId`, `brandName`, `brandSlug`, `environment`, `apiVersion`, `maintenanceMode`, `defaultLocale`, `allowedModuleIds`, `updatedBy`, `createdAt`, `updatedAt`).
5. `/service_registrations/{serviceId}` — Registered modules (`serviceId`, `moduleName`, `version`, `baseUrl`, `healthPath`, `status`, `ownerUid`, `capabilities`, `lastCheckedAt`, `lastLatencyMs`, `createdAt`, `updatedAt`).
6. `/audit_events/{eventId}` — Immutable audit trail (`eventId`, `correlationId`, `actorUid`, `actorRole`, `module`, `action`, `severity`, `resourceType`, `resourceId`, `outcome`, `summary`, `createdAt`).
7. `/villa_instances/{instanceId}` — Stage 2 Dedicated Server rooms and capacity metadata (`instanceId`, `roomCode`, `villaName`, `hostUid`, `status`, `maxPlayers`, `activeParticipantCount`, `initialZoneId`, `dedicatedServerEndpoint`, `createdAt`, `updatedAt`).
8. `/villa_participants/{participantId}` — Stage 2 participant online/offline presence keyed by `{instanceId}_{uid}` (`participantId`, `instanceId`, `uid`, `displayName`, `role`, `presenceStatus`, `activeZoneId`, `clientPlatform`, `qualityTier`, `avatarPresetId`, `outfitId`, `joinedAt`, `lastHeartbeatAt`, `disconnectedAt`, `updatedAt`).
9. `/seasons/{seasonId}` — Stage 3 season configuration, capacity, voting state, and non-PII accepted roster (`seasonId`, `title`, `slug`, `status`, `isDevelopmentConfig`, `applicationOpenAt`, `applicationCloseAt`, `startsAt`, `endsAt`, `maxParticipants`, `acceptedParticipantUids`, `acceptedRoster`, `eliminatedParticipantUids`, `votingEnabled`, `votingStatus`, `prizeSummary`, `rulesSummary`, `updatedBy`, `createdAt`, `updatedAt`).
10. `/season_applications/{applicationId}` — Private contestant application PII and admission decisions keyed by `{seasonId}_{applicantUid}` (readable only by owner, moderator, or admin).
11. `/season_votes/{voteId}` — Immutable single-ballot votes keyed by `{seasonId}_{voterUid}`.
12. `/user_preferences/{userId}` — Owner-isolated privacy, broadcast consent, notification, and avatar preferences.

## Secondary Schema Blueprint: PostgreSQL (Prepared, Inactive)
`database/migrations/0001_core_platform.sql` defines matching relational tables for future dedicated PostgreSQL infrastructure. It is **not** active alongside Firestore (no dual-write). Migration requires implementing `ICoreStorageProvider` for PostgreSQL without rewriting Core business services.

