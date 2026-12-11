import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../../../firebase-applet-config.json' with { type: 'json' };
import type { VerifiedActor } from '../../../contracts/v1/core-api.ts';
import {
  AccountStatus,
  StandardErrorCode,
  UserRole,
  type UserPrivateProfile,
  type UserPublicProfile,
} from '../../../shared/types/core.ts';
import { PlatformError } from '../errors/platform-error.ts';
import { IdManager } from '../ids/id-manager.ts';
import type { FirestoreRestClient } from '../storage/firestore-rest.ts';

const BOOTSTRAP_ADMIN_EMAIL = 'tattoo.rayan2015@gmail.com';

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

const adminAuth = getAuth(adminApp);

export interface AuthenticatedContext {
  actor: VerifiedActor;
  idToken: string;
  decoded: DecodedIdToken;
}

export class IdentityService {
  private readonly store: FirestoreRestClient;

  constructor(store: FirestoreRestClient) {
    this.store = store;
  }

  async verifyBearerToken(authHeader: string | undefined): Promise<{ decoded: DecodedIdToken; idToken: string }> {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new PlatformError(
        StandardErrorCode.UNAUTHORIZED,
        401,
        'Authentication required: missing Bearer token.',
      );
    }

    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken) {
      throw new PlatformError(
        StandardErrorCode.UNAUTHORIZED,
        401,
        'Authentication required: empty Bearer token.',
      );
    }

    try {
      const decoded = await adminAuth.verifyIdToken(idToken);
      return { decoded, idToken };
    } catch {
      throw new PlatformError(
        StandardErrorCode.UNAUTHORIZED,
        401,
        'Invalid or expired authentication token.',
      );
    }
  }

  async syncAndResolveActor(decoded: DecodedIdToken, idToken: string): Promise<VerifiedActor> {
    const uid = IdManager.assertValidId(decoded.uid, 'uid');
    const email = (decoded.email || '').trim().toLowerCase();
    const emailVerified = Boolean(decoded.email_verified);
    const displayName =
      (typeof decoded.name === 'string' && decoded.name.trim().slice(0, 80)) ||
      (email ? email.split('@')[0].slice(0, 80) : uid);

    const isBootstrapAdmin = emailVerified && email === BOOTSTRAP_ADMIN_EMAIL;

    let publicProfile = await this.store.getDocument<UserPublicProfile>('users_public', uid, idToken);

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

    const existing = await this.store.getDocument<UserPublicProfile>('users_public', targetUid, idToken);
    if (!existing) {
      throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Target user profile not found.');
    }

    const updated = await this.store.updateDocumentWithServerTimestamp<UserPublicProfile>(
      'users_public',
      targetUid,
      { role: nextRole, status: nextStatus },
      ['updatedAt'],
      idToken,
    );

    const isPrivileged = nextRole === UserRole.ADMIN || nextRole === UserRole.SUPER_ADMIN;
    if (isPrivileged) {
      const targetPrivate = await this.store.getDocument<UserPrivateProfile>(
        'users_private',
        targetUid,
        idToken,
      );
      const existingAdmin = await this.store.getDocument<{ uid: string }>('admins', targetUid, idToken);
      if (!existingAdmin && targetPrivate?.email) {
        await this.store.createDocumentWithServerTimestamps(
          'admins',
          targetUid,
          {
            uid: targetUid,
            email: targetPrivate.email,
            grantedBy: actor.uid,
          },
          ['createdAt'],
          idToken,
        );
      }
    } else if (targetUid !== actor.uid) {
      await this.store.deleteDocument('admins', targetUid, idToken);
    }

    return { previousRole: existing.role, updated };
  }
}
