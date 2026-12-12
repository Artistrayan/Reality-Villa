import express from 'express';
import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type {
  BatchWriteOperation,
  ICoreStorageProvider,
  VersionedDocument,
} from '../../../contracts/v1/core-api.ts';
import { createCorePlatform } from '../../../core/src/index.ts';
import { PlatformError } from '../../../core/src/errors/platform-error.ts';
import {
  AccountStatus,
  StandardErrorCode,
  UserRole,
  type AuditEvent,
  type UserPublicProfile,
} from '../../../shared/types/core.ts';

class TestMemoryCoreStorage implements ICoreStorageProvider {
  readonly engine = 'firestore' as const;
  private readonly collections = new Map<string, Map<string, Record<string, unknown>>>();
  private readonly versions = new Map<string, string>();
  private versionSeq = 0;
  public simulateOutage = false;

  private getCol(name: string): Map<string, Record<string, unknown>> {
    let col = this.collections.get(name);
    if (!col) {
      col = new Map();
      this.collections.set(name, col);
    }
    return col;
  }

  private bumpVersion(collectionPath: string, docId: string): string {
    this.versionSeq += 1;
    const token = `v_${this.versionSeq}`;
    this.versions.set(`${collectionPath}/${docId}`, token);
    return token;
  }

  async getDocument<T>(collectionPath: string, docId: string): Promise<T | null> {
    const versioned = await this.getDocumentWithVersion<T>(collectionPath, docId);
    return versioned ? versioned.data : null;
  }

  async getDocumentWithVersion<T>(
    collectionPath: string,
    docId: string,
  ): Promise<VersionedDocument<T> | null> {
    if (this.simulateOutage) throw new Error('Simulated DB outage');
    const doc = this.getCol(collectionPath).get(docId);
    if (!doc) return null;
    return {
      data: { ...doc } as T,
      versionToken: this.versions.get(`${collectionPath}/${docId}`),
    };
  }

  async listDocuments<T>(collectionPath: string): Promise<T[]> {
    if (this.simulateOutage) throw new Error('Simulated DB outage');
    return [...this.getCol(collectionPath).values()].map((d) => ({ ...d }) as T);
  }

  async queryByField<T>(
    collectionPath: string,
    fieldPath: string,
    value: string | number | boolean,
  ): Promise<T[]> {
    if (this.simulateOutage) throw new Error('Simulated DB outage');
    return [...this.getCol(collectionPath).values()]
      .filter((d) => d[fieldPath] === value)
      .map((d) => ({ ...d }) as T);
  }

  async createDocumentWithServerTimestamps<T>(
    collectionPath: string,
    docId: string,
    data: Record<string, unknown>,
    serverTimestampFields: string[],
  ): Promise<T> {
    if (this.simulateOutage) throw new Error('Simulated DB outage');
    const now = new Date().toISOString();
    const record: Record<string, unknown> = { ...data };
    for (const f of serverTimestampFields) record[f] = now;
    this.getCol(collectionPath).set(docId, record);
    this.bumpVersion(collectionPath, docId);
    return { ...record } as T;
  }

  async updateDocumentWithServerTimestamp<T>(
    collectionPath: string,
    docId: string,
    updates: Record<string, unknown>,
    serverTimestampFields: string[],
  ): Promise<T> {
    if (this.simulateOutage) throw new Error('Simulated DB outage');
    const existing = this.getCol(collectionPath).get(docId) ?? {};
    const now = new Date().toISOString();
    const updated: Record<string, unknown> = { ...existing, ...updates };
    for (const f of serverTimestampFields) updated[f] = now;
    this.getCol(collectionPath).set(docId, updated);
    this.bumpVersion(collectionPath, docId);
    return { ...updated } as T;
  }

  async deleteDocument(collectionPath: string, docId: string): Promise<void> {
    if (this.simulateOutage) throw new Error('Simulated DB outage');
    this.getCol(collectionPath).delete(docId);
    this.versions.delete(`${collectionPath}/${docId}`);
  }

  async commitBatch(operations: BatchWriteOperation[]): Promise<void> {
    if (this.simulateOutage) throw new Error('Simulated DB outage');
    for (const op of operations) {
      if (op.type === 'update' && op.expectedVersionToken) {
        const currentToken = this.versions.get(`${op.collectionPath}/${op.docId}`);
        if (currentToken !== op.expectedVersionToken) {
          throw new PlatformError(
            StandardErrorCode.CONFLICT,
            409,
            'Concurrent state modification detected; operation aborted.',
          );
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

  async pingReachability(): Promise<{ reachable: boolean; latencyMs: number; message: string }> {
    if (this.simulateOutage) {
      return { reachable: false, latencyMs: 12, message: 'Database connection unreachable' };
    }
    return { reachable: true, latencyMs: 1, message: 'Storage reachable' };
  }
}

describe('Core Platform v1 HTTP API, Concurrency, Audit & Fault Recovery Integration', () => {
  let server: http.Server;
  let baseUrl = '';
  const storage = new TestMemoryCoreStorage();
  const core = createCorePlatform({
    storage,
    rateLimitMax: 80,
    rateLimitWindowMs: 60000,
  });

  beforeAll(async () => {
    const app = express();
    app.disable('x-powered-by');
    app.use('/api/v1/core', core.router);

    const seedUser = async (uid: string, email: string, role: UserRole, status: AccountStatus) => {
      await storage.createDocumentWithServerTimestamps(
        'users_public',
        uid,
        { uid, displayName: uid, role, status },
        ['createdAt', 'updatedAt'],
      );
      await storage.createDocumentWithServerTimestamps(
        'users_private',
        uid,
        { uid, email, emailVerified: true },
        ['createdAt', 'updatedAt'],
      );
    };

    await seedUser('uid_super', 'super@example.com', UserRole.SUPER_ADMIN, AccountStatus.ACTIVE);
    await seedUser('uid_admin', 'admin@example.com', UserRole.ADMIN, AccountStatus.ACTIVE);
    await seedUser('uid_mod', 'mod@example.com', UserRole.MODERATOR, AccountStatus.ACTIVE);
    await seedUser('uid_op', 'op@example.com', UserRole.OPERATOR, AccountStatus.ACTIVE);
    await seedUser('uid_cont', 'cont@example.com', UserRole.CONTESTANT, AccountStatus.ACTIVE);
    await seedUser('uid_spec', 'spec@example.com', UserRole.SPECTATOR, AccountStatus.ACTIVE);
    await seedUser('uid_race', 'race@example.com', UserRole.SPECTATOR, AccountStatus.ACTIVE);
    await seedUser('uid_suspended', 'banned@example.com', UserRole.CONTESTANT, AccountStatus.SUSPENDED);

    vi.spyOn(core.identity, 'verifyBearerToken').mockImplementation(async (header) => {
      const token = (header || '').replace(/^Bearer\s+/, '');
      const map: Record<string, { uid: string; email: string }> = {
        token_super: { uid: 'uid_super', email: 'super@example.com' },
        token_admin: { uid: 'uid_admin', email: 'admin@example.com' },
        token_mod: { uid: 'uid_mod', email: 'mod@example.com' },
        token_op: { uid: 'uid_op', email: 'op@example.com' },
        token_cont: { uid: 'uid_cont', email: 'cont@example.com' },
        token_spec: { uid: 'uid_spec', email: 'spec@example.com' },
        token_suspended: { uid: 'uid_suspended', email: 'banned@example.com' },
      };
      const hit = map[token];
      if (hit) {
        return {
          idToken: token,
          decoded: { uid: hit.uid, email: hit.email, email_verified: true } as never,
        };
      }
      throw new PlatformError(StandardErrorCode.UNAUTHORIZED, 401, 'Invalid token');
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr !== 'string') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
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

  it('returns security headers, limiter mode, sanitized correlation IDs, and OpenAPI contract', async () => {
    const liveRes = await fetch(`${baseUrl}/api/v1/core/health/live`, {
      headers: { 'X-Correlation-Id': 'bad$injection/attempt; space' },
    });
    expect(liveRes.status).toBe(200);
    expect(liveRes.headers.get('x-powered-by')).toBeNull();
    expect(liveRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(liveRes.headers.get('cache-control')).toBe('no-store');
    expect(liveRes.headers.get('x-api-version')).toBe('1.0.0');
    expect(liveRes.headers.get('x-correlation-id')).toMatch(/^corr_/);

    const liveJson = (await liveRes.json()) as { data: { rateLimiterMode: string; eventBusMode: string } };
    expect(liveJson.data.rateLimiterMode).toBe('in-memory-single-instance');
    expect(liveJson.data.eventBusMode).toBe('in-memory-non-durable');

    const specRes = await fetch(`${baseUrl}/api/v1/core/openapi.json`);
    const spec = (await specRes.json()) as {
      openapi: string;
      components: { securitySchemes: { bearerAuth: unknown } };
      paths: Record<string, unknown>;
    };
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.components.securitySchemes.bearerAuth).toBeDefined();
    expect(spec.paths['/services/{serviceId}/probe']).toBeDefined();
  });

  it('isolates Web CORS origins from Native Android requests, rejects bad JSON (400), and rejects oversized payloads (413)', async () => {
    const prevCors = process.env['CORS_ALLOWED_ORIGINS'];
    process.env['CORS_ALLOWED_ORIGINS'] = 'https://studio-owner.github.io';

    try {
      // 1. Disallowed browser Origin -> 403
      const corsRes = await fetch(`${baseUrl}/api/v1/core/config/public`, {
        headers: { Origin: 'https://malicious.example.net' },
      });
      expect(corsRes.status).toBe(403);

      // 2. Empty or "null" browser Origin -> 403
      const nullOriginRes = await fetch(`${baseUrl}/api/v1/core/config/public`, {
        headers: { Origin: 'null' },
      });
      expect(nullOriginRes.status).toBe(403);

      // 3. Allowed GitHub Pages Origin OPTIONS preflight + GET -> 204 / 200 with CORS headers
      const preflightRes = await fetch(`${baseUrl}/api/v1/core/config/public`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://studio-owner.github.io',
          'Access-Control-Request-Method': 'GET',
          'Access-Control-Request-Headers': 'Authorization, X-Client-Platform',
        },
      });
      expect(preflightRes.status).toBe(204);
      expect(preflightRes.headers.get('access-control-allow-origin')).toBe(
        'https://studio-owner.github.io',
      );
      expect(preflightRes.headers.get('access-control-allow-headers')).toContain(
        'X-Client-Platform',
      );

      // 4. Native Android request (no Origin header) passes without browser CORS headers,
      //    while protected endpoints still strictly enforce Bearer auth (401).
      const androidPublicRes = await fetch(`${baseUrl}/api/v1/core/config/public`, {
        headers: { 'X-Client-Platform': 'android' },
      });
      expect(androidPublicRes.status).toBe(200);
      expect(androidPublicRes.headers.get('vary')).toBe('Origin');
      expect(androidPublicRes.headers.get('access-control-allow-origin')).toBeNull();

      const androidProtectedNoAuth = await fetch(`${baseUrl}/api/v1/core/identity/me`, {
        headers: { 'X-Client-Platform': 'android' },
      });
      expect(androidProtectedNoAuth.status).toBe(401);

      const androidProtectedWithAuth = await fetch(`${baseUrl}/api/v1/core/identity/me`, {
        headers: {
          Authorization: 'Bearer token_cont',
          'X-Client-Platform': 'android',
        },
      });
      expect(androidProtectedWithAuth.status).toBe(200);
    } finally {
      if (prevCors === undefined) delete process.env['CORS_ALLOWED_ORIGINS'];
      else process.env['CORS_ALLOWED_ORIGINS'] = prevCors;
    }

    const badJsonRes = await fetch(`${baseUrl}/api/v1/core/config`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer token_super', 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    expect(badJsonRes.status).toBe(400);

    const largeRes = await fetch(`${baseUrl}/api/v1/core/config`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer token_super', 'Content-Type': 'application/json' },
      body: JSON.stringify({ pad: 'a'.repeat(70000) }),
    });
    expect(largeRes.status).toBe(413);
  });

  it('enforces RBAC across all 6 roles and records denied attempts in immutable audit_events', async () => {
    // Suspended user blocked on /identity/me
    const suspRes = await fetch(`${baseUrl}/api/v1/core/identity/me`, {
      headers: { Authorization: 'Bearer token_suspended' },
    });
    expect(suspRes.status).toBe(403);

    // Moderator can read user directory, cannot assign roles or write config
    const modUsers = await fetch(`${baseUrl}/api/v1/core/identity/users`, {
      headers: { Authorization: 'Bearer token_mod' },
    });
    expect(modUsers.status).toBe(200);

    const modRoleAssign = await fetch(`${baseUrl}/api/v1/core/identity/users/uid_spec/role`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer token_mod', 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: UserRole.CONTESTANT, status: AccountStatus.ACTIVE }),
    });
    expect(modRoleAssign.status).toBe(403);

    // Operator can read services, cannot write config
    const opServices = await fetch(`${baseUrl}/api/v1/core/services`, {
      headers: { Authorization: 'Bearer token_op' },
    });
    expect(opServices.status).toBe(200);

    // Contestant cannot read user directory
    const contUsers = await fetch(`${baseUrl}/api/v1/core/identity/users`, {
      headers: { Authorization: 'Bearer token_cont' },
    });
    expect(contUsers.status).toBe(403);

    // Spectator denied global config write
    const specCfgRes = await fetch(`${baseUrl}/api/v1/core/config`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer token_spec', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        brandName: 'Hijacked',
        brandSlug: 'hijacked',
        maintenanceMode: false,
        defaultLocale: 'en',
        allowedModuleIds: ['core'],
      }),
    });
    expect(specCfgRes.status).toBe(403);

    // Admin cannot escalate spectator to super_admin
    const escRes = await fetch(`${baseUrl}/api/v1/core/identity/users/uid_spec/role`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer token_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: UserRole.SUPER_ADMIN, status: AccountStatus.ACTIVE }),
    });
    expect(escRes.status).toBe(403);

    // Verify no HTTP mutation or deletion routes exist on audit logs
    const deleteAudit = await fetch(`${baseUrl}/api/v1/core/audit`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer token_super' },
    });
    expect(deleteAudit.status).toBe(404);

    // Super admin sees both denied and authorized audit events with full required fields
    const adminAuditRes = await fetch(`${baseUrl}/api/v1/core/audit`, {
      headers: { Authorization: 'Bearer token_super' },
    });
    const adminAuditJson = (await adminAuditRes.json()) as {
      data: { events: AuditEvent[] };
    };
    const deniedEvents = adminAuditJson.data.events.filter((e) => e.outcome === 'denied');
    expect(deniedEvents.length).toBeGreaterThanOrEqual(3);
    for (const evt of deniedEvents) {
      expect(evt.actorUid).toBeTruthy();
      expect(evt.actorRole).toBeTruthy();
      expect(evt.action).toBeTruthy();
      expect(evt.createdAt).toBeTruthy();
      expect(evt.correlationId).toBeTruthy();
    }
  });

  it('prevents concurrent RBAC race conditions via per-target lock and optimistic version tokens', async () => {
    // Fire two simultaneous requests on uid_race:
    // 1) super_admin promotes uid_race -> super_admin
    // 2) admin tries to update uid_race -> operator
    const [resSuper, resAdmin] = await Promise.all([
      fetch(`${baseUrl}/api/v1/core/identity/users/uid_race/role`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer token_super', 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: UserRole.SUPER_ADMIN, status: AccountStatus.ACTIVE }),
      }),
      fetch(`${baseUrl}/api/v1/core/identity/users/uid_race/role`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer token_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: UserRole.OPERATOR, status: AccountStatus.ACTIVE }),
      }),
    ]);

    expect(resSuper.status).toBe(200);
    // Serialized lock guarantees admin evaluates against updated super_admin state and gets 403
    expect(resAdmin.status).toBe(403);

    const persisted = await storage.getDocument<UserPublicProfile>('users_public', 'uid_race');
    expect(persisted?.role).toBe(UserRole.SUPER_ADMIN);

    // Direct optimistic precondition test (external version bump between read and commit -> 409)
    await expect(
      storage.commitBatch([
        {
          type: 'update',
          collectionPath: 'users_public',
          docId: 'uid_race',
          data: { role: UserRole.SPECTATOR },
          expectedVersionToken: 'stale_version_token',
        },
      ]),
    ).rejects.toThrow(/Concurrent state modification/i);
  });

  it('reports 503 on database outage and recovers cleanly to 200 after reconnection', async () => {
    storage.simulateOutage = true;
    const degradedRes = await fetch(`${baseUrl}/api/v1/core/health/ready`);
    expect(degradedRes.status).toBe(503);
    const degradedBody = (await degradedRes.json()) as { data: { status: string } };
    expect(degradedBody.data.status).toBe('degraded');

    storage.simulateOutage = false;
    const recoveredRes = await fetch(`${baseUrl}/api/v1/core/health/ready`);
    expect(recoveredRes.status).toBe(200);
    const recoveredBody = (await recoveredRes.json()) as { data: { status: string } };
    expect(recoveredBody.data.status).toBe('healthy');
  });

  it('enforces rate limiting (429) when request threshold is exceeded', async () => {
    let hit429 = false;
    for (let i = 0; i < 85; i += 1) {
      const res = await fetch(`${baseUrl}/api/v1/core/health/live`);
      if (res.status === 429) {
        hit429 = true;
        expect(res.headers.get('retry-after')).toBeTruthy();
        break;
      }
    }
    expect(hit429).toBe(true);
  });
});
