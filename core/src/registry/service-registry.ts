import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import type {
  ICoreStorageProvider,
  IServiceRegistryContract,
  VerifiedActor,
} from '../../../contracts/v1/core-api.ts';
import {
  ServiceRegistrationInputSchema,
  ServiceStatus,
  StandardErrorCode,
  type HealthProbeReport,
  type ServiceRegistration,
} from '../../../shared/types/core.ts';
import { PlatformError } from '../errors/platform-error.ts';
import { IdManager } from '../ids/id-manager.ts';

export interface PinnedServiceTarget {
  targetUrl: URL;
  pinnedIp: string;
  pinnedFamily: 4 | 6;
}

function isPrivateOrBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // Link-local / Cloud metadata 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking 198.18.0.0/15
  if (a >= 224) return true;
  return false;
}

function isPrivateOrBlockedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
  if (lower.startsWith('::ffff:')) {
    return isPrivateOrBlockedIpv4(lower.slice('::ffff:'.length));
  }
  return false;
}

export function isBlockedIpAddress(ip: string): boolean {
  const ipType = net.isIP(ip);
  if (ipType === 4) return isPrivateOrBlockedIpv4(ip);
  if (ipType === 6) return isPrivateOrBlockedIpv6(ip);
  return true;
}

export function assertSafeServiceUrl(rawBaseUrl: string, healthPath: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawBaseUrl);
  } catch {
    throw new PlatformError(StandardErrorCode.VALIDATION_FAILED, 400, 'Invalid service base URL.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new PlatformError(
      StandardErrorCode.VALIDATION_FAILED,
      400,
      'Service URL protocol must be http or https.',
    );
  }

  if (parsed.username || parsed.password) {
    throw new PlatformError(
      StandardErrorCode.VALIDATION_FAILED,
      400,
      'Service URL must not embed credentials.',
    );
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const blockedHosts = new Set([
    'localhost',
    'metadata.google.internal',
    'metadata',
    '169.254.169.254',
    '0.0.0.0',
  ]);
  if (
    blockedHosts.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new PlatformError(
      StandardErrorCode.VALIDATION_FAILED,
      400,
      'Private, loopback, and metadata hostnames are not permitted for service registration.',
    );
  }

  const ipType = net.isIP(host);
  if (ipType !== 0 && isBlockedIpAddress(host)) {
    throw new PlatformError(
      StandardErrorCode.VALIDATION_FAILED,
      400,
      'Private or loopback IP addresses are not permitted.',
    );
  }

  if (!healthPath.startsWith('/')) {
    throw new PlatformError(
      StandardErrorCode.VALIDATION_FAILED,
      400,
      'Health endpoint path must start with "/".',
    );
  }

  return new URL(healthPath, parsed.origin);
}

/**
 * Resolves DNS exactly once, ensures all returned A/AAAA addresses are public,
 * and returns the validated pinned IP address so outbound sockets never re-resolve DNS.
 */
export async function assertSafeServiceUrlAndResolve(
  rawBaseUrl: string,
  healthPath: string,
): Promise<PinnedServiceTarget> {
  const targetUrl = assertSafeServiceUrl(rawBaseUrl, healthPath);
  const host = targetUrl.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const literalFamily = net.isIP(host);

  if (literalFamily === 4 || literalFamily === 6) {
    if (isBlockedIpAddress(host)) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Private, loopback, or metadata IP addresses are not permitted.',
      );
    }
    return {
      targetUrl,
      pinnedIp: host,
      pinnedFamily: literalFamily,
    };
  }

  let records: { address: string; family: number }[];
  try {
    records = await dns.lookup(host, { all: true });
  } catch {
    throw new PlatformError(
      StandardErrorCode.VALIDATION_FAILED,
      400,
      'Service hostname could not be resolved.',
    );
  }

  if (records.length === 0 || records.some((r) => isBlockedIpAddress(r.address))) {
    throw new PlatformError(
      StandardErrorCode.VALIDATION_FAILED,
      400,
      'Service hostname resolves to a blocked private, loopback, CGNAT, or metadata IP address.',
    );
  }

  const chosen = records[0];
  const chosenFamily = net.isIP(chosen.address);
  if (chosenFamily !== 4 && chosenFamily !== 6) {
    throw new PlatformError(
      StandardErrorCode.VALIDATION_FAILED,
      400,
      'Resolved service IP address is invalid.',
    );
  }

  return {
    targetUrl,
    pinnedIp: chosen.address,
    pinnedFamily: chosenFamily,
  };
}

/**
 * Connects strictly to the pre-validated pinned IP (zero second DNS lookup,
 * no connection pool reuse, TLS SNI preserved, and redirects blocked).
 */
export async function probeWithPinnedIp(
  pinned: PinnedServiceTarget,
  timeoutMs = 5000,
): Promise<{ statusCode: number; redirected: boolean }> {
  const { targetUrl, pinnedIp, pinnedFamily } = pinned;
  const isHttps = targetUrl.protocol === 'https:';
  const port = targetUrl.port ? Number(targetUrl.port) : isHttps ? 443 : 80;
  const hostname = targetUrl.hostname.replace(/^\[|\]$/g, '');

  return new Promise((resolve, reject) => {
    const pinnedLookup: NonNullable<https.RequestOptions['lookup']> = (_host, options, callback) => {
      if (typeof options === 'function') {
        (options as (err: NodeJS.ErrnoException | null, address: string, family: number) => void)(
          null,
          pinnedIp,
          pinnedFamily,
        );
        return;
      }
      if (options && (options as { all?: boolean }).all) {
        (
          callback as unknown as (
            err: NodeJS.ErrnoException | null,
            addresses: { address: string; family: number }[],
          ) => void
        )(null, [{ address: pinnedIp, family: pinnedFamily }]);
        return;
      }
      callback(null, pinnedIp, pinnedFamily);
    };

    const requestOptions: https.RequestOptions = {
      protocol: targetUrl.protocol,
      hostname,
      port,
      path: `${targetUrl.pathname}${targetUrl.search}`,
      method: 'GET',
      agent: false, // Disable socket pooling so connections never bypass lookup pinning
      lookup: pinnedLookup,
      headers: {
        Host: targetUrl.host,
        'User-Agent': 'RealityVilla-CoreProbe/1.0',
      },
      ...(isHttps ? { servername: hostname } : {}),
    };

    const transport = isHttps ? https : http;
    const req = transport.request(requestOptions, (res) => {
      const statusCode = res.statusCode ?? 0;
      const redirected = statusCode >= 300 && statusCode < 400;
      res.resume();
      res.destroy();
      resolve({ statusCode, redirected });
    });

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('Service probe timed out.'));
    });

    req.on('error', (err) => {
      reject(err);
    });

    req.end();
  });
}

export class ServiceRegistryService implements IServiceRegistryContract {
  private readonly store: ICoreStorageProvider;
  private readonly getSelfHealthReport: () => Promise<HealthProbeReport>;

  constructor(
    store: ICoreStorageProvider,
    getSelfHealthReport: () => Promise<HealthProbeReport>,
  ) {
    this.store = store;
    this.getSelfHealthReport = getSelfHealthReport;
  }

  async listServices(authContext: string): Promise<ServiceRegistration[]> {
    return this.store.listDocuments<ServiceRegistration>('service_registrations', authContext, 100);
  }

  async registerService(
    actor: VerifiedActor,
    rawInput: unknown,
    authContext: string,
  ): Promise<ServiceRegistration> {
    const parsed = ServiceRegistrationInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Invalid service registration payload.',
        { issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) },
      );
    }

    const input = parsed.data;
    if (input.serviceId !== 'core-platform') {
      await assertSafeServiceUrlAndResolve(input.baseUrl, input.healthPath);
    } else {
      assertSafeServiceUrl(input.baseUrl, input.healthPath);
    }

    const existing = await this.store.getDocument<ServiceRegistration>(
      'service_registrations',
      input.serviceId,
      authContext,
    );

    if (existing) {
      return this.store.updateDocumentWithServerTimestamp<ServiceRegistration>(
        'service_registrations',
        input.serviceId,
        {
          moduleName: input.moduleName,
          version: input.version,
          baseUrl: input.baseUrl,
          healthPath: input.healthPath,
          capabilities: input.capabilities,
        },
        ['updatedAt'],
        authContext,
      );
    }

    return this.store.createDocumentWithServerTimestamps<ServiceRegistration>(
      'service_registrations',
      input.serviceId,
      {
        ...input,
        status: ServiceStatus.REGISTERED,
        ownerUid: actor.uid,
      },
      ['createdAt', 'updatedAt'],
      authContext,
    );
  }

  async probeService(serviceId: string, authContext: string): Promise<ServiceRegistration> {
    IdManager.assertValidId(serviceId, 'serviceId');
    const existing = await this.store.getDocument<ServiceRegistration>(
      'service_registrations',
      serviceId,
      authContext,
    );
    if (!existing) {
      throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Service registration not found.');
    }

    let nextStatus = ServiceStatus.UNREACHABLE;
    let latencyMs = 0;

    if (serviceId === 'core-platform') {
      const start = performance.now();
      const report = await this.getSelfHealthReport();
      latencyMs = Math.round(performance.now() - start);
      nextStatus =
        report.status === 'healthy'
          ? ServiceStatus.HEALTHY
          : report.status === 'degraded'
            ? ServiceStatus.DEGRADED
            : ServiceStatus.UNREACHABLE;
    } else {
      const pinned = await assertSafeServiceUrlAndResolve(existing.baseUrl, existing.healthPath);
      const start = performance.now();
      try {
        const result = await probeWithPinnedIp(pinned, 5000);
        latencyMs = Math.round(performance.now() - start);
        if (result.redirected) {
          nextStatus = ServiceStatus.UNREACHABLE;
        } else if (result.statusCode >= 200 && result.statusCode < 300) {
          nextStatus = ServiceStatus.HEALTHY;
        } else if (result.statusCode >= 500) {
          nextStatus = ServiceStatus.UNREACHABLE;
        } else {
          nextStatus = ServiceStatus.DEGRADED;
        }
      } catch {
        latencyMs = Math.round(performance.now() - start);
        nextStatus = ServiceStatus.UNREACHABLE;
      }
    }

    return this.store.updateDocumentWithServerTimestamp<ServiceRegistration>(
      'service_registrations',
      serviceId,
      {
        status: nextStatus,
        lastCheckedAt: new Date().toISOString(),
        lastLatencyMs: latencyMs,
      },
      ['updatedAt'],
      authContext,
    );
  }
}
