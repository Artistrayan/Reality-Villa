import type {
  AccessEvaluationRequest,
  AccessEvaluationResult,
  IAccessControlContract,
} from '../../../contracts/v1/core-api.ts';
import {
  AccountStatus,
  PermissionScope,
  StandardErrorCode,
  UserRole,
} from '../../../shared/types/core.ts';
import { PlatformError } from '../errors/platform-error.ts';

const ROLE_PERMISSION_MATRIX: Record<UserRole, readonly PermissionScope[]> = {
  [UserRole.SUPER_ADMIN]: Object.values(PermissionScope),
  [UserRole.ADMIN]: [
    PermissionScope.PLATFORM_READ,
    PermissionScope.PLATFORM_CONFIG_WRITE,
    PermissionScope.IDENTITY_SELF_READ,
    PermissionScope.IDENTITY_SELF_WRITE,
    PermissionScope.IDENTITY_ADMIN_READ,
    PermissionScope.IDENTITY_ROLE_ASSIGN,
    PermissionScope.SERVICE_REGISTRY_READ,
    PermissionScope.SERVICE_REGISTRY_WRITE,
    PermissionScope.SERVICE_HEALTH_PROBE,
    PermissionScope.AUDIT_READ_OWN,
    PermissionScope.AUDIT_READ_ALL,
    PermissionScope.AUDIT_WRITE,
  ],
  [UserRole.MODERATOR]: [
    PermissionScope.PLATFORM_READ,
    PermissionScope.IDENTITY_SELF_READ,
    PermissionScope.IDENTITY_SELF_WRITE,
    PermissionScope.IDENTITY_ADMIN_READ,
    PermissionScope.SERVICE_REGISTRY_READ,
    PermissionScope.AUDIT_READ_OWN,
    PermissionScope.AUDIT_WRITE,
  ],
  [UserRole.OPERATOR]: [
    PermissionScope.PLATFORM_READ,
    PermissionScope.IDENTITY_SELF_READ,
    PermissionScope.IDENTITY_SELF_WRITE,
    PermissionScope.SERVICE_REGISTRY_READ,
    PermissionScope.SERVICE_HEALTH_PROBE,
    PermissionScope.AUDIT_READ_OWN,
    PermissionScope.AUDIT_WRITE,
  ],
  [UserRole.CONTESTANT]: [
    PermissionScope.PLATFORM_READ,
    PermissionScope.IDENTITY_SELF_READ,
    PermissionScope.IDENTITY_SELF_WRITE,
    PermissionScope.AUDIT_READ_OWN,
    PermissionScope.AUDIT_WRITE,
  ],
  [UserRole.SPECTATOR]: [
    PermissionScope.PLATFORM_READ,
    PermissionScope.IDENTITY_SELF_READ,
    PermissionScope.IDENTITY_SELF_WRITE,
    PermissionScope.AUDIT_READ_OWN,
    PermissionScope.AUDIT_WRITE,
  ],
};

const ROLE_RANK: Record<UserRole, number> = {
  [UserRole.SPECTATOR]: 1,
  [UserRole.CONTESTANT]: 2,
  [UserRole.OPERATOR]: 3,
  [UserRole.MODERATOR]: 4,
  [UserRole.ADMIN]: 5,
  [UserRole.SUPER_ADMIN]: 6,
};

export class AccessControlService implements IAccessControlContract {
  getPermissionsForRole(role: UserRole): PermissionScope[] {
    return [...(ROLE_PERMISSION_MATRIX[role] ?? [])];
  }

  getRoleMatrix(): Record<UserRole, PermissionScope[]> {
    const matrix = {} as Record<UserRole, PermissionScope[]>;
    for (const role of Object.values(UserRole)) {
      matrix[role] = this.getPermissionsForRole(role);
    }
    return matrix;
  }

  hasPermission(role: UserRole, permission: PermissionScope): boolean {
    const allowed = ROLE_PERMISSION_MATRIX[role];
    return Boolean(allowed && allowed.includes(permission));
  }

  evaluate(request: AccessEvaluationRequest): AccessEvaluationResult {
    const { actor, permission, resourceOwnerUid } = request;

    if (actor.status !== AccountStatus.ACTIVE) {
      return {
        allowed: false,
        reason: `Account status '${actor.status}' is not active.`,
        evaluatedRole: actor.role,
        requiredPermission: permission,
      };
    }

    if (!actor.emailVerified) {
      return {
        allowed: false,
        reason: 'Verified email is required for protected operations.',
        evaluatedRole: actor.role,
        requiredPermission: permission,
      };
    }

    if (this.hasPermission(actor.role, permission)) {
      return {
        allowed: true,
        reason: `Granted via role '${actor.role}'.`,
        evaluatedRole: actor.role,
        requiredPermission: permission,
      };
    }

    if (
      resourceOwnerUid &&
      resourceOwnerUid === actor.uid &&
      (permission === PermissionScope.IDENTITY_SELF_READ ||
        permission === PermissionScope.IDENTITY_SELF_WRITE ||
        permission === PermissionScope.AUDIT_READ_OWN)
    ) {
      return {
        allowed: true,
        reason: 'Granted via verified resource ownership.',
        evaluatedRole: actor.role,
        requiredPermission: permission,
      };
    }

    return {
      allowed: false,
      reason: `Role '${actor.role}' lacks required permission '${permission}'.`,
      evaluatedRole: actor.role,
      requiredPermission: permission,
    };
  }

  assertAccess(request: AccessEvaluationRequest): void {
    const decision = this.evaluate(request);
    if (!decision.allowed) {
      throw new PlatformError(StandardErrorCode.FORBIDDEN, 403, decision.reason, {
        requiredPermission: decision.requiredPermission,
        role: decision.evaluatedRole,
      });
    }
  }

  assertRoleAssignmentAllowed(
    actorRole: UserRole,
    targetCurrentRole: UserRole,
    nextRole: UserRole,
  ): void {
    if (!this.hasPermission(actorRole, PermissionScope.IDENTITY_ROLE_ASSIGN)) {
      throw new PlatformError(
        StandardErrorCode.FORBIDDEN,
        403,
        `Role '${actorRole}' is not permitted to assign roles.`,
      );
    }

    if (actorRole === UserRole.SUPER_ADMIN) {
      return;
    }

    // Non-super_admin (e.g., admin) cannot touch super_admin accounts or promote anyone to super_admin/admin
    if (
      ROLE_RANK[targetCurrentRole] >= ROLE_RANK[actorRole] ||
      ROLE_RANK[nextRole] >= ROLE_RANK[actorRole]
    ) {
      throw new PlatformError(
        StandardErrorCode.FORBIDDEN,
        403,
        `Role '${actorRole}' cannot modify or assign peer/higher role '${nextRole}'.`,
      );
    }
  }
}
