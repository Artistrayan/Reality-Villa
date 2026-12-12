import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../../../firebase-applet-config.json' with { type: 'json' };
import type {
  BatchWriteOperation,
  DecodedTokenClaims,
  ICoreStorageProvider,
  IIdentityContract,
  VerifiedActor,
} from '../../../contracts/v1/core-api.ts';
import {
  AccountStatus,
  StandardErrorCode,
  UserRole,
  type UserPrivateProfile,
  type UserPublicProfile,
} from '../../../shared/types/core.ts';
import { PlatformError } from '../errors/platform-error.ts';
import { IdManager } from '../ids/id-manager.ts';
import type { AccessControlService } from '../rbac/access-control.ts';

function getFirebaseAdminAuth() {
  const adminApp = getApps().length
    ? getApp()
    : initializeApp({
        projectId: firebaseConfig.projectId,
      });
  return getAuth(adminApp);
}

export interface AuthenticatedContext {
  actor: VerifiedActor;
  idToken: string;
  decoded: DecodedIdToken;
}

export function resolveBootstrapAdminEmail(): string {
  const configured = process.env['CORE_BOOTSTRAP_ADMIN_EMAIL'];
  if (configured && configured.trim().length > 0) {
    return configured.trim().toLowerCase();
  }
  if (process.env['NODE_ENV'] !== 'production') {
    return 'tattoo.rayan2015@gmail.com';
  }
  return '';
}

export function validateDecodedClaimsForProject(
  decoded: DecodedTokenClaims,
  expectedProjectId: string,
): void {
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
  if (decoded.aud !== expectedProjectId || decoded.iss !== expectedIssuer) {
    throw new PlatformError(
      StandardErrorCode.UNAUTHORIZED,
      401,
      'Authentication token project or issuer does not match this platform.',
    );
  }
  if (!decoded.uid || typeof decoded.uid !== 'string') {
    throw new PlatformError(
      StandardErrorCode.UNAUTHORIZED,
      401,
      'Authentication token is missing subject identifier.',
    );
  }
  if (decoded.email_verified !== true) {
    throw new PlatformError(
      StandardErrorCode.FORBIDDEN,
      403,
      'Verified email address is required to access Core Platform.',
    );
  }
}

export class IdentityService implements IIdentityContract {
  private readonly store: ICoreStorageProvider;
  private readonly rbac: AccessControlService;
  private readonly roleMutationLocks = new Map<string, Promise<void>>();

  constructor(store: ICoreStorageProvider, rbac: AccessControlService) {
    this.store = store;
    this.rbac = rbac;
  }

  private async withTargetMutationLock<T>(targetUid: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.roleMutationLocks.get(targetUid) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => gate);
    this.roleMutationLocks.set(targetUid, tail);

    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (this.roleMutationLocks.get(targetUid) === tail) {
        this.roleMutationLocks.delete(targetUid);
      }
    }
  }

  async verifyBearerToken(
    authHeader: string | undefined,
  ): Promise<{ decoded: DecodedIdToken; idToken: string }> {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new PlatformError(
        StandardErrorCode.UNAUTHORIZED,
        401,
        'Authentication required: missing Bearer token.',
      );
    }

    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken || idToken.length > 8192) {
      throw new PlatformError(
        StandardErrorCode.UNAUTHORIZED,
        401,
        'Authentication required: malformed Bearer token.',
      );
    }

    let decoded: DecodedIdToken;
    try {
      decoded = await getFirebaseAdminAuth().verifyIdToken(idToken);
    } catch {
      throw new PlatformError(
        StandardErrorCode.UNAUTHORIZED,
        401,
        'Invalid or expired authentication token.',
      );
    }

    validateDecodedClaimsForProject(decoded, firebaseConfig.projectId);
    return { decoded, idToken };
  }

  async syncAndResolveActor(decoded: DecodedTokenClaims, idToken: string): Promise<VerifiedActor> {
    const uid = IdManager.assertValidId(decoded.uid, 'uid');
    const email = (decoded.email || '').trim().toLowerCase();
    const emailVerified = Boolean(decoded.email_verified);
    const displayName =
      (typeof decoded.name === 'string' && decoded.name.trim().slice(0, 80)) ||
      (email ? email.split('@')[0].slice(0, 80) : uid);

    const bootstrapEmail = resolveBootstrapAdminEmail();
    const isBootstrapAdmin =
      Boolean(bootstrapEmail) && emailVerified && email === bootstrapEmail;

    let publicProfile = await this.store.getDocument<UserPublicProfile>(
      'users_public',
      uid,
      idToken,
    );

    if (!publicProfile) {
      const initialRole = isBootstrapAdmin ? UserRole.SUPER_ADMIN : UserRole.SPECTATOR;
      publicProfile = await this.store.createDocumentWithServerTimestamps<UserPublicProfile>(
        'users_public',
        uid,
        {
          uid,
          displayName,
          role: initialRole,
          status: AccountStatus.ACTIVE,
        },
        ['createdAt', 'updatedAt'],
        idToken,
      );
    } else if (isBootstrapAdmin && publicProfile.role !== UserRole.SUPER_ADMIN) {
      publicProfile = await this.store.updateDocumentWithServerTimestamp<UserPublicProfile>(
        'users_public',
        uid,
        { role: UserRole.SUPER_ADMIN },
        ['updatedAt'],
        idToken,
      );
    }

    if (isBootstrapAdmin) {
      const adminGrant = await this.store.getDocument<{ uid: string }>('admins', uid, idToken);
      if (!adminGrant) {
        await this.store.createDocumentWithServerTimestamps(
          'admins',
          uid,
          {
            uid,
            email,
            grantedBy: uid,
          },
          ['createdAt'],
          idToken,
        );
      }
    }

    const privateProfile = await this.store.getDocument<UserPrivateProfile>(
      'users_private',
      uid,
      idToken,
    );

    if (!privateProfile && email) {
      await this.store.createDocumentWithServerTimestamps<UserPrivateProfile>(
        'users_private',
        uid,
        {
          uid,
          email,
          emailVerified,
        },
        ['lastLoginAt', 'createdAt', 'updatedAt'],
        idToken,
      );
    } else if (privateProfile && email) {
      await this.store.updateDocumentWithServerTimestamp<UserPrivateProfile>(
        'users_private',
        uid,
        {
          email,
          emailVerified,
        },
        ['lastLoginAt', 'updatedAt'],
        idToken,
      );
    }

    return {
      uid,
      email,
      emailVerified,
      displayName: publicProfile.displayName,
      role: publicProfile.role,
      status: publicProfile.status,
    };
  }

  async getFullProfile(
    uid: string,
    idToken: string,
  ): Promise<{ publicProfile: UserPublicProfile | null; privateProfile: UserPrivateProfile | null }> {
    IdManager.assertValidId(uid, 'uid');
    const [publicProfile, privateProfile] = await Promise.all([
      this.store.getDocument<UserPublicProfile>('users_public', uid, idToken),
      this.store.getDocument<UserPrivateProfile>('users_private', uid, idToken),
    ]);
    return { publicProfile, privateProfile };
  }

  async updateOwnDisplayName(
    uid: string,
    displayName: string,
    idToken: string,
  ): Promise<UserPublicProfile> {
    IdManager.assertValidId(uid, 'uid');
    const clean = displayName.trim();
    if (clean.length < 1 || clean.length > 80) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Display name must be between 1 and 80 characters.',
      );
    }
    return this.store.updateDocumentWithServerTimestamp<UserPublicProfile>(
      'users_public',
      uid,
      { displayName: clean },
      ['updatedAt'],
      idToken,
    );
  }

  async listPublicUsers(idToken: string): Promise<UserPublicProfile[]> {
    return this.store.listDocuments<UserPublicProfile>('users_public', idToken, 100);
  }

  async assignRoleAndStatus(
    actor: VerifiedActor,
    targetUid: string,
    nextRole: UserRole,
    nextStatus: AccountStatus,
    idToken: string,
  ): Promise<{ previousRole: UserRole; updated: UserPublicProfile }> {
    IdManager.assertValidId(targetUid, 'targetUid');

    if (targetUid === actor.uid && nextRole !== actor.role) {
      throw new PlatformError(
        StandardErrorCode.BAD_REQUEST,
        400,
        'Administrators cannot alter their own assigned role directly.',
      );
    }

    return this.withTargetMutationLock(targetUid, async () => {
      const existingVersioned = await this.store.getDocumentWithVersion<UserPublicProfile>(
        'users_public',
        targetUid,
        idToken,
      );
      if (!existingVersioned) {
        throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Target user profile not found.');
      }
      const existing = existingVersioned.data;

      this.rbac.assertRoleAssignmentAllowed(actor.role, existing.role, nextRole);

      const ops: BatchWriteOperation[] = [
        {
          type: 'update',
          collectionPath: 'users_public',
          docId: targetUid,
          data: { role: nextRole, status: nextStatus },
          updateMaskFields: ['role', 'status'],
          serverTimestampFields: ['updatedAt'],
          ...(existingVersioned.versionToken
            ? { expectedVersionToken: existingVersioned.versionToken }
            : {}),
        },
      ];

      const isPrivileged = nextRole === UserRole.ADMIN || nextRole === UserRole.SUPER_ADMIN;
      if (isPrivileged) {
        const targetPrivate = await this.store.getDocument<UserPrivateProfile>(
          'users_private',
          targetUid,
          idToken,
        );
        const existingAdmin = await this.store.getDocument<{ uid: string }>(
          'admins',
          targetUid,
          idToken,
        );
        if (!existingAdmin && targetPrivate?.email) {
          ops.push({
            type: 'create',
            collectionPath: 'admins',
            docId: targetUid,
            data: {
              uid: targetUid,
              email: targetPrivate.email,
              grantedBy: actor.uid,
            },
            serverTimestampFields: ['createdAt'],
          });
        }
      } else if (targetUid !== actor.uid) {
        const existingAdmin = await this.store.getDocument<{ uid: string }>(
          'admins',
          targetUid,
          idToken,
        );
        if (existingAdmin) {
          ops.push({
            type: 'delete',
            collectionPath: 'admins',
            docId: targetUid,
          });
        }
      }

      await this.store.commitBatch(ops, idToken);

      const updated = await this.store.getDocument<UserPublicProfile>(
        'users_public',
        targetUid,
        idToken,
      );
      if (!updated) {
        throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Updated user profile missing.');
      }

      return { previousRole: existing.role, updated };
    });
  }
}
