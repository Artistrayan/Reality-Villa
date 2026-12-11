import express from 'express';
import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCorePlatform } from '../../../core/src/index.ts';

describe('Core Platform v1 HTTP API Integration', () => {
  let server: http.Server;
  let baseUrl = '';

  beforeAll(async () => {
    const app = express();
    const core = createCorePlatform();
    app.use('/api/v1/core', core.router);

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
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('returns liveness, public brand config, and OpenAPI contract with version & correlation headers', async () => {
    const liveRes = await fetch(`${baseUrl}/api/v1/core/health/live`);
    expect(liveRes.status).toBe(200);
    expect(liveRes.headers.get('x-api-version')).toBe('1.0.0');
    expect(liveRes.headers.get('x-correlation-id')).toMatch(/^corr_/);

    const liveJson = (await liveRes.json()) as { ok: boolean; data: { status: string } };
    expect(liveJson.ok).toBe(true);
    expect(liveJson.data.status).toBe('alive');

    const cfgRes = await fetch(`${baseUrl}/api/v1/core/config/public`);
    expect(cfgRes.status).toBe(200);
    const cfgJson = (await cfgRes.json()) as { ok: boolean; data: { brandName: string } };
    expect(cfgJson.ok).toBe(true);
    expect(cfgJson.data.brandName.length).toBeGreaterThan(1);

    const specRes = await fetch(`${baseUrl}/api/v1/core/openapi.json`);
    expect(specRes.status).toBe(200);
    const specJson = (await specRes.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(specJson.openapi).toBe('3.1.0');
    expect(specJson.paths['/health']).toBeDefined();
  });

  it('rejects unauthenticated requests to all protected endpoints with 401 envelope', async () => {
    const protectedEndpoints = [
      { method: 'GET', path: '/api/v1/core/identity/me' },
      { method: 'GET', path: '/api/v1/core/config' },
      { method: 'PUT', path: '/api/v1/core/config' },
      { method: 'GET', path: '/api/v1/core/identity/users' },
      { method: 'GET', path: '/api/v1/core/services' },
      { method: 'POST', path: '/api/v1/core/services' },
      { method: 'GET', path: '/api/v1/core/audit' },
    ];

    for (const ep of protectedEndpoints) {
      const res = await fetch(`${baseUrl}${ep.path}`, { method: ep.method });
      expect(res.status).toBe(401);
      const body = (await res.json()) as { ok: boolean; error: { code: string } };
      expect(body.ok).toBe(false);
      expect(body.error.code).toBe('CORE_UNAUTHORIZED');
    }
  });
});
