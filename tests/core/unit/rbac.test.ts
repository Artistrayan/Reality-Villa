import { describe, expect, it } from 'vitest';
import { AccessControlService } from '../../../core/src/rbac/access-control.ts';
import { AccountStatus, PermissionScope, UserRole } from '../../../shared/types/core.ts';

describe('AccessControlService', () => {
  const rbac = new AccessControlService();

  it('denies unverified emails even for admin roles', () => {
    const result = rbac.evaluate({
      actor: {
        uid: 'user_unverified',
        email: 'admin@example.com',
        emailVerified: false,
        displayName: 'Admin',
        role: UserRole.ADMIN,
        status: AccountStatus.ACTIVE,
      },
      permission: PermissionScope.PLATFORM_CONFIG_WRITE,
    });
    expect(result.allowed).toBe(false);
  });

  it('denies suspended accounts', () => {
    const result = rbac.evaluate({
      actor: {
        uid: 'user_suspended',
        email: 'user@example.com',
        emailVerified: true,
        displayName: 'User',
        role: UserRole.CONTESTANT,
        status: AccountStatus.SUSPENDED,
      },
      permission: PermissionScope.PLATFORM_READ,
    });
    expect(result.allowed).toBe(false);
  });

  it('blocks spectators from assigning roles or updating global config', () => {
    const spectator = {
      uid: 'spec_1',
      email: 'spec@example.com',
      emailVerified: true,
      displayName: 'Spectator',
      role: UserRole.SPECTATOR,
      status: AccountStatus.ACTIVE,
    };

    expect(
      rbac.evaluate({ actor: spectator, permission: PermissionScope.IDENTITY_ROLE_ASSIGN }).allowed,
    ).toBe(false);
    expect(
      rbac.evaluate({ actor: spectator, permission: PermissionScope.PLATFORM_CONFIG_WRITE }).allowed,
    ).toBe(false);
    expect(
      rbac.evaluate({
        actor: spectator,
        permission: PermissionScope.IDENTITY_SELF_WRITE,
        resourceOwnerUid: 'spec_1',
      }).allowed,
    ).toBe(true);
  });

  it('allows super_admin all defined permissions', () => {
    const superAdmin = {
      uid: 'admin_1',
      email: 'admin@example.com',
      emailVerified: true,
      displayName: 'Root',
      role: UserRole.SUPER_ADMIN,
      status: AccountStatus.ACTIVE,
    };

    for (const scope of Object.values(PermissionScope)) {
      expect(rbac.evaluate({ actor: superAdmin, permission: scope }).allowed).toBe(true);
    }
  });
});
