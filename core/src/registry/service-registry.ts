import net from 'node:net';
import type { VerifiedActor } from '../../../contracts/v1/core-api.ts';
import {
  ServiceRegistrationInputSchema,
  ServiceStatus,
  StandardErrorCode,
  type HealthProbeReport,
  type ServiceRegistration,
} from '../../../shared/types/core.ts';
import { PlatformError } from '../errors/platform-error.ts';
import { IdManager } from '../ids/id-manager.ts';
import type { FirestoreRestClient } from '../storage/firestore-rest.ts';

function isPrivateOrBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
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

  const host = parsed.hostname.toLowerCase();
  const blockedHosts = new Set([
    'localhost',
    'metadata.google.internal',
    'metadata',
    '169.254.169.254',
    '0.0.0.0',
  ]);
  if (blockedHosts.has(host) || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new PlatformError(
      StandardErrorCode.VALIDATION_FAILED,
      400,
      'Private, loopback, and metadata hostnames are not permitted for service registration.',
    );
  }

  const ipType = net.isIP(host);
  if (ipType === 4 && isPrivateOrBlockedIpv4(host)) {
    throw new PlatformError(
      StandardErrorCode.VALIDATION_FAILED,
      400,
      'Private or loopback IPv4 addresses are not permitted.',
    );
  }
  if (ipType === 6 && isPrivateOrBlockedIpv6(host)) {
    throw new PlatformError(
      StandardErrorCode.VALIDATION_FAILED,
      400,
      'Private or loopback IPv6 addresses are not permitted.',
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

export class ServiceRegistryService {
  private readonly store: FirestoreRestClient;
  private readonly getSelfHealthReport: () => Promise<HealthProbeReport>;

  constructor(
    store: FirestoreRestClient,
    getSelfHealthReport: () => Promise<HealthProbeReport>,
  ) {
    this.store = store;
    this.getSelfHealthReport = getSelfHealthReport;
  }

  async listServices(idToken: string): Promise<ServiceRegistration[]> {
    return this.store.listDocuments<ServiceRegistration>('service_registrations', idToken, 100);
  }

  async registerService(
    actor: VerifiedActor,
    rawInput: unknown,
    idToken: string,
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
    assertSafeServiceUrl(input.baseUrl, input.healthPath);

    const existing = await this.store.getDocument<ServiceRegistration>(
      'service_registrations',
      input.serviceId,
      idToken,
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
        idToken,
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
      idToken,
    );
  }

  async probeService(serviceId: string, idToken: string): Promise<ServiceRegistration> {
    IdManager.assertValidId(serviceId, 'serviceId');
    const existing = await this.store.getDocument<ServiceRegistration>(
      'service_registrations',
      serviceId,
      idToken,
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
      const targetUrl = assertSafeServiceUrl(existing.baseUrl, existing.healthPath);
      const start = performance.now();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(targetUrl.toString(), {
          method: 'GET',
          redirect: 'error',
          signal: controller.signal,
        });
        latencyMs = Math.round(performance.now() - start);
        if (res.ok) {
          nextStatus = ServiceStatus.HEALTHY;
        } else if (res.status >= 500) {
          nextStatus = ServiceStatus.UNREACHABLE;
        } else {
          nextStatus = ServiceStatus.DEGRADED;
        }
      } catch {
        latencyMs = Math.round(performance.now() - start);
        nextStatus = ServiceStatus.UNREACHABLE;
      } finally {
        clearTimeout(timeout);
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
      idToken,
    );
  }
}
