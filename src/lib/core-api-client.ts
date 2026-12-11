import type { DispatchedEventRecord } from '../../core/src/events/event-bus.ts';
import type { PublicBrandConfig } from '../../core/src/config/platform-config.ts';
import type { VerifiedActor } from '../../contracts/v1/core-api.ts';
import type {
  AccountStatus,
  ApiEnvelope,
  AuditEvent,
  HealthProbeReport,
  PermissionScope,
  PlatformSettings,
  PlatformSettingsUpdateInput,
  ServiceRegistration,
  ServiceRegistrationInput,
  UserPrivateProfile,
  UserPublicProfile,
  UserRole,
} from '../../shared/types/core.ts';
import { auth } from './firebase.ts';

async function parseEnvelope<T>(response: Response): Promise<T> {
  const payload = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok || !payload.ok || payload.data === undefined) {
    throw new Error(payload.error?.message || `Request failed with HTTP ${response.status}`);
  }
  return payload.data;
}

async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication required. Please sign in first.');
  }
  const token = await currentUser.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(path, { ...init, headers });
}

export interface IdentityMePayload {
  actor: VerifiedActor;
  permissions: PermissionScope[];
  publicProfile: UserPublicProfile | null;
  privateProfile: UserPrivateProfile | null;
}

export const coreApiClient = {
  async getPublicConfig(): Promise<PublicBrandConfig> {
    const res = await fetch('/api/v1/core/config/public');
    return parseEnvelope<PublicBrandConfig>(res);
  },

  async getHealth(): Promise<HealthProbeReport> {
    const res = await fetch('/api/v1/core/health');
    const payload = (await res.json()) as ApiEnvelope<HealthProbeReport>;
    if (!payload.data) {
      throw new Error(payload.error?.message || 'Unable to load health report.');
    }
    return payload.data;
  },

  async getOpenApiSpec(): Promise<Record<string, unknown>> {
    const res = await fetch('/api/v1/core/openapi.json');
    if (!res.ok) throw new Error('Failed to fetch OpenAPI specification.');
    return (await res.json()) as Record<string, unknown>;
  },

  async getIdentityMe(): Promise<IdentityMePayload> {
    const res = await authFetch('/api/v1/core/identity/me');
    return parseEnvelope<IdentityMePayload>(res);
  },

  async updateDisplayName(displayName: string): Promise<UserPublicProfile> {
    const res = await authFetch('/api/v1/core/identity/me', {
      method: 'PATCH',
      body: JSON.stringify({ displayName }),
    });
    return parseEnvelope<UserPublicProfile>(res);
  },

  async listUsers(): Promise<UserPublicProfile[]> {
    const res = await authFetch('/api/v1/core/identity/users');
    const data = await parseEnvelope<{ users: UserPublicProfile[] }>(res);
    return data.users;
  },

  async assignUserRole(
    uid: string,
    role: UserRole,
    status: AccountStatus,
  ): Promise<UserPublicProfile> {
    const res = await authFetch(`/api/v1/core/identity/users/${encodeURIComponent(uid)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role, status }),
    });
    return parseEnvelope<UserPublicProfile>(res);
  },

  async getRbacMatrix(): Promise<Record<UserRole, PermissionScope[]>> {
    const res = await authFetch('/api/v1/core/rbac/matrix');
    const data = await parseEnvelope<{ matrix: Record<UserRole, PermissionScope[]> }>(res);
    return data.matrix;
  },

  async getPlatformSettings(): Promise<PlatformSettings> {
    const res = await authFetch('/api/v1/core/config');
    return parseEnvelope<PlatformSettings>(res);
  },

  async updatePlatformSettings(input: PlatformSettingsUpdateInput): Promise<PlatformSettings> {
    const res = await authFetch('/api/v1/core/config', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    return parseEnvelope<PlatformSettings>(res);
  },

  async listServices(): Promise<ServiceRegistration[]> {
    const res = await authFetch('/api/v1/core/services');
    const data = await parseEnvelope<{ services: ServiceRegistration[] }>(res);
    return data.services;
  },

  async registerService(input: ServiceRegistrationInput): Promise<ServiceRegistration> {
    const res = await authFetch('/api/v1/core/services', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return parseEnvelope<ServiceRegistration>(res);
  },

  async probeService(serviceId: string): Promise<ServiceRegistration> {
    const res = await authFetch(`/api/v1/core/services/${encodeURIComponent(serviceId)}/probe`, {
      method: 'POST',
    });
    return parseEnvelope<ServiceRegistration>(res);
  },

  async listAuditEvents(): Promise<{
    events: AuditEvent[];
    eventBusMode: string;
    recentBusDispatches: DispatchedEventRecord[];
  }> {
    const res = await authFetch('/api/v1/core/audit');
    return parseEnvelope<{
      events: AuditEvent[];
      eventBusMode: string;
      recentBusDispatches: DispatchedEventRecord[];
    }>(res);
  },
};
