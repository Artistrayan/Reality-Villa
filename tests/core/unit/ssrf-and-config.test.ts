import dns from 'node:dns/promises';
import http from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlatformConfigService } from '../../../core/src/config/platform-config.ts';
import {
  assertSafeServiceUrl,
  assertSafeServiceUrlAndResolve,
  isBlockedIpAddress,
  probeWithPinnedIp,
} from '../../../core/src/registry/service-registry.ts';
import { FirestoreCoreStorage } from '../../../core/src/storage/firestore-storage-provider.ts';

describe('SSRF URL/DNS Pinning Guards & Replaceable Brand Config', () => {
  const originalBrand = process.env['PLATFORM_BRAND_NAME'];
  const originalSlug = process.env['PLATFORM_BRAND_SLUG'];

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalBrand === undefined) delete process.env['PLATFORM_BRAND_NAME'];
    else process.env['PLATFORM_BRAND_NAME'] = originalBrand;

    if (originalSlug === undefined) delete process.env['PLATFORM_BRAND_SLUG'];
    else process.env['PLATFORM_BRAND_SLUG'] = originalSlug;
  });

  it('blocks loopback, private CIDR, CGNAT, benchmarking, IPv6 link-local, metadata, and credentialed URLs', () => {
    const dangerous = [
      'http://127.0.0.1:8080',
      'http://localhost:3000',
      'http://sub.localhost:3000',
      'http://169.254.169.254',
      'http://metadata.google.internal',
      'http://10.0.0.12',
      'http://100.64.0.1',
      'http://198.18.0.1',
      'http://192.168.1.1',
      'http://172.16.0.5',
      'http://[::1]:3000',
      'http://[fe80::1]/',
      'https://user:pass@example.com',
      'file:///etc/passwd',
    ];

    for (const url of dangerous) {
      expect(() => assertSafeServiceUrl(url, '/health')).toThrow();
    }

    expect(isBlockedIpAddress('8.8.8.8')).toBe(false);
    expect(isBlockedIpAddress('93.184.216.34')).toBe(false);
    expect(isBlockedIpAddress('100.64.1.2')).toBe(true);
    expect(isBlockedIpAddress('::ffff:127.0.0.1')).toBe(true);
  });

  it('rejects unresolvable or mixed private+public DNS records', async () => {
    await expect(
      assertSafeServiceUrlAndResolve('https://nonexistent.invalid.localdomain.test', '/health'),
    ).rejects.toThrow();

    vi.spyOn(dns, 'lookup').mockResolvedValueOnce([
      { address: '93.184.216.34', family: 4 },
      { address: '127.0.0.1', family: 4 },
    ] as never);

    await expect(
      assertSafeServiceUrlAndResolve('https://mixed-dns.example.com', '/health'),
    ).rejects.toThrow();
  });

  it('pins the validated IP once and defeats DNS-rebinding without following redirects', async () => {
    // Simulate a DNS-rebinding domain: 1st lookup returns public IP, 2nd would return loopback
    const lookupSpy = vi
      .spyOn(dns, 'lookup')
      .mockResolvedValueOnce([{ address: '93.184.216.34', family: 4 }] as never)
      .mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }] as never);

    const pinned = await assertSafeServiceUrlAndResolve('http://rebind.example.com:8080', '/health');
    expect(pinned.pinnedIp).toBe('93.184.216.34');
    expect(pinned.pinnedFamily).toBe(4);
    expect(lookupSpy).toHaveBeenCalledTimes(1);

    // Intercept http.request to inspect exact socket options & pinned lookup callback
    let capturedLookupResult: { addr: string; fam: number } | null = null;
    let capturedAgent: unknown = undefined;
    let capturedHostHeader = '';

    const fakeReq = {
      setTimeout: vi.fn(),
      on: vi.fn(),
      end: vi.fn(),
      destroy: vi.fn(),
    };

    vi.spyOn(http, 'request').mockImplementation(((
      opts: http.RequestOptions,
      cb?: (res: http.IncomingMessage) => void,
    ) => {
      capturedAgent = opts.agent;
      capturedHostHeader = String((opts.headers as Record<string, string>)['Host'] || '');
      if (typeof opts.lookup === 'function') {
        opts.lookup('rebind.example.com', {} as never, (_err, address, family) => {
          capturedLookupResult = {
            addr: String(address),
            fam: Number(family),
          };
        });
      }
      queueMicrotask(() => {
        cb?.({
          statusCode: 302,
          headers: { location: 'http://169.254.169.254/latest/meta-data/' },
          resume: vi.fn(),
          destroy: vi.fn(),
        } as unknown as http.IncomingMessage);
      });
      return fakeReq as unknown as http.ClientRequest;
    }) as never);

    const probeOutcome = await probeWithPinnedIp(pinned, 2000);

    // Verify zero second DNS lookup occurred, socket pooling disabled, and pinned IP used exclusively
    expect(lookupSpy).toHaveBeenCalledTimes(1);
    expect(capturedAgent).toBe(false);
    expect(capturedHostHeader).toBe('rebind.example.com:8080');
    expect(capturedLookupResult).toEqual({ addr: '93.184.216.34', fam: 4 });
    // 302 redirect was flagged and NOT followed
    expect(probeOutcome.redirected).toBe(true);
    expect(probeOutcome.statusCode).toBe(302);
  });

  it('allows valid public HTTPS endpoints', () => {
    const resolved = assertSafeServiceUrl('https://service.example.com', '/v1/health');
    expect(resolved.toString()).toBe('https://service.example.com/v1/health');
  });

  it('reads replaceable project brand from environment variables without code changes', () => {
    process.env['PLATFORM_BRAND_NAME'] = 'Atlas Social';
    process.env['PLATFORM_BRAND_SLUG'] = 'atlas-social';

    const cfg = new PlatformConfigService(new FirestoreCoreStorage());
    const pub = cfg.getPublicBrandConfig();

    expect(pub.brandName).toBe('Atlas Social');
    expect(pub.brandSlug).toBe('atlas-social');
    expect(pub.apiVersion).toBe('1.0.0');
  });
});
