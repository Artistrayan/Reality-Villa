import type { ApiEnvelope, HealthProbeReport } from '../../shared/types/core.ts';
import type {
  AccountOverviewPayload,
  AdmissionReviewInput,
  SeasonApplication,
  SeasonApplicationInput,
  SeasonPublicRosterEntry,
  SeasonRecord,
  SeasonUpsertInput,
  SeasonVoteRecord,
  SeasonVoteSummary,
  UserPreferences,
  UserPreferencesUpdateInput,
} from '../../shared/types/seasons.ts';
import type {
  ParticipantDirectoryEntry,
  PublicVillaOverview,
  VillaHeartbeatInput,
  VillaInstance,
  VillaInstanceCreateInput,
  VillaInstanceStateUpdateInput,
  VillaJoinInput,
  VillaParticipant,
  VillaZoneSpec,
} from '../../shared/types/world.ts';
import { buildCoreApiUrl } from './core-api-client.ts';
import { auth, authClientEnabled } from './firebase.ts';

async function parseEnvelope<T>(response: Response): Promise<T> {
  const payload = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok || !payload.ok || payload.data === undefined) {
    throw new Error(payload.error?.message || `Request failed with HTTP ${response.status}`);
  }
  return payload.data;
}

async function publicOrOptionalAuthFetch(
  routePath: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Client-Platform', 'web');
  if (authClientEnabled && auth?.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      headers.set('Authorization', `Bearer ${token}`);
    } catch {
      // Proceed unauthenticated if token refresh fails
    }
  }
  return fetch(buildCoreApiUrl(routePath), { ...init, headers });
}

async function authFetch(routePath: string, init: RequestInit = {}): Promise<Response> {
  if (!authClientEnabled || !auth) {
    throw new Error('Authentication is temporarily disabled.');
  }
  await auth.authStateReady();
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication required. Please sign in first.');
  }
  const token = await currentUser.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  headers.set('X-Client-Platform', 'web');
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(buildCoreApiUrl(routePath), { ...init, headers });
}

export interface ModuleHealthSnapshot {
  coreHealthy: boolean;
  coreStatusLabel: string;
  worldHealthy: boolean;
  worldZoneCount: number;
  seasonsHealthy: boolean;
  phoneProviderStatus: string;
  checkedAt: string;
}

export const productApiClient = {
  async probeAllModules(): Promise<ModuleHealthSnapshot> {
    const [coreRes, worldRes, seasonRes] = await Promise.all([
      fetch(buildCoreApiUrl('/api/v1/core/health')),
      fetch(buildCoreApiUrl('/api/v1/world/health')),
      fetch(buildCoreApiUrl('/api/v1/seasons/health')),
    ]);

    const coreEnv = (await coreRes.json()) as ApiEnvelope<HealthProbeReport>;
    const worldEnv = (await worldRes.json()) as ApiEnvelope<{ status: string; zoneCount: number }>;
    const seasonEnv = (await seasonRes.json()) as ApiEnvelope<{
      status: string;
      phoneVerificationProvider: string;
    }>;

    return {
      coreHealthy: coreRes.ok && coreEnv.data?.status === 'healthy',
      coreStatusLabel: coreEnv.data?.status ?? `http_${coreRes.status}`,
      worldHealthy: worldRes.ok && worldEnv.data?.status === 'healthy',
      worldZoneCount: worldEnv.data?.zoneCount ?? 0,
      seasonsHealthy: seasonRes.ok && seasonEnv.data?.status === 'healthy',
      phoneProviderStatus: seasonEnv.data?.phoneVerificationProvider ?? 'not_connected',
      checkedAt: new Date().toISOString(),
    };
  },

  async getPublicWorldOverview(): Promise<PublicVillaOverview> {
    const res = await publicOrOptionalAuthFetch('/api/v1/world/public-overview');
    return parseEnvelope<PublicVillaOverview>(res);
  },

  async listWorldZones(): Promise<VillaZoneSpec[]> {
    const res = await authFetch('/api/v1/world/zones');
    const data = await parseEnvelope<{ zones: VillaZoneSpec[] }>(res);
    return data.zones;
  },

  async listInstances(): Promise<VillaInstance[]> {
    const res = await authFetch('/api/v1/world/instances');
    const data = await parseEnvelope<{ instances: VillaInstance[] }>(res);
    return data.instances;
  },

  async createInstance(input: VillaInstanceCreateInput): Promise<VillaInstance> {
    const res = await authFetch('/api/v1/world/instances', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return parseEnvelope<VillaInstance>(res);
  },

  async updateInstanceState(
    instanceId: string,
    input: VillaInstanceStateUpdateInput,
  ): Promise<VillaInstance> {
    const res = await authFetch(`/api/v1/world/instances/${encodeURIComponent(instanceId)}/state`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    return parseEnvelope<VillaInstance>(res);
  },

  async getInstanceDirectory(
    instanceId: string,
  ): Promise<{ instance: VillaInstance; directory: ParticipantDirectoryEntry[] }> {
    const res = await authFetch(
      `/api/v1/world/instances/${encodeURIComponent(instanceId)}/directory`,
    );
    return parseEnvelope<{ instance: VillaInstance; directory: ParticipantDirectoryEntry[] }>(res);
  },

  async joinInstance(
    instanceId: string,
    input: Partial<VillaJoinInput>,
  ): Promise<{ instance: VillaInstance; participant: VillaParticipant }> {
    const res = await authFetch(`/api/v1/world/instances/${encodeURIComponent(instanceId)}/join`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return parseEnvelope<{ instance: VillaInstance; participant: VillaParticipant }>(res);
  },

  async heartbeatParticipant(
    instanceId: string,
    input: VillaHeartbeatInput,
  ): Promise<{ participant: VillaParticipant; zoneChanged: boolean }> {
    const res = await authFetch(
      `/api/v1/world/instances/${encodeURIComponent(instanceId)}/heartbeat`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
    return parseEnvelope<{ participant: VillaParticipant; zoneChanged: boolean }>(res);
  },

  async leaveInstance(
    instanceId: string,
    targetUid?: string,
  ): Promise<{ instance: VillaInstance; participant: VillaParticipant }> {
    const res = await authFetch(`/api/v1/world/instances/${encodeURIComponent(instanceId)}/leave`, {
      method: 'POST',
      body: JSON.stringify(targetUid ? { targetUid } : {}),
    });
    return parseEnvelope<{ instance: VillaInstance; participant: VillaParticipant }>(res);
  },

  async getPublicSeasons(): Promise<SeasonRecord[]> {
    const res = await publicOrOptionalAuthFetch('/api/v1/seasons/public');
    const data = await parseEnvelope<{ seasons: SeasonRecord[] }>(res);
    return data.seasons;
  },

  async listSeasons(): Promise<SeasonRecord[]> {
    const res = await authFetch('/api/v1/seasons');
    const data = await parseEnvelope<{ seasons: SeasonRecord[] }>(res);
    return data.seasons;
  },

  async upsertSeason(seasonId: string, input: SeasonUpsertInput): Promise<SeasonRecord> {
    const res = await authFetch(`/api/v1/seasons/${encodeURIComponent(seasonId)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    return parseEnvelope<SeasonRecord>(res);
  },

  async getSeasonRoster(
    seasonId: string,
  ): Promise<{ season: SeasonRecord; roster: SeasonPublicRosterEntry[] }> {
    const res = await authFetch(`/api/v1/seasons/${encodeURIComponent(seasonId)}/roster`);
    return parseEnvelope<{ season: SeasonRecord; roster: SeasonPublicRosterEntry[] }>(res);
  },

  async getMyApplication(seasonId: string): Promise<SeasonApplication | null> {
    const res = await authFetch(`/api/v1/seasons/${encodeURIComponent(seasonId)}/my-application`);
    const data = await parseEnvelope<{ application: SeasonApplication | null }>(res);
    return data.application;
  },

  async submitApplication(
    seasonId: string,
    input: SeasonApplicationInput,
  ): Promise<SeasonApplication> {
    const res = await authFetch(`/api/v1/seasons/${encodeURIComponent(seasonId)}/apply`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return parseEnvelope<SeasonApplication>(res);
  },

  async listApplications(seasonId: string): Promise<SeasonApplication[]> {
    const res = await authFetch(`/api/v1/seasons/${encodeURIComponent(seasonId)}/applications`);
    const data = await parseEnvelope<{ applications: SeasonApplication[] }>(res);
    return data.applications;
  },

  async reviewApplication(
    seasonId: string,
    applicantUid: string,
    input: AdmissionReviewInput,
  ): Promise<{ application: SeasonApplication; season: SeasonRecord }> {
    const res = await authFetch(
      `/api/v1/seasons/${encodeURIComponent(seasonId)}/applications/${encodeURIComponent(applicantUid)}/decision`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    );
    return parseEnvelope<{ application: SeasonApplication; season: SeasonRecord }>(res);
  },

  async castVote(seasonId: string, candidateUid: string): Promise<SeasonVoteRecord> {
    const res = await authFetch(`/api/v1/seasons/${encodeURIComponent(seasonId)}/vote`, {
      method: 'POST',
      body: JSON.stringify({ candidateUid }),
    });
    return parseEnvelope<SeasonVoteRecord>(res);
  },

  async getVoteSummary(seasonId: string): Promise<SeasonVoteSummary> {
    const res = await authFetch(`/api/v1/seasons/${encodeURIComponent(seasonId)}/votes/summary`);
    return parseEnvelope<SeasonVoteSummary>(res);
  },

  async getAccountOverview(): Promise<AccountOverviewPayload> {
    const res = await authFetch('/api/v1/seasons/account/me');
    return parseEnvelope<AccountOverviewPayload>(res);
  },

  async updatePreferences(input: UserPreferencesUpdateInput): Promise<UserPreferences> {
    const res = await authFetch('/api/v1/seasons/account/preferences', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    return parseEnvelope<UserPreferences>(res);
  },
};
