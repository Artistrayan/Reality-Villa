import { describe, expect, it } from 'vitest';
import { AccessControlService } from '../../../core/src/rbac/access-control.ts';
import { AccountStatus, PermissionScope, UserRole } from '../../../shared/types/core.ts';

describe('AccessControlService (All 6 Roles & Hierarchy)', () => {
  const rbac = new AccessControlService();

  const actorFor = (role: UserRole, overrides: Partial<{ emailVerified: boolean; status: AccountStatus; uid: string }> = {}) => ({
    uid: overrides.uid ?? `uid_${role}`,
    email: `${role}@example.com`,
    emailVerified: overrides.emailVerified ?? true,
    displayName: role,
    role,
    status: overrides.status ?? AccountStatus.ACTIVE,
  });

  it('denies unverified emails and suspended accounts regardless of role', () => {
    expect(
      rbac.evaluate({
        actor: actorFor(UserRole.SUPER_ADMIN, { emailVerified: false }),
        permission: PermissionScope.PLATFORM_CONFIG_WRITE,
      }).allowed,
    ).toBe(false);

    expect(
      rbac.evaluate({
        actor: actorFor(UserRole.ADMIN, { status: AccountStatus.SUSPENDED }),
        permission: PermissionScope.IDENTITY_SELF_READ,
      }).allowed,
    ).toBe(false);
  });

  it('enforces exact permissions across spectator, contestant, operator, moderator, admin, and super_admin', () => {
    expect(
      rbac.evaluate({
        actor: actorFor(UserRole.SPECTATOR),
        permission: PermissionScope.SERVICE_HEALTH_PROBE,
      }).allowed,
    ).toBe(false);

    expect(
      rbac.evaluate({
        actor: actorFor(UserRole.CONTESTANT),
        permission: PermissionScope.IDENTITY_ADMIN_READ,
      }).allowed,
    ).toBe(false);

    expect(
      rbac.evaluate({
        actor: actorFor(UserRole.OPERATOR),
        permission: PermissionScope.SERVICE_HEALTH_PROBE,
      }).allowed,
    ).toBe(true);
    expect(
      rbac.evaluate({
        actor: actorFor(UserRole.OPERATOR),
        permission: PermissionScope.PLATFORM_CONFIG_WRITE,
      }).allowed,
    ).toBe(false);

    expect(
      rbac.evaluate({
        actor: actorFor(UserRole.MODERATOR),
        permission: PermissionScope.IDENTITY_ADMIN_READ,
      }).allowed,
    ).toBe(true);
    expect(
      rbac.evaluate({
        actor: actorFor(UserRole.MODERATOR),
        permission: PermissionScope.IDENTITY_ROLE_ASSIGN,
      }).allowed,
    ).toBe(false);

    expect(
      rbac.evaluate({
        actor: actorFor(UserRole.ADMIN),
        permission: PermissionScope.AUDIT_READ_ALL,
      }).allowed,
    ).toBe(true);

    for (const scope of Object.values(PermissionScope)) {
      expect(
        rbac.evaluate({
          actor: actorFor(UserRole.SUPER_ADMIN),
          permission: scope,
        }).allowed,
      ).toBe(true);
    }
  });

  it('prevents admin from escalating users to super_admin or modifying super_admin accounts', () => {
    expect(() =>
      rbac.assertRoleAssignmentAllowed(UserRole.ADMIN, UserRole.SPECTATOR, UserRole.SUPER_ADMIN),
    ).toThrow();

    expect(() =>
      rbac.assertRoleAssignmentAllowed(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SPECTATOR),
    ).toThrow();

    expect(() =>
      rbac.assertRoleAssignmentAllowed(UserRole.ADMIN, UserRole.SPECTATOR, UserRole.MODERATOR),
    ).not.toThrow();

    expect(() =>
      rbac.assertRoleAssignmentAllowed(UserRole.SUPER_ADMIN, UserRole.SPECTATOR, UserRole.SUPER_ADMIN),
    ).not.toThrow();
  });
});
