import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AuditEventInputSchema,
  PlatformSettingsUpdateInputSchema,
  ServiceRegistrationInputSchema,
  UserPublicProfileSchema,
} from '../shared/types/core.ts';

describe('Phase 0 Security Spec & Firestore Rules Hardening Verification', () => {
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

  it('enforces default-deny catch-all and verified email checks in firestore.rules', () => {
    expect(rulesText).toContain("rules_version = '2';");
    expect(rulesText).toContain('match /{document=**}');
    expect(rulesText).toContain('allow read, write: if false;');
    expect(rulesText).toContain('request.auth.token.email_verified == true');
  });

  it('locks audit_events against updates/deletes and validates all 6 blueprint collections', () => {
    const collections = [
      'users_public',
      'users_private',
      'admins',
      'platform_settings',
      'service_registrations',
      'audit_events',
    ];
    for (const col of collections) {
      expect(rulesText).toContain(`match /${col}/`);
    }
    expect(rulesText).toMatch(/match \/audit_events\/\{eventId\}[\s\S]*allow update: if false;[\s\S]*allow delete: if false;/);
  });

  it('rejects malformed or oversized inputs in shared contract schemas (Dirty Dozen parity)', () => {
    // Oversized ID & invalid role
    expect(
      UserPublicProfileSchema.safeParse({
        uid: 'x'.repeat(129),
        displayName: 'Test',
        role: 'spectator',
        status: 'active',
      }).success,
    ).toBe(false);

    // Invalid slug in platform settings
    expect(
      PlatformSettingsUpdateInputSchema.safeParse({
        brandName: 'Valid Brand',
        brandSlug: 'INVALID SLUG!',
        maintenanceMode: false,
        defaultLocale: 'fa',
        allowedModuleIds: ['core'],
      }).success,
    ).toBe(false);

    // Unbounded array (>24) in platform settings
    expect(
      PlatformSettingsUpdateInputSchema.safeParse({
        brandName: 'Valid Brand',
        brandSlug: 'valid-brand',
        maintenanceMode: false,
        defaultLocale: 'fa',
        allowedModuleIds: Array.from({ length: 25 }, (_, i) => `mod_${i}`),
      }).success,
    ).toBe(false);

    // Invalid service healthPath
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

    // Oversized audit summary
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
  });
});
