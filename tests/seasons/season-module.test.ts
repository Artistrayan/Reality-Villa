import express from 'express';
import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type {
  BatchWriteOperation,
  ICoreStorageProvider,
  VersionedDocument,
} from '../../contracts/v1/core-api.ts';
import { PlatformError } from '../../core/src/errors/platform-error.ts';
import { createCorePlatform } from '../../core/src/index.ts';
import { createSeasonModuleRouter } from '../../modules/seasons/backend/season-router.ts';
import { createWorldModuleRouter } from '../../modules/villa-world/backend/world-router.ts';
import { AccountStatus, StandardErrorCode, UserRole } from '../../shared/types/core.ts';
import {
  AdmissionStatus,
  PhoneVerificationStatus,
  ProfileVisibility,
  SeasonStatus,
  VotingStatus,
  type AccountOverviewPayload,
  type SeasonApplication,
  type SeasonRecord,
  type SeasonVoteSummary,
} from '../../shared/types/seasons.ts';

class Stage3MemoryStorage implements ICoreStorageProvider {
  readonly engine = 'firestore' as const;
  private readonly collections = new Map<string, Map<string, Record<string, unknown>>>();
  private readonly versions = new Map<string, string>();
  private seq = 0;

  private col(name: string) {
    let map = this.collections.get(name);
    if (!map) {
      map = new Map();
      this.collections.set(name, map);
    }
    return map;
  }

  private bump(collectionPath: string, docId: string) {
    this.seq += 1;
    const token = `v_${this.seq}`;
    this.versions.set(`${collectionPath}/${docId}`, token);
    return token;
  }

  async getDocument<T>(collectionPath: string, docId: string): Promise<T | null> {
    const v = await this.getDocumentWithVersion<T>(collectionPath, docId);
    return v ? v.data : null;
  }

  async getDocumentWithVersion<T>(
    collectionPath: string,
    docId: string,
  ): Promise<VersionedDocument<T> | null> {
    const doc = this.col(collectionPath).get(docId);
    if (!doc) return null;
    return { data: { ...doc } as T, versionToken: this.versions.get(`${collectionPath}/${docId}`) };
  }

  async listDocuments<T>(collectionPath: string): Promise<T[]> {
    return [...this.col(collectionPath).values()].map((d) => ({ ...d }) as T);
  }

  async queryByField<T>(
    collectionPath: string,
    fieldPath: string,
    value: string | number | boolean,
  ): Promise<T[]> {
    return [...this.col(collectionPath).values()]
      .filter((d) => d[fieldPath] === value)
      .map((d) => ({ ...d }) as T);
  }

  async createDocumentWithServerTimestamps<T>(
    collectionPath: string,
    docId: string,
    data: Record<string, unknown>,
    serverTimestampFields: string[],
  ): Promise<T> {
    if (this.col(collectionPath).has(docId)) {
      throw new PlatformError(StandardErrorCode.CONFLICT, 409, 'Document already exists.');
    }
    const now = new Date().toISOString();
    const record: Record<string, unknown> = { ...data };
    for (const f of serverTimestampFields) record[f] = now;
    this.col(collectionPath).set(docId, record);
    this.bump(collectionPath, docId);
    return { ...record } as T;
  }

  async updateDocumentWithServerTimestamp<T>(
    collectionPath: string,
    docId: string,
    updates: Record<string, unknown>,
    serverTimestampFields: string[],
  ): Promise<T> {
    const existing = this.col(collectionPath).get(docId);
    if (!existing) throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Not found');
    const now = new Date().toISOString();
    const next: Record<string, unknown> = { ...existing, ...updates };
    for (const f of serverTimestampFields) next[f] = now;
    this.col(collectionPath).set(docId, next);
    this.bump(collectionPath, docId);
    return { ...next } as T;
  }

  async deleteDocument(collectionPath: string, docId: string): Promise<void> {
    this.col(collectionPath).delete(docId);
    this.versions.delete(`${collectionPath}/${docId}`);
  }

  async commitBatch(operations: BatchWriteOperation[]): Promise<void> {
    for (const op of operations) {
      if (op.type === 'update' && op.expectedVersionToken) {
        if (this.versions.get(`${op.collectionPath}/${op.docId}`) !== op.expectedVersionToken) {
          throw new PlatformError(StandardErrorCode.CONFLICT, 409, 'Version conflict');
        }
      }
    }
    for (const op of operations) {
      if (op.type === 'delete') {
        await this.deleteDocument(op.collectionPath, op.docId);
      } else if (op.type === 'create') {
        await this.createDocumentWithServerTimestamps(
          op.collectionPath,
          op.docId,
          op.data ?? {},
          op.serverTimestampFields ?? [],
        );
      } else {
        await this.updateDocumentWithServerTimestamp(
          op.collectionPath,
          op.docId,
          op.data ?? {},
          op.serverTimestampFields ?? [],
        );
      }
    }
  }

  async pingReachability() {
    return { reachable: true, latencyMs: 1, message: 'OK' };
  }
}

describe('Stage 3 Seasons, Admission, Voting, Account & Spectator RBAC Verification', () => {
  const storage = new Stage3MemoryStorage();
  const core = createCorePlatform({ storage, rateLimitMax: 200, rateLimitWindowMs: 60000 });
  const worldModule = createWorldModuleRouter(core);
  const seasonModule = createSeasonModuleRouter(core);
  let server: http.Server;
  let baseUrl = '';

  beforeAll(async () => {
    const app = express();
    app.use('/api/v1/core', core.router);
    app.use('/api/v1/world', worldModule.router);
    app.use('/api/v1/seasons', seasonModule.router);

    const seed = async (uid: string, email: string, role: UserRole) => {
      await storage.createDocumentWithServerTimestamps(
        'users_public',
        uid,
        { uid, displayName: uid, role, status: AccountStatus.ACTIVE },
        ['createdAt', 'updatedAt'],
      );
      await storage.createDocumentWithServerTimestamps(
        'users_private',
        uid,
        { uid, email, emailVerified: true },
        ['createdAt', 'updatedAt'],
      );
    };

    await seed('uid_admin', 'admin@example.com', UserRole.ADMIN);
    await seed('uid_spec1', 'spec1@example.com', UserRole.SPECTATOR);
    await seed('uid_spec2', 'spec2@example.com', UserRole.SPECTATOR);

    vi.spyOn(core.identity, 'verifyBearerToken').mockImplementation(async (header) => {
      const token = (header || '').replace(/^Bearer\s+/, '');
      const actors: Record<string, { uid: string; email: string }> = {
        tok_admin: { uid: 'uid_admin', email: 'admin@example.com' },
        tok_spec1: { uid: 'uid_spec1', email: 'spec1@example.com' },
        tok_spec2: { uid: 'uid_spec2', email: 'spec2@example.com' },
      };
      const hit = actors[token];
      if (!hit) throw new PlatformError(StandardErrorCode.UNAUTHORIZED, 401, 'Invalid token');
      return {
        idToken: token,
        decoded: { uid: hit.uid, email: hit.email, email_verified: true } as never,
      };
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr !== 'string') baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('blocks Spectators from participant avatar join/heartbeat while providing public-overview and non-PII directory', async () => {
    const publicOverview = await fetch(`${baseUrl}/api/v1/world/public-overview`);
    expect(publicOverview.status).toBe(200);
    const overviewBody = (await publicOverview.json()) as {
      data: {
        previewMode: string;
        unrealEngineTarget: string;
        unrealBuildVerified: boolean;
        liveStreamStatus: string;
        zones: unknown[];
      };
    };
    expect(overviewBody.data.previewMode).toBe('web_design_preview');
    expect(overviewBody.data.unrealEngineTarget).toBe('5.9');
    expect(overviewBody.data.unrealBuildVerified).toBe(false);
    expect(overviewBody.data.liveStreamStatus).toBe('not_connected');
    expect(overviewBody.data.zones).toHaveLength(7);

    // Admin creates room
    const createRoom = await fetch(`${baseUrl}/api/v1/world/instances`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        instanceId: 'villa_s01_room',
        roomCode: 'SEASON01',
        villaName: 'Season 1 Main Villa',
        maxPlayers: 12,
      }),
    });
    expect(createRoom.status).toBe(201);

    // Spectator blocked from joining as a participant avatar
    const specJoinDenied = await fetch(`${baseUrl}/api/v1/world/instances/villa_s01_room/join`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_spec1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientPlatform: 'web' }),
    });
    expect(specJoinDenied.status).toBe(403);

    // Spectator can read non-PII instance directory
    const dirRes = await fetch(`${baseUrl}/api/v1/world/instances/villa_s01_room/directory`, {
      headers: { Authorization: 'Bearer tok_spec1' },
    });
    expect(dirRes.status).toBe(200);
  });

  it('manages Season lifecycle, honest phone verification status, admission promotion, single-ballot voting, and account history', async () => {
    const seasonPayload = {
      seasonId: 'season_01',
      title: 'Season 01: Sunset Hillside',
      slug: 'season-01-sunset-hillside',
      status: SeasonStatus.APPLICATIONS_OPEN,
      isDevelopmentConfig: true,
      applicationOpenAt: '2026-12-01T00:00:00.000Z',
      applicationCloseAt: '2026-12-31T23:59:59.000Z',
      startsAt: '2027-01-05T18:00:00.000Z',
      endsAt: '2027-02-05T18:00:00.000Z',
      maxParticipants: 12,
      votingEnabled: false,
      votingStatus: VotingStatus.NOT_OPEN,
      eliminatedParticipantUids: [],
      prizeSummary: 'Architectural grand finale showcase and finalist spotlight.',
      rulesSummary: 'Respectful spatial conduct, 18+ verified residency, zero hate speech.',
    };

    // Non-admin blocked from creating/editing Season
    const deniedSeason = await fetch(`${baseUrl}/api/v1/seasons/season_01`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer tok_spec1', 'Content-Type': 'application/json' },
      body: JSON.stringify(seasonPayload),
    });
    expect(deniedSeason.status).toBe(403);

    // Admin creates Season
    const savedSeasonRes = await fetch(`${baseUrl}/api/v1/seasons/season_01`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer tok_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify(seasonPayload),
    });
    expect(savedSeasonRes.status).toBe(200);
    const savedSeason = (await savedSeasonRes.json()) as { data: SeasonRecord };
    expect(savedSeason.data.isDevelopmentConfig).toBe(true);

    // Underage application rejected (400)
    const underageApply = await fetch(`${baseUrl}/api/v1/seasons/season_01/apply`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_spec1', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Aria Tehran',
        age: 17,
        cityRegion: 'Tehran',
        phoneNumber: '+989120000000',
        relationshipIntention: 'social_competition',
        bio: 'Creative architect interested in spatial experiences.',
        broadcastConsentAccepted: true,
      }),
    });
    expect(underageApply.status).toBe(400);

    // Valid application succeeds and never fakes SMS phone verification
    const validApply = await fetch(`${baseUrl}/api/v1/seasons/season_01/apply`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_spec1', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Aria Tehran',
        age: 26,
        cityRegion: 'Tehran',
        phoneNumber: '+989120000000',
        relationshipIntention: 'social_competition',
        bio: 'Creative architect interested in live spatial reality storytelling.',
        broadcastConsentAccepted: true,
      }),
    });
    expect(validApply.status).toBe(200);
    const appBody = (await validApply.json()) as { data: SeasonApplication };
    expect(appBody.data.status).toBe(AdmissionStatus.SUBMITTED);
    expect(appBody.data.phoneVerificationStatus).toBe(PhoneVerificationStatus.NOT_CONNECTED);

    // Non-admin cannot list all applicants' PII
    const listDenied = await fetch(`${baseUrl}/api/v1/seasons/season_01/applications`, {
      headers: { Authorization: 'Bearer tok_spec2' },
    });
    expect(listDenied.status).toBe(403);

    // Admin admits uid_spec1 and promotes role to contestant
    const decisionRes = await fetch(
      `${baseUrl}/api/v1/seasons/season_01/applications/uid_spec1/decision`,
      {
        method: 'PATCH',
        headers: { Authorization: 'Bearer tok_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: AdmissionStatus.ACCEPTED,
          reviewNotes: 'Approved for Season 01 participant slot.',
          promoteToContestantRole: true,
        }),
      },
    );
    expect(decisionRes.status).toBe(200);

    // Voting blocked before admin opens voting
    const closedVoteRes = await fetch(`${baseUrl}/api/v1/seasons/season_01/vote`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_spec2', 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidateUid: 'uid_spec1' }),
    });
    expect(closedVoteRes.status).toBe(409);

    // Admin enables voting
    await fetch(`${baseUrl}/api/v1/seasons/season_01`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer tok_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...seasonPayload,
        status: SeasonStatus.VOTING,
        votingEnabled: true,
        votingStatus: VotingStatus.OPEN,
      }),
    });

    // Single ballot cast succeeds
    const castRes = await fetch(`${baseUrl}/api/v1/seasons/season_01/vote`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_spec2', 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidateUid: 'uid_spec1' }),
    });
    expect(castRes.status).toBe(201);

    // Duplicate vote rejected (409)
    const dupVoteRes = await fetch(`${baseUrl}/api/v1/seasons/season_01/vote`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_spec2', 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidateUid: 'uid_spec1' }),
    });
    expect(dupVoteRes.status).toBe(409);

    // Admin reads vote summary
    const summaryRes = await fetch(`${baseUrl}/api/v1/seasons/season_01/votes/summary`, {
      headers: { Authorization: 'Bearer tok_admin' },
    });
    expect(summaryRes.status).toBe(200);
    const summaryBody = (await summaryRes.json()) as { data: SeasonVoteSummary };
    expect(summaryBody.data.totalVotes).toBe(1);

    // Admitted contestant (formerly spec1, now promoted to contestant) joins Villa room cleanly!
    const promotedJoin = await fetch(`${baseUrl}/api/v1/world/instances/villa_s01_room/join`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_spec1', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientPlatform: 'web',
        avatarPresetId: 'avatar_architect_01',
        outfitId: 'outfit_resort_linen',
      }),
    });
    expect(promotedJoin.status).toBe(200);

    // Account preferences & real history
    const prefRes = await fetch(`${baseUrl}/api/v1/seasons/account/preferences`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer tok_spec1', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profileVisibility: ProfileVisibility.CONTESTANTS_ONLY,
        broadcastRecordingConsent: true,
        privacyPolicyAccepted: true,
        notifySeasonUpdates: true,
        notifyVotingAlerts: false,
        notifyVillaInvites: true,
        preferredAvatarPreset: 'avatar_architect_01',
        preferredOutfitId: 'outfit_resort_linen',
      }),
    });
    expect(prefRes.status).toBe(200);

    const accountRes = await fetch(`${baseUrl}/api/v1/seasons/account/me`, {
      headers: { Authorization: 'Bearer tok_spec1' },
    });
    expect(accountRes.status).toBe(200);
    const accountBody = (await accountRes.json()) as { data: AccountOverviewPayload };
    expect(accountBody.data.preferences.profileVisibility).toBe(
      ProfileVisibility.CONTESTANTS_ONLY,
    );
    expect(accountBody.data.history.some((h) => h.type === 'season_application')).toBe(true);
    expect(accountBody.data.history.some((h) => h.type === 'villa_presence')).toBe(true);
  });
});
