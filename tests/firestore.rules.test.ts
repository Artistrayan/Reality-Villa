import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AuditEventInputSchema,
  PlatformSettingsUpdateInputSchema,
  ServiceRegistrationInputSchema,
  UserPublicProfileSchema,
} from '../shared/types/core.ts';
import {
  SeasonApplicationInputSchema,
  SeasonUpsertInputSchema,
  SeasonVoteInputSchema,
  UserPreferencesUpdateInputSchema,
} from '../shared/types/seasons.ts';
import {
  VillaInstanceCreateInputSchema,
  VillaJoinInputSchema,
  VillaRoomStatus,
  VillaZoneId,
} from '../shared/types/world.ts';

describe('Phase 0 & Stage 1-3 Security Spec + Firestore Rules Hardening Verification', () => {
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

  it('enforces default-deny catch-all and verified email checks in firestore.rules', () => {
    expect(rulesText).toContain("rules_version = '2';");
    expect(rulesText).toContain('match /{document=**}');
    expect(rulesText).toContain('allow read, write: if false;');
    expect(rulesText).toContain('request.auth.token.email_verified == true');
  });

  it('locks admin grants & super_admin promotions to isSuperAdmin() directly in firestore.rules', () => {
    expect(rulesText).toContain('function isSuperAdmin()');
    expect(rulesText).toContain('function isPrivilegedRole(role)');
    expect(rulesText).toMatch(
      /match \/users_public\/\{userId\}[\s\S]*!isPrivilegedRole\(existing\(\)\.role\)\s*&&\s*!isPrivilegedRole\(incoming\(\)\.role\)/,
    );
    expect(rulesText).toMatch(/match \/admins\/\{userId\}[\s\S]*allow create:[\s\S]*isSuperAdmin\(\)/);
    expect(rulesText).toMatch(/match \/admins\/\{userId\}[\s\S]*allow update: if false;/);
    expect(rulesText).toMatch(/match \/admins\/\{userId\}[\s\S]*allow delete:[\s\S]*isSuperAdmin\(\)/);
  });

  it('isolates users_private PII and prevents direct client read/write on admin/audit records', () => {
    expect(rulesText).toMatch(
      /match \/users_private\/\{userId\}[\s\S]*allow get: if isValidId\(userId\) && \(isOwner\(userId\) \|\| isAdmin\(\)\);/,
    );
    expect(rulesText).toMatch(
      /match \/platform_settings\/\{settingId\}[\s\S]*allow list: if isAdmin\(\);[\s\S]*allow delete: if false;/,
    );
    expect(rulesText).toMatch(
      /match \/audit_events\/\{eventId\}[\s\S]*incoming\(\)\.actorRole == get\([\s\S]*users_public[\s\S]*\)\.data\.role[\s\S]*allow update: if false;[\s\S]*allow delete: if false;/,
    );
  });

  it('enforces atomic join/leave participant counts, spectator avatar block, and operator-gated instance creation in Stage 2 rules', () => {
    expect(rulesText).toMatch(
      /match \/villa_instances\/\{instanceId\}[\s\S]*\(isAdmin\(\) \|\| isOperator\(\)\)[\s\S]*getAfter\([\s\S]*villa_participants/,
    );
    expect(rulesText).toMatch(
      /match \/villa_participants\/\{participantId\}[\s\S]*incoming\(\)\.uid == request\.auth\.uid[\s\S]*incoming\(\)\.role != 'spectator'[\s\S]*allow delete: if false;/,
    );
  });

  it('enforces PII isolation for season_applications, admin-only seasons, immutable single-ballot season_votes, and owner-only user_preferences', () => {
    expect(rulesText).toMatch(/match \/seasons\/\{seasonId\}[\s\S]*isAdmin\(\)[\s\S]*allow delete: if false;/);
    expect(rulesText).toMatch(
      /match \/season_applications\/\{applicationId\}[\s\S]*resource\.data\.applicantUid == request\.auth\.uid[\s\S]*allow delete: if false;/,
    );
    expect(rulesText).toMatch(
      /match \/season_votes\/\{voteId\}[\s\S]*votingEnabled == true[\s\S]*allow update: if false;[\s\S]*allow delete: if false;/,
    );
    expect(rulesText).toMatch(
      /match \/user_preferences\/\{userId\}[\s\S]*isOwner\(userId\)[\s\S]*allow delete: if false;/,
    );
  });

  it('validates all 12 blueprint collections exist in firestore.rules and match firebase-blueprint.json', () => {
    const blueprint = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'),
    ) as { firestore: Record<string, unknown> };
    const collections = [
      'users_public',
      'users_private',
      'admins',
      'platform_settings',
      'service_registrations',
      'audit_events',
      'villa_instances',
      'villa_participants',
      'seasons',
      'season_applications',
      'season_votes',
      'user_preferences',
    ];
    for (const col of collections) {
      expect(rulesText).toContain(`match /${col}/`);
      expect(Object.keys(blueprint.firestore).some((p) => p.startsWith(`/${col}/`))).toBe(true);
    }
  });

  it('rejects malformed, underage, or unconsented inputs in shared Core, World, and Stage 3 Seasons schemas', () => {
    expect(
      UserPublicProfileSchema.safeParse({
        uid: 'x'.repeat(129),
        displayName: 'Test',
        role: 'spectator',
        status: 'active',
      }).success,
    ).toBe(false);

    expect(
      PlatformSettingsUpdateInputSchema.safeParse({
        brandName: 'Valid Brand',
        brandSlug: 'INVALID SLUG!',
        maintenanceMode: false,
        defaultLocale: 'fa',
        allowedModuleIds: ['core'],
      }).success,
    ).toBe(false);

    expect(
      ServiceRegistrationInputSchema.safeParse({
        serviceId: 'svc_test_1',
        moduleName: 'villa-world',
        version: '1.0.0',
        baseUrl: 'https://example.com',
        healthPath: 'no-leading-slash',
        capabilities: ['world'],
      }).success,
    ).toBe(false);

    expect(
      AuditEventInputSchema.safeParse({
        module: 'core',
        action: 'test',
        severity: 'info',
        resourceType: 'users_public',
        resourceId: 'uid_1',
        outcome: 'success',
        summary: 'a'.repeat(281),
      }).success,
    ).toBe(false);

    expect(
      VillaInstanceCreateInputSchema.safeParse({
        instanceId: 'room_01',
        roomCode: 'bad-code',
        villaName: 'Main Villa',
        maxPlayers: 16,
      }).success,
    ).toBe(false);

    expect(
      VillaJoinInputSchema.safeParse({
        initialZoneId: VillaZoneId.POOL_DECK,
        clientPlatform: 'ue5-android',
        avatarPresetId: 'avatar_architect_01',
      }).success,
    ).toBe(true);

    // Stage 3 checks: reject < 18 age and unconsented broadcast submission
    expect(
      SeasonApplicationInputSchema.safeParse({
        fullName: 'Young Applicant',
        age: 17,
        cityRegion: 'Shiraz',
        relationshipIntention: 'undecided',
        bio: 'Testing age gate minimum requirement.',
        broadcastConsentAccepted: true,
      }).success,
    ).toBe(false);

    expect(
      SeasonApplicationInputSchema.safeParse({
        fullName: 'Adult Applicant',
        age: 24,
        cityRegion: 'Tehran',
        relationshipIntention: 'serious_connection',
        bio: 'Ready for the Villa experience.',
        broadcastConsentAccepted: false,
      }).success,
    ).toBe(false);

    expect(
      SeasonUpsertInputSchema.safeParse({
        seasonId: 'season_01',
        title: 'Season 1',
        slug: 'INVALID SLUG',
        status: 'active',
        isDevelopmentConfig: true,
        applicationOpenAt: '2026-12-01T00:00:00.000Z',
        applicationCloseAt: '2026-12-10T00:00:00.000Z',
        startsAt: '2026-12-15T00:00:00.000Z',
        endsAt: '2026-12-30T00:00:00.000Z',
        maxParticipants: 12,
        prizeSummary: 'Grand Showcase',
        rulesSummary: 'Standard verified Villa conduct guidelines.',
      }).success,
    ).toBe(false);

    expect(SeasonVoteInputSchema.safeParse({ candidateUid: 'x' }).success).toBe(false);
    expect(
      UserPreferencesUpdateInputSchema.safeParse({
        profileVisibility: 'public_showcase',
        broadcastRecordingConsent: true,
        privacyPolicyAccepted: true,
        notifySeasonUpdates: true,
        notifyVotingAlerts: true,
        notifyVillaInvites: true,
      }).success,
    ).toBe(true);

    expect(Object.values(VillaRoomStatus)).toContain('active');
  });
});
