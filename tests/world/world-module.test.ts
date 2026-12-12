import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type {
  BatchWriteOperation,
  ICoreStorageProvider,
  VersionedDocument,
} from '../../contracts/v1/core-api.ts';
import { createCorePlatform } from '../../core/src/index.ts';
import { PlatformError } from '../../core/src/errors/platform-error.ts';
import { createWorldModuleRouter } from '../../modules/villa-world/backend/world-router.ts';
import {
  AccountStatus,
  StandardErrorCode,
  UserRole,
  type AuditEvent,
} from '../../shared/types/core.ts';
import {
  ParticipantPresenceStatus,
  VillaQualityTier,
  VillaRoomStatus,
  VillaZoneId,
  type VillaInstance,
  type VillaParticipant,
  type VillaZoneSpec,
} from '../../shared/types/world.ts';

class WorldTestMemoryStorage implements ICoreStorageProvider {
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

describe('Stage 2 Villa World API, Multiplayer Session & UE5 Project Verification', () => {
  const storage = new WorldTestMemoryStorage();
  const core = createCorePlatform({ storage, rateLimitMax: 200, rateLimitWindowMs: 60000 });
  const worldModule = createWorldModuleRouter(core);
  let server: http.Server;
  let baseUrl = '';

  beforeAll(async () => {
    const app = express();
    app.use('/api/v1/core', core.router);
    app.use('/api/v1/world', worldModule.router);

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

    await seed('uid_operator', 'op@example.com', UserRole.OPERATOR);
    await seed('uid_c1', 'c1@example.com', UserRole.CONTESTANT);
    await seed('uid_c2', 'c2@example.com', UserRole.CONTESTANT);
    await seed('uid_c3', 'c3@example.com', UserRole.CONTESTANT);

    vi.spyOn(core.identity, 'verifyBearerToken').mockImplementation(async (header) => {
      const token = (header || '').replace(/^Bearer\s+/, '');
      const actors: Record<string, { uid: string; email: string }> = {
        tok_op: { uid: 'uid_operator', email: 'op@example.com' },
        tok_c1: { uid: 'uid_c1', email: 'c1@example.com' },
        tok_c2: { uid: 'uid_c2', email: 'c2@example.com' },
        tok_c3: { uid: 'uid_c3', email: 'c3@example.com' },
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

  it('exposes /api/v1/world/health, OpenAPI 3.1.0 contract, and exact 7 Villa spatial zones', async () => {
    const healthRes = await fetch(`${baseUrl}/api/v1/world/health`);
    expect(healthRes.status).toBe(200);
    const healthBody = (await healthRes.json()) as { data: { zoneCount: number } };
    expect(healthBody.data.zoneCount).toBe(7);

    const specRes = await fetch(`${baseUrl}/api/v1/world/openapi.json`);
    const spec = (await specRes.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.paths['/instances/{instanceId}/join']).toBeDefined();

    // Unauthenticated access to zones is rejected
    const unauthedZones = await fetch(`${baseUrl}/api/v1/world/zones`);
    expect(unauthedZones.status).toBe(401);

    const zonesRes = await fetch(`${baseUrl}/api/v1/world/zones`, {
      headers: { Authorization: 'Bearer tok_c1', 'X-Client-Platform': 'ue5-android' },
    });
    expect(zonesRes.status).toBe(200);
    const zonesBody = (await zonesRes.json()) as { data: { zones: VillaZoneSpec[] } };
    expect(zonesBody.data.zones).toHaveLength(7);
    expect(zonesBody.data.zones.map((z) => z.displayName)).toEqual([
      'Pool & Firepit',
      'Garden',
      'Living Lounge',
      'Open Kitchen',
      'Dining',
      'Terrace',
      'Entertainment Lounge',
    ]);
  });

  it('enforces RBAC on room creation, tracks player join/heartbeat/leave, capacity, and events', async () => {
    // Contestant cannot create a Dedicated Server instance (403)
    const deniedCreate = await fetch(`${baseUrl}/api/v1/world/instances`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_c1', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        instanceId: 'villa_main_01',
        roomCode: 'VILLA001',
        villaName: 'Main Sunset Villa',
        maxPlayers: 2,
      }),
    });
    expect(deniedCreate.status).toBe(403);

    // Operator creates Dedicated Server room with maxPlayers = 2
    const createRes = await fetch(`${baseUrl}/api/v1/world/instances`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_op', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        instanceId: 'villa_main_01',
        roomCode: 'VILLA001',
        villaName: 'Main Sunset Villa',
        maxPlayers: 2,
        dedicatedServerEndpoint: 'ds.realityvilla.example:7777',
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { data: VillaInstance };
    expect(created.data.status).toBe(VillaRoomStatus.ACTIVE);

    // Two contestants join cleanly
    const j1 = await fetch(`${baseUrl}/api/v1/world/instances/villa_main_01/join`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_c1', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        initialZoneId: VillaZoneId.LIVING_LOUNGE,
        clientPlatform: 'ue5-android',
        qualityTier: VillaQualityTier.LOW,
      }),
    });
    expect(j1.status).toBe(200);
    const j1Json = (await j1.json()) as {
      data: { instance: VillaInstance; participant: VillaParticipant };
    };
    expect(j1Json.data.instance.activeParticipantCount).toBe(1);
    expect(j1Json.data.participant.presenceStatus).toBe(ParticipantPresenceStatus.ONLINE);

    const j2 = await fetch(`${baseUrl}/api/v1/world/instances/villa_main_01/join`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_c2', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        initialZoneId: VillaZoneId.POOL_DECK,
        clientPlatform: 'ue5-linux',
        qualityTier: VillaQualityTier.HIGH,
      }),
    });
    expect(j2.status).toBe(200);

    // 3rd contestant blocked by capacity limit (409)
    const j3 = await fetch(`${baseUrl}/api/v1/world/instances/villa_main_01/join`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_c3', 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientPlatform: 'ue5-android' }),
    });
    expect(j3.status).toBe(409);

    // Heartbeat transitioning c1 to Entertainment Lounge publishes villa.world.zone_loaded
    const hbRes = await fetch(`${baseUrl}/api/v1/world/instances/villa_main_01/heartbeat`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_c1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ activeZoneId: VillaZoneId.ENTERTAINMENT_LOUNGE }),
    });
    expect(hbRes.status).toBe(200);
    const hbBody = (await hbRes.json()) as { data: { zoneChanged: boolean } };
    expect(hbBody.data.zoneChanged).toBe(true);

    // Contestant c1 cannot force-disconnect c2 (403)
    const kickDenied = await fetch(`${baseUrl}/api/v1/world/instances/villa_main_01/leave`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_c1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUid: 'uid_c2' }),
    });
    expect(kickDenied.status).toBe(403);

    // Contestant c1 leaves cleanly -> offline & slot freed
    const leaveRes = await fetch(`${baseUrl}/api/v1/world/instances/villa_main_01/leave`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_c1', 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(leaveRes.status).toBe(200);
    const leaveBody = (await leaveRes.json()) as {
      data: { instance: VillaInstance; participant: VillaParticipant };
    };
    expect(leaveBody.data.instance.activeParticipantCount).toBe(1);
    expect(leaveBody.data.participant.presenceStatus).toBe(ParticipantPresenceStatus.OFFLINE);

    // Operator transitions instance to draining -> new join rejected (409)
    const stateRes = await fetch(`${baseUrl}/api/v1/world/instances/villa_main_01/state`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer tok_op', 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: VillaRoomStatus.DRAINING }),
    });
    expect(stateRes.status).toBe(200);

    const j3Draining = await fetch(`${baseUrl}/api/v1/world/instances/villa_main_01/join`, {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_c3', 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientPlatform: 'ue5-android' }),
    });
    expect(j3Draining.status).toBe(409);

    const auditDocs = await storage.listDocuments<AuditEvent>('audit_events');
    expect(auditDocs.some((a) => a.action === 'villa_participant_joined')).toBe(true);
    expect(auditDocs.some((a) => a.action === 'villa_participant_disconnected')).toBe(true);
  });

  it('validates UE5.9 project structure, Dedicated Server targets, Content layout, Android scalability, and zero embedded secrets', () => {
    const ueRoot = path.resolve(process.cwd(), 'modules/villa-world');
    const requiredFiles = [
      'RealityVilla.uproject',
      '.gitignore',
      '.gitattributes',
      'Config/DefaultEngine.ini',
      'Config/DefaultGame.ini',
      'Config/DefaultScalability.ini',
      'Config/Android/AndroidEngine.ini',
      'Content/README.md',
      'Content/Maps/ASSET_ACQUISITION_LIST.md',
      'Source/RealityVilla.Target.cs',
      'Source/RealityVillaServer.Target.cs',
      'Source/RealityVilla/RealityVilla.Build.cs',
      'Source/RealityVilla/RealityVilla.h',
      'Source/RealityVilla/RealityVilla.cpp',
      'Source/RealityVillaServer/RealityVillaServer.Build.cs',
      'Source/RealityVillaServer/Public/RealityVillaServerModule.h',
      'Source/RealityVillaServer/Private/RealityVillaServerModule.cpp',
      'Source/RealityVilla/Public/World/VillaWorldTypes.h',
      'Source/RealityVilla/Public/World/VillaZoneStreamingSubsystem.h',
      'Source/RealityVilla/Private/World/VillaZoneStreamingSubsystem.cpp',
      'Source/RealityVilla/Public/World/VillaZoneVolume.h',
      'Source/RealityVilla/Private/World/VillaZoneVolume.cpp',
      'Source/RealityVilla/Public/Network/VillaBackendSubsystem.h',
      'Source/RealityVilla/Private/Network/VillaBackendSubsystem.cpp',
      'Source/RealityVilla/Public/Gameplay/VillaGameMode.h',
      'Source/RealityVilla/Private/Gameplay/VillaGameMode.cpp',
      'Source/RealityVilla/Public/Gameplay/VillaGameState.h',
      'Source/RealityVilla/Private/Gameplay/VillaGameState.cpp',
      'Source/RealityVilla/Public/Gameplay/VillaPlayerState.h',
      'Source/RealityVilla/Private/Gameplay/VillaPlayerState.cpp',
      'Source/RealityVilla/Public/Gameplay/VillaCharacter.h',
      'Source/RealityVilla/Private/Gameplay/VillaCharacter.cpp',
      'Source/RealityVilla/Public/Performance/VillaGraphicsSettingsSubsystem.h',
      'Source/RealityVilla/Private/Performance/VillaGraphicsSettingsSubsystem.cpp',
      'Source/RealityVilla/Private/Tests/VillaFoundationAutomationTests.cpp',
    ];

    for (const rel of requiredFiles) {
      expect(fs.existsSync(path.join(ueRoot, rel)), `Missing ${rel}`).toBe(true);
    }

    const uproject = JSON.parse(
      fs.readFileSync(path.join(ueRoot, 'RealityVilla.uproject'), 'utf8'),
    ) as { EngineAssociation: string; Modules: { Name: string; Type: string }[] };
    expect(uproject.EngineAssociation).toBe('5.9');
    expect(uproject.Modules[0]?.Name).toBe('RealityVilla');
    expect(uproject.Modules.some((m) => m.Name === 'RealityVillaServer' && m.Type === 'ServerOnly')).toBe(
      true,
    );

    const serverTarget = fs.readFileSync(
      path.join(ueRoot, 'Source/RealityVillaServer.Target.cs'),
      'utf8',
    );
    expect(serverTarget).toContain('TargetType.Server');
    expect(serverTarget).toContain('EngineIncludeOrderVersion.Latest');
    expect(serverTarget).toContain('RealityVillaServer');

    const defaultEngine = fs.readFileSync(path.join(ueRoot, 'Config/DefaultEngine.ini'), 'utf8');
    expect(defaultEngine).toContain('BackendBaseUrl=https://');
    expect(defaultEngine).not.toMatch(/AIza|Bearer\s+[A-Za-z0-9-_]{20,}|BEGIN PRIVATE KEY/);

    const gitignore = fs.readFileSync(path.join(ueRoot, '.gitignore'), 'utf8');
    expect(gitignore).toContain('Binaries/');
    expect(gitignore).toContain('Intermediate/');
    expect(gitignore).toContain('DerivedDataCache/');
  });
});
