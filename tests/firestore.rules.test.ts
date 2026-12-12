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
  VillaInstanceCreateInputSchema,
  VillaJoinInputSchema,
  VillaRoomStatus,
  VillaZoneId,
} from '../shared/types/world.ts';

describe('Phase 0 & Stage 1-2 Security Spec + Firestore Rules Hardening Verification', () => {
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

  it('enforces atomic join/leave participant counts and operator-gated instance creation in Stage 2 rules', () => {
    expect(rulesText).toMatch(
      /match \/villa_instances\/\{instanceId\}[\s\S]*\(isAdmin\(\) \|\| isOperator\(\)\)[\s\S]*getAfter\([\s\S]*villa_participants/,
    );
    expect(rulesText).toMatch(
      /match \/villa_participants\/\{participantId\}[\s\S]*incoming\(\)\.uid == request\.auth\.uid[\s\S]*allow delete: if false;/,
    );
  });

  it('validates all 8 blueprint collections exist in firestore.rules', () => {
    const collections = [
      'users_public',
      'users_private',
      'admins',
      'platform_settings',
      'service_registrations',
      'audit_events',
      'villa_instances',
      'villa_participants',
    ];
    for (const col of collections) {
      expect(rulesText).toContain(`match /${col}/`);
    }
  });

  it('rejects malformed or oversized inputs in shared Core and Stage 2 World schemas', () => {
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
      PlatformSettingsUpdateInputSchema.safeParse({
        brandName: 'Valid Brand',
        brandSlug: 'valid-brand',
        maintenanceMode: false,
        defaultLocale: 'fa',
        allowedModuleIds: Array.from({ length: 25 }, (_, i) => `mod_${i}`),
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
      }).success,
    ).toBe(true);

    expect(Object.values(VillaRoomStatus)).toContain('active');
  });
});
