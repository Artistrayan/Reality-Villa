import type { DecodedIdToken } from 'firebase-admin/auth';
import { afterEach, describe, expect, it } from 'vitest';
import {
  resolveBootstrapAdminEmail,
  validateDecodedClaimsForProject,
} from '../../../core/src/identity/firebase-verifier.ts';
import { PlatformError } from '../../../core/src/errors/platform-error.ts';

function makeClaims(overrides: Partial<DecodedIdToken> = {}): DecodedIdToken {
  const nowSec = Math.floor(Date.now() / 1000);
  return {
    aud: 'robotic-maker-99v0l',
    auth_time: nowSec - 10,
    email: 'operator@example.com',
    email_verified: true,
    exp: nowSec + 3600,
    firebase: { identities: {}, sign_in_provider: 'google.com' },
    iat: nowSec - 10,
    iss: 'https://securetoken.google.com/robotic-maker-99v0l',
    sub: 'uid_valid_001',
    uid: 'uid_valid_001',
    ...overrides,
  };
}

describe('Firebase Token Claims & Bootstrap Admin Env Validation', () => {
  const origNodeEnv = process.env['NODE_ENV'];
  const origBootstrap = process.env['CORE_BOOTSTRAP_ADMIN_EMAIL'];

  afterEach(() => {
    if (origNodeEnv === undefined) delete process.env['NODE_ENV'];
    else process.env['NODE_ENV'] = origNodeEnv;
    if (origBootstrap === undefined) delete process.env['CORE_BOOTSTRAP_ADMIN_EMAIL'];
    else process.env['CORE_BOOTSTRAP_ADMIN_EMAIL'] = origBootstrap;
  });

  it('accepts valid verified token claims matching expected projectId and issuer', () => {
    expect(() =>
      validateDecodedClaimsForProject(makeClaims(), 'robotic-maker-99v0l'),
    ).not.toThrow();
  });

  it('rejects token from wrong Firebase project (aud/iss mismatch)', () => {
    const wrongProject = makeClaims({
      aud: 'other-firebase-project',
      iss: 'https://securetoken.google.com/other-firebase-project',
    });
    expect(() =>
      validateDecodedClaimsForProject(wrongProject, 'robotic-maker-99v0l'),
    ).toThrow(PlatformError);
  });

  it('rejects token with unverified email', () => {
    const unverified = makeClaims({ email_verified: false });
    expect(() =>
      validateDecodedClaimsForProject(unverified, 'robotic-maker-99v0l'),
    ).toThrow(PlatformError);
  });

  it('rejects token missing uid subject', () => {
    const missingUid = makeClaims({ uid: '' });
    expect(() =>
      validateDecodedClaimsForProject(missingUid, 'robotic-maker-99v0l'),
    ).toThrow(PlatformError);
  });

  it('requires CORE_BOOTSTRAP_ADMIN_EMAIL in production mode', () => {
    process.env['NODE_ENV'] = 'production';
    delete process.env['CORE_BOOTSTRAP_ADMIN_EMAIL'];
    expect(resolveBootstrapAdminEmail()).toBe('');

    process.env['CORE_BOOTSTRAP_ADMIN_EMAIL'] = 'SecurityLead@Example.com ';
    expect(resolveBootstrapAdminEmail()).toBe('securitylead@example.com');
  });
});
