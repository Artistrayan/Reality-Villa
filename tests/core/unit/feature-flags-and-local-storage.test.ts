import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterAll, describe, expect, it } from 'vitest';
import { createCorePlatform } from '../../../core/src/index.ts';
import { LocalFileStorage } from '../../../core/src/storage/local-file-storage.ts';
import { getServerFeatureFlags } from '../../../shared/config/platform-features.ts';

describe('Platform Feature Flags, LocalFileStorage, and Paused Firebase/Auth Mode', () => {
  const tempDirs: string[] = [];

  afterAll(() => {
    for (const dir of tempDirs) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('defaults server Firebase & Auth flags to disabled and enforces firebaseEnabled prerequisite for authEnabled', () => {
    expect(getServerFeatureFlags({})).toEqual({
      firebaseEnabled: false,
      authEnabled: false,
    });

    expect(
      getServerFeatureFlags({
        CORE_FIREBASE_ENABLED: 'false',
        CORE_AUTH_ENABLED: 'true',
      }),
    ).toEqual({
      firebaseEnabled: false,
      authEnabled: false,
    });

    expect(
      getServerFeatureFlags({
        CORE_FIREBASE_ENABLED: 'true',
        CORE_AUTH_ENABLED: 'true',
      }),
    ).toEqual({
      firebaseEnabled: true,
      authEnabled: true,
    });
  });

  it('persists documents across restarts in LocalFileStorage and rejects stale version batch commits', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rv-local-store-'));
    tempDirs.push(dir);
    const storeFile = path.join(dir, 'core-store.json');

    const storageA = new LocalFileStorage(storeFile);
    expect(storageA.engine).toBe('local-file');

    const ping = await storageA.pingReachability();
    expect(ping.reachable).toBe(true);

    await storageA.createDocumentWithServerTimestamps(
      'test_items',
      'item_1',
      { title: 'Villa Note' },
      ['createdAt'],
    );
    const versioned = await storageA.getDocumentWithVersion<{ title: string }>('test_items', 'item_1');
    expect(versioned?.data.title).toBe('Villa Note');
    expect(versioned?.versionToken).toBeTruthy();

    // Reload from disk in a fresh instance
    const storageB = new LocalFileStorage(storeFile);
    const reloaded = await storageB.getDocument<{ title: string; createdAt: string }>(
      'test_items',
      'item_1',
    );
    expect(reloaded?.title).toBe('Villa Note');
    expect(reloaded?.createdAt).toBeTruthy();

    // Verify optimistic lock check rejects mismatched version token
    await expect(
      storageB.commitBatch([
        {
          type: 'update',
          collectionPath: 'test_items',
          docId: 'item_1',
          data: { title: 'Stale Write' },
          expectedVersionToken: 'wrong_token',
        },
      ]),
    ).rejects.toThrow(/Concurrent state modification/i);
  });

  it('serves public health & config with paused flags and returns 503 on auth-gated endpoints when authEnabled=false', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rv-core-paused-'));
    tempDirs.push(dir);
    const storage = new LocalFileStorage(path.join(dir, 'store.json'));

    const core = createCorePlatform({
      storage,
      firebaseEnabled: false,
      authEnabled: false,
    });

    const app = express();
    app.use('/api/v1/core', core.router);
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    try {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const base = `http://127.0.0.1:${port}/api/v1/core`;

      const liveRes = await fetch(`${base}/health/live`);
      expect(liveRes.status).toBe(200);
      const liveBody = (await liveRes.json()) as {
        ok: boolean;
        data: { storageEngine: string; firebaseEnabled: boolean; authEnabled: boolean };
      };
      expect(liveBody.ok).toBe(true);
      expect(liveBody.data.storageEngine).toBe('local-file');
      expect(liveBody.data.firebaseEnabled).toBe(false);
      expect(liveBody.data.authEnabled).toBe(false);

      const pubCfgRes = await fetch(`${base}/config/public`);
      expect(pubCfgRes.status).toBe(200);
      const pubCfgBody = (await pubCfgRes.json()) as {
        ok: boolean;
        data: { firebaseEnabled: boolean; authEnabled: boolean };
      };
      expect(pubCfgBody.data.firebaseEnabled).toBe(false);
      expect(pubCfgBody.data.authEnabled).toBe(false);

      const healthRes = await fetch(`${base}/health`);
      expect(healthRes.status).toBe(200);
      const healthBody = (await healthRes.json()) as {
        data: { checks: Array<{ id: string; status: string }> };
      };
      expect(healthBody.data.checks.some((c) => c.id === 'storage-local-file' && c.status === 'pass')).toBe(
        true,
      );

      const meRes = await fetch(`${base}/identity/me`);
      expect(meRes.status).toBe(503);
      const meBody = (await meRes.json()) as { ok: boolean; error: { code: string } };
      expect(meBody.ok).toBe(false);
      expect(meBody.error.code).toBe('CORE_UPSTREAM_UNAVAILABLE');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
