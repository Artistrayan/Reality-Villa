import { afterEach, describe, expect, it } from 'vitest';
import { PlatformConfigService } from '../../../core/src/config/platform-config.ts';
import { assertSafeServiceUrl } from '../../../core/src/registry/service-registry.ts';
import { FirestoreRestClient } from '../../../core/src/storage/firestore-rest.ts';

describe('SSRF URL validation & Replaceable Brand Config', () => {
  const originalBrand = process.env['PLATFORM_BRAND_NAME'];
  const originalSlug = process.env['PLATFORM_BRAND_SLUG'];

  afterEach(() => {
    if (originalBrand === undefined) delete process.env['PLATFORM_BRAND_NAME'];
    else process.env['PLATFORM_BRAND_NAME'] = originalBrand;

    if (originalSlug === undefined) delete process.env['PLATFORM_BRAND_SLUG'];
    else process.env['PLATFORM_BRAND_SLUG'] = originalSlug;
  });

  it('blocks loopback, private CIDR, cloud metadata, and credentialed URLs', () => {
    const dangerous = [
      'http://127.0.0.1:8080',
      'http://localhost:3000',
      'http://169.254.169.254',
      'http://metadata.google.internal',
      'http://10.0.0.12',
      'http://192.168.1.1',
      'http://172.16.0.5',
      'https://user:pass@example.com',
      'file:///etc/passwd',
    ];

    for (const url of dangerous) {
      expect(() => assertSafeServiceUrl(url, '/health')).toThrow();
    }
  });

  it('allows valid public HTTPS endpoints', () => {
    const resolved = assertSafeServiceUrl('https://service.example.com', '/v1/health');
    expect(resolved.toString()).toBe('https://service.example.com/v1/health');
  });

  it('reads replaceable project brand from environment variables without code changes', () => {
    process.env['PLATFORM_BRAND_NAME'] = 'Atlas Social';
    process.env['PLATFORM_BRAND_SLUG'] = 'atlas-social';

    const cfg = new PlatformConfigService(new FirestoreRestClient());
    const pub = cfg.getPublicBrandConfig();

    expect(pub.brandName).toBe('Atlas Social');
    expect(pub.brandSlug).toBe('atlas-social');
    expect(pub.apiVersion).toBe('1.0.0');
  });
});
