import { afterEach, describe, expect, it } from 'vitest';
import { getAllowedOrigins } from '../../../core/src/middleware/security.ts';
import { buildCoreApiUrl, resolveApiBaseUrl } from '../../../src/lib/core-api-client.ts';
import { normalizeBasePath } from '../../../vite.config.ts';

describe('Multi-Platform Web & Backend URL / Origin Configuration', () => {
  const prevCors = process.env['CORS_ALLOWED_ORIGINS'];
  const prevPages = process.env['GITHUB_PAGES_ORIGIN'];
  const prevAppUrl = process.env['APP_URL'];

  afterEach(() => {
    if (prevCors === undefined) delete process.env['CORS_ALLOWED_ORIGINS'];
    else process.env['CORS_ALLOWED_ORIGINS'] = prevCors;

    if (prevPages === undefined) delete process.env['GITHUB_PAGES_ORIGIN'];
    else process.env['GITHUB_PAGES_ORIGIN'] = prevPages;

    if (prevAppUrl === undefined) delete process.env['APP_URL'];
    else process.env['APP_URL'] = prevAppUrl;
  });

  it('normalizes Vite VITE_BASE_PATH for root and GitHub Pages project subpaths', () => {
    expect(normalizeBasePath(undefined)).toBe('/');
    expect(normalizeBasePath('')).toBe('/');
    expect(normalizeBasePath('/')).toBe('/');
    expect(normalizeBasePath('reality-villa')).toBe('/reality-villa/');
    expect(normalizeBasePath('/reality-villa')).toBe('/reality-villa/');
    expect(normalizeBasePath('/org/reality-villa/')).toBe('/org/reality-villa/');
  });

  it('resolves independent Backend API base URLs and rejects unsafe schemes', () => {
    expect(resolveApiBaseUrl('')).toBe('');
    expect(resolveApiBaseUrl('   ')).toBe('');
    expect(resolveApiBaseUrl('https://api.realityvilla.example/')).toBe(
      'https://api.realityvilla.example',
    );
    expect(resolveApiBaseUrl('https://api.realityvilla.example/prod/')).toBe(
      'https://api.realityvilla.example/prod',
    );
    expect(buildCoreApiUrl('/api/v1/core/health', 'https://api.realityvilla.example/')).toBe(
      'https://api.realityvilla.example/api/v1/core/health',
    );
    expect(buildCoreApiUrl('api/v1/core/config/public', '')).toBe('/api/v1/core/config/public');

    expect(() => resolveApiBaseUrl('javascript:alert(1)')).toThrow();
    expect(() => resolveApiBaseUrl('ftp://files.example.com')).toThrow();
  });

  it('parses web CORS origins from env while rejecting wildcards and invalid entries', () => {
    process.env['CORS_ALLOWED_ORIGINS'] =
      '*, https://acme.github.io/reality-villa, http://localhost:5173, not-a-url, ftp://bad.example';
    process.env['GITHUB_PAGES_ORIGIN'] = 'https://pages-owner.github.io/';
    process.env['APP_URL'] = 'https://backend.example.run.app';

    const origins = getAllowedOrigins();
    expect(origins.has('*')).toBe(false);
    expect(origins.has('https://acme.github.io')).toBe(true);
    expect(origins.has('http://localhost:5173')).toBe(true);
    expect(origins.has('https://pages-owner.github.io')).toBe(true);
    expect(origins.has('https://backend.example.run.app')).toBe(true);
    expect(origins.size).toBe(4);
  });
});
