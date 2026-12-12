import type { ICoreStorageProvider, VerifiedActor } from '../../../contracts/v1/core-api.ts';
import type { IVillaWorldContract } from '../../../contracts/v1/world-api.ts';
import { PlatformError } from '../../../core/src/errors/platform-error.ts';
import { IdManager } from '../../../core/src/ids/id-manager.ts';
import { StandardErrorCode, UserRole } from '../../../shared/types/core.ts';
import {
  ParticipantPresenceStatus,
  VillaHeartbeatInputSchema,
  VillaInstanceCreateInputSchema,
  VillaInstanceStateUpdateInputSchema,
  VillaJoinInputSchema,
  VillaRoomStatus,
  VillaStreamingGroup,
  VillaZoneId,
  type ParticipantDirectoryEntry,
  type PublicVillaInstanceSummary,
  type PublicVillaOverview,
  type VillaInstance,
  type VillaParticipant,
  type VillaZoneSpec,
} from '../../../shared/types/world.ts';

const VILLA_ZONES: readonly VillaZoneSpec[] = [
  {
    zoneId: VillaZoneId.POOL_DECK,
    displayName: 'Pool & Firepit',
    streamingGroup: VillaStreamingGroup.EXTERIOR_HYDRO,
    streamingLevelName: '/Game/Maps/Zones/L_Zone_PoolFirepit',
    accessTier: 'public',
    lightingProfile: 'Golden twilight directional sun + recessed underwater caustics',
    interactiveNodes: ['Sunken Firepit Seating', 'Infinity Deck Loungers', 'Acoustic Boundary Mic'],
    cameraPresets: ['Poolside Horizon Crane', 'Firepit Conversation Arc', 'Deck Walk Rail'],
    anchorCm: { x: 2400, y: 0, z: 0 },
    boundsRadiusCm: 1800,
    mobileCullDistanceCm: 6500,
    maxRecommendedConcurrentPlayers: 16,
  },
  {
    zoneId: VillaZoneId.GARDEN,
    displayName: 'Garden',
    streamingGroup: VillaStreamingGroup.EXTERIOR_HYDRO,
    streamingLevelName: '/Game/Maps/Zones/L_Zone_Garden',
    accessTier: 'public',
    lightingProfile: 'Warm bollard path lights + foliage twilight skylight bounce',
    interactiveNodes: ['Limestone Walkway Benches', 'Olive Courtyard Pergola', 'Zone Portal Gate'],
    cameraPresets: ['Botanical Pergola Cam', 'Hillside Path Overlook'],
    anchorCm: { x: 3600, y: -1800, z: -40 },
    boundsRadiusCm: 2400,
    mobileCullDistanceCm: 6000,
    maxRecommendedConcurrentPlayers: 16,
  },
  {
    zoneId: VillaZoneId.LIVING_LOUNGE,
    displayName: 'Living Lounge',
    streamingGroup: VillaStreamingGroup.CENTRAL_INTERIOR,
    streamingLevelName: '/Game/Maps/Zones/L_Zone_LivingLounge',
    accessTier: 'public',
    lightingProfile: '2700K indirect cove strips + frameless glass twilight fill',
    interactiveNodes: ['Main Sectional Sofa', 'Confessional Threshold', 'Hearth Display Wall'],
    cameraPresets: ['Lounge Corner Wide', 'Atrium Ceiling Track', 'Glass Threshold Cam'],
    anchorCm: { x: 0, y: 0, z: 0 },
    boundsRadiusCm: 1400,
    mobileCullDistanceCm: 4500,
    maxRecommendedConcurrentPlayers: 16,
  },
  {
    zoneId: VillaZoneId.OPEN_KITCHEN,
    displayName: 'Open Kitchen',
    streamingGroup: VillaStreamingGroup.CENTRAL_INTERIOR,
    streamingLevelName: '/Game/Maps/Zones/L_Zone_OpenKitchen',
    accessTier: 'public',
    lightingProfile: 'Linear stone island pendant wash + warm under-cabinet glow',
    interactiveNodes: ['Travertine Island Bar', 'Espresso & Beverage Counter', 'Group Prep Station'],
    cameraPresets: ['Island Overlook Cam', 'Kitchen-to-Dining Pass'],
    anchorCm: { x: -850, y: 750, z: 0 },
    boundsRadiusCm: 1000,
    mobileCullDistanceCm: 4000,
    maxRecommendedConcurrentPlayers: 12,
  },
  {
    zoneId: VillaZoneId.DINING,
    displayName: 'Dining',
    streamingGroup: VillaStreamingGroup.CENTRAL_INTERIOR,
    streamingLevelName: '/Game/Maps/Zones/L_Zone_Dining',
    accessTier: 'public',
    lightingProfile: 'Suspended bronze chandelier + soft travertine wall wash',
    interactiveNodes: ['10-Seat Walnut Table', 'Host Seat Trigger', 'Elimination Toast Marker'],
    cameraPresets: ['Long Table Wide', 'End-Cap Reaction Cam'],
    anchorCm: { x: 450, y: 850, z: 0 },
    boundsRadiusCm: 1100,
    mobileCullDistanceCm: 4200,
    maxRecommendedConcurrentPlayers: 12,
  },
  {
    zoneId: VillaZoneId.TERRACE,
    displayName: 'Terrace',
    streamingGroup: VillaStreamingGroup.EXTERIOR_HYDRO,
    streamingLevelName: '/Game/Maps/Zones/L_Zone_Terrace',
    accessTier: 'public',
    lightingProfile: 'Dusk ocean-horizon bounce + recessed balustrade strip lighting',
    interactiveNodes: ['Sunset Viewing Rail', 'Dual Lounge Chairs', 'Private Conversation Alcove'],
    cameraPresets: ['Cliffside Panorama Cam', 'Terrace Rail Dolly'],
    anchorCm: { x: 1350, y: 350, z: 20 },
    boundsRadiusCm: 1350,
    mobileCullDistanceCm: 5500,
    maxRecommendedConcurrentPlayers: 16,
  },
  {
    zoneId: VillaZoneId.ENTERTAINMENT_LOUNGE,
    displayName: 'Entertainment Lounge',
    streamingGroup: VillaStreamingGroup.ENTERTAINMENT_WING,
    streamingLevelName: '/Game/Maps/Zones/L_Zone_EntertainmentLounge',
    accessTier: 'public',
    lightingProfile: 'Calibrated screening luminance + vertical walnut slat accent lighting',
    interactiveNodes: ['Acoustic Media Screen', 'Modular Pit Seating', 'Soundproof Door Occlusion'],
    cameraPresets: ['Screening Pit Wide', 'Stage Balcony Cam'],
    anchorCm: { x: -1600, y: -900, z: 0 },
    boundsRadiusCm: 1300,
    mobileCullDistanceCm: 4200,
    maxRecommendedConcurrentPlayers: 16,
  },
];

export function buildParticipantDocId(instanceId: string, uid: string): string {
  const combined = `${instanceId}_${uid}`;
  return IdManager.assertValidId(combined.slice(0, 128), 'participantId');
}

export class VillaWorldService implements IVillaWorldContract {
  private readonly store: ICoreStorageProvider;
  private readonly instanceLocks = new Map<string, Promise<void>>();
  private cachedPublicInstances: PublicVillaInstanceSummary[] = [];

  constructor(store: ICoreStorageProvider) {
    this.store = store;
  }

  private toPublicSummary(instance: VillaInstance): PublicVillaInstanceSummary {
    return {
      instanceId: instance.instanceId,
      roomCode: instance.roomCode,
      villaName: instance.villaName,
      status: instance.status,
      maxPlayers: instance.maxPlayers,
      activeParticipantCount: instance.activeParticipantCount,
      initialZoneId: instance.initialZoneId,
    };
  }

  private cacheInstances(instances: VillaInstance[]): void {
    this.cachedPublicInstances = instances.map((inst) => this.toPublicSummary(inst));
  }

  private upsertCachedInstance(instance: VillaInstance): void {
    const summary = this.toPublicSummary(instance);
    const idx = this.cachedPublicInstances.findIndex((x) => x.instanceId === instance.instanceId);
    if (idx >= 0) {
      this.cachedPublicInstances[idx] = summary;
    } else {
      this.cachedPublicInstances = [summary, ...this.cachedPublicInstances].slice(0, 20);
    }
  }

  private async withInstanceLock<T>(instanceId: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.instanceLocks.get(instanceId) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => gate);
    this.instanceLocks.set(instanceId, tail);

    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (this.instanceLocks.get(instanceId) === tail) {
        this.instanceLocks.delete(instanceId);
      }
    }
  }

  listZones(): VillaZoneSpec[] {
    return VILLA_ZONES.map((z) => ({
      ...z,
      anchorCm: { ...z.anchorCm },
      interactiveNodes: [...z.interactiveNodes],
      cameraPresets: [...z.cameraPresets],
    }));
  }

  async getPublicOverview(authContext?: string): Promise<PublicVillaOverview> {
    if (authContext) {
      try {
        const instances = await this.listInstances(authContext);
        this.cacheInstances(instances);
      } catch {
        // Return cached public summary without leaking upstream error details to anonymous callers
      }
    }

    return {
      previewMode: 'web_design_preview',
      unrealEngineTarget: '5.9',
      unrealBuildVerified: false,
      liveStreamStatus: 'not_connected',
      liveStreamNote:
        'WebRTC / Pixel Streaming media server is not connected. Showing architectural web preview and authoritative backend state.',
      zones: this.listZones(),
      publicInstances: [...this.cachedPublicInstances],
    };
  }

  async listInstances(authContext: string): Promise<VillaInstance[]> {
    const instances = await this.store.listDocuments<VillaInstance>(
      'villa_instances',
      authContext,
      50,
    );
    this.cacheInstances(instances);
    return instances;
  }

  async getInstanceDirectory(
    instanceId: string,
    _actor: VerifiedActor,
    authContext: string,
  ): Promise<{ instance: VillaInstance; directory: ParticipantDirectoryEntry[] }> {
    const safeInstanceId = IdManager.assertValidId(instanceId, 'instanceId');
    const instance = await this.store.getDocument<VillaInstance>(
      'villa_instances',
      safeInstanceId,
      authContext,
    );
    if (!instance) {
      throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Villa instance not found.');
    }

    const participants = await this.store.queryByField<VillaParticipant>(
      'villa_participants',
      'instanceId',
      safeInstanceId,
      authContext,
      64,
    );

    const directory: ParticipantDirectoryEntry[] = participants.map((p) => ({
      uid: p.uid,
      displayName: p.displayName,
      role: p.role,
      presenceStatus: p.presenceStatus,
      activeZoneId: p.activeZoneId,
      ...(p.avatarPresetId ? { avatarPresetId: p.avatarPresetId } : {}),
      ...(p.outfitId ? { outfitId: p.outfitId } : {}),
      ...(p.lastHeartbeatAt ? { lastHeartbeatAt: p.lastHeartbeatAt } : {}),
    }));

    return { instance, directory };
  }

  async getInstanceWithParticipants(
    instanceId: string,
    actor: VerifiedActor,
    includeFullRoster: boolean,
    authContext: string,
  ): Promise<{ instance: VillaInstance; participants: VillaParticipant[] }> {
    const safeInstanceId = IdManager.assertValidId(instanceId, 'instanceId');
    const instance = await this.store.getDocument<VillaInstance>(
      'villa_instances',
      safeInstanceId,
      authContext,
    );
    if (!instance) {
      throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Villa instance not found.');
    }

    if (includeFullRoster) {
      const participants = await this.store.queryByField<VillaParticipant>(
        'villa_participants',
        'instanceId',
        safeInstanceId,
        authContext,
        64,
      );
      return { instance, participants };
    }

    const ownDocId = buildParticipantDocId(safeInstanceId, actor.uid);
    const ownRecord = await this.store.getDocument<VillaParticipant>(
      'villa_participants',
      ownDocId,
      authContext,
    );
    return { instance, participants: ownRecord ? [ownRecord] : [] };
  }

  async createInstance(
    actor: VerifiedActor,
    rawInput: unknown,
    authContext: string,
  ): Promise<VillaInstance> {
    const parsed = VillaInstanceCreateInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Invalid Villa room/instance payload.',
        { issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) },
      );
    }

    const input = parsed.data;
    const record: Record<string, unknown> = {
      instanceId: input.instanceId,
      roomCode: input.roomCode,
      villaName: input.villaName,
      hostUid: actor.uid,
      status: VillaRoomStatus.ACTIVE,
      maxPlayers: input.maxPlayers,
      activeParticipantCount: 0,
      initialZoneId: input.initialZoneId,
    };
    if (input.dedicatedServerEndpoint) {
      record['dedicatedServerEndpoint'] = input.dedicatedServerEndpoint;
    }

    const created = await this.store.createDocumentWithServerTimestamps<VillaInstance>(
      'villa_instances',
      input.instanceId,
      record,
      ['createdAt', 'updatedAt'],
      authContext,
    );
    this.upsertCachedInstance(created);
    return created;
  }

  async updateInstanceState(
    _actor: VerifiedActor,
    instanceId: string,
    rawInput: unknown,
    authContext: string,
  ): Promise<VillaInstance> {
    const safeInstanceId = IdManager.assertValidId(instanceId, 'instanceId');
    const parsed = VillaInstanceStateUpdateInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Invalid Villa room state update payload.',
        { issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) },
      );
    }

    return this.withInstanceLock(safeInstanceId, async () => {
      const existing = await this.store.getDocument<VillaInstance>(
        'villa_instances',
        safeInstanceId,
        authContext,
      );
      if (!existing) {
        throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Villa instance not found.');
      }

      const updates: Record<string, unknown> = {
        status: parsed.data.status,
      };
      if (parsed.data.dedicatedServerEndpoint !== undefined) {
        updates['dedicatedServerEndpoint'] = parsed.data.dedicatedServerEndpoint;
      }

      const updated = await this.store.updateDocumentWithServerTimestamp<VillaInstance>(
        'villa_instances',
        safeInstanceId,
        updates,
        ['updatedAt'],
        authContext,
      );
      this.upsertCachedInstance(updated);
      return updated;
    });
  }

  async joinInstance(
    actor: VerifiedActor,
    instanceId: string,
    rawInput: unknown,
    authContext: string,
  ): Promise<{ instance: VillaInstance; participant: VillaParticipant }> {
    if (actor.role === UserRole.SPECTATOR) {
      throw new PlatformError(
        StandardErrorCode.FORBIDDEN,
        403,
        'Spectator accounts are read-only and cannot spawn a participant avatar.',
      );
    }

    const safeInstanceId = IdManager.assertValidId(instanceId, 'instanceId');
    const parsed = VillaJoinInputSchema.safeParse(rawInput ?? {});
    if (!parsed.success) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Invalid join instance request payload.',
        { issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) },
      );
    }

    return this.withInstanceLock(safeInstanceId, async () => {
      const versioned = await this.store.getDocumentWithVersion<VillaInstance>(
        'villa_instances',
        safeInstanceId,
        authContext,
      );
      if (!versioned) {
        throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Villa instance not found.');
      }

      const instance = versioned.data;
      if (instance.status !== VillaRoomStatus.ACTIVE) {
        throw new PlatformError(
          StandardErrorCode.CONFLICT,
          409,
          `Villa instance '${safeInstanceId}' is '${instance.status}' and not accepting joins.`,
        );
      }

      const participantId = buildParticipantDocId(safeInstanceId, actor.uid);
      const existingParticipant = await this.store.getDocument<VillaParticipant>(
        'villa_participants',
        participantId,
        authContext,
      );

      const wasAlreadyOnline =
        existingParticipant?.presenceStatus === ParticipantPresenceStatus.ONLINE;
      const nextCount = wasAlreadyOnline
        ? instance.activeParticipantCount
        : instance.activeParticipantCount + 1;

      if (!wasAlreadyOnline && nextCount > instance.maxPlayers) {
        throw new PlatformError(
          StandardErrorCode.CONFLICT,
          409,
          `Villa instance '${safeInstanceId}' is full (${instance.maxPlayers} max players).`,
        );
      }

      const activeZoneId = parsed.data.initialZoneId ?? instance.initialZoneId;
      const participantFields: Record<string, unknown> = {
        participantId,
        instanceId: safeInstanceId,
        uid: actor.uid,
        displayName: actor.displayName,
        role: actor.role,
        presenceStatus: ParticipantPresenceStatus.ONLINE,
        activeZoneId,
        clientPlatform: parsed.data.clientPlatform,
        qualityTier: parsed.data.qualityTier,
        ...(parsed.data.avatarPresetId ? { avatarPresetId: parsed.data.avatarPresetId } : {}),
        ...(parsed.data.outfitId ? { outfitId: parsed.data.outfitId } : {}),
      };

      const updateMaskFields = [
        'displayName',
        'role',
        'presenceStatus',
        'activeZoneId',
        'clientPlatform',
        'qualityTier',
        ...(parsed.data.avatarPresetId ? ['avatarPresetId'] : []),
        ...(parsed.data.outfitId ? ['outfitId'] : []),
      ];

      await this.store.commitBatch(
        [
          {
            type: existingParticipant ? 'update' : 'create',
            collectionPath: 'villa_participants',
            docId: participantId,
            data: participantFields,
            ...(existingParticipant ? { updateMaskFields } : {}),
            serverTimestampFields: existingParticipant
              ? ['lastHeartbeatAt', 'updatedAt']
              : ['joinedAt', 'lastHeartbeatAt', 'updatedAt'],
          },
          {
            type: 'update',
            collectionPath: 'villa_instances',
            docId: safeInstanceId,
            data: { activeParticipantCount: nextCount },
            updateMaskFields: ['activeParticipantCount'],
            serverTimestampFields: ['updatedAt'],
            ...(versioned.versionToken ? { expectedVersionToken: versioned.versionToken } : {}),
          },
        ],
        authContext,
      );

      const [updatedInstance, updatedParticipant] = await Promise.all([
        this.store.getDocument<VillaInstance>('villa_instances', safeInstanceId, authContext),
        this.store.getDocument<VillaParticipant>('villa_participants', participantId, authContext),
      ]);

      if (!updatedInstance || !updatedParticipant) {
        throw new PlatformError(
          StandardErrorCode.INTERNAL_ERROR,
          500,
          'Joined instance state could not be confirmed.',
        );
      }

      this.upsertCachedInstance(updatedInstance);
      return { instance: updatedInstance, participant: updatedParticipant };
    });
  }

  async heartbeatParticipant(
    actor: VerifiedActor,
    instanceId: string,
    rawInput: unknown,
    authContext: string,
  ): Promise<{ participant: VillaParticipant; zoneChanged: boolean }> {
    if (actor.role === UserRole.SPECTATOR) {
      throw new PlatformError(
        StandardErrorCode.FORBIDDEN,
        403,
        'Spectator accounts cannot send avatar zone heartbeats.',
      );
    }

    const safeInstanceId = IdManager.assertValidId(instanceId, 'instanceId');
    const parsed = VillaHeartbeatInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Invalid participant heartbeat payload.',
        { issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) },
      );
    }

    const participantId = buildParticipantDocId(safeInstanceId, actor.uid);
    const existing = await this.store.getDocument<VillaParticipant>(
      'villa_participants',
      participantId,
      authContext,
    );
    if (!existing || existing.presenceStatus !== ParticipantPresenceStatus.ONLINE) {
      throw new PlatformError(
        StandardErrorCode.NOT_FOUND,
        404,
        'Active participant session not found in this Villa instance.',
      );
    }

    const zoneChanged = existing.activeZoneId !== parsed.data.activeZoneId;
    const updates: Record<string, unknown> = {
      activeZoneId: parsed.data.activeZoneId,
    };
    if (parsed.data.qualityTier) {
      updates['qualityTier'] = parsed.data.qualityTier;
    }
    if (parsed.data.avatarPresetId) {
      updates['avatarPresetId'] = parsed.data.avatarPresetId;
    }
    if (parsed.data.outfitId) {
      updates['outfitId'] = parsed.data.outfitId;
    }

    const updated = await this.store.updateDocumentWithServerTimestamp<VillaParticipant>(
      'villa_participants',
      participantId,
      updates,
      ['lastHeartbeatAt', 'updatedAt'],
      authContext,
    );

    return { participant: updated, zoneChanged };
  }

  async leaveInstance(
    _actor: VerifiedActor,
    instanceId: string,
    targetUid: string,
    authContext: string,
  ): Promise<{ instance: VillaInstance; participant: VillaParticipant }> {
    const safeInstanceId = IdManager.assertValidId(instanceId, 'instanceId');
    const safeUid = IdManager.assertValidId(targetUid, 'uid');

    return this.withInstanceLock(safeInstanceId, async () => {
      const versioned = await this.store.getDocumentWithVersion<VillaInstance>(
        'villa_instances',
        safeInstanceId,
        authContext,
      );
      if (!versioned) {
        throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Villa instance not found.');
      }

      const participantId = buildParticipantDocId(safeInstanceId, safeUid);
      const existing = await this.store.getDocument<VillaParticipant>(
        'villa_participants',
        participantId,
        authContext,
      );
      if (!existing) {
        throw new PlatformError(
          StandardErrorCode.NOT_FOUND,
          404,
          'Participant record not found for this Villa instance.',
        );
      }

      const wasOnline = existing.presenceStatus === ParticipantPresenceStatus.ONLINE;
      const nextCount = wasOnline
        ? Math.max(0, versioned.data.activeParticipantCount - 1)
        : versioned.data.activeParticipantCount;

      await this.store.commitBatch(
        [
          {
            type: 'update',
            collectionPath: 'villa_participants',
            docId: participantId,
            data: { presenceStatus: ParticipantPresenceStatus.OFFLINE },
            updateMaskFields: ['presenceStatus'],
            serverTimestampFields: ['disconnectedAt', 'updatedAt'],
          },
          {
            type: 'update',
            collectionPath: 'villa_instances',
            docId: safeInstanceId,
            data: { activeParticipantCount: nextCount },
            updateMaskFields: ['activeParticipantCount'],
            serverTimestampFields: ['updatedAt'],
            ...(versioned.versionToken ? { expectedVersionToken: versioned.versionToken } : {}),
          },
        ],
        authContext,
      );

      const [updatedInstance, updatedParticipant] = await Promise.all([
        this.store.getDocument<VillaInstance>('villa_instances', safeInstanceId, authContext),
        this.store.getDocument<VillaParticipant>('villa_participants', participantId, authContext),
      ]);

      if (!updatedInstance || !updatedParticipant) {
        throw new PlatformError(
          StandardErrorCode.INTERNAL_ERROR,
          500,
          'Disconnected state could not be confirmed.',
        );
      }

      this.upsertCachedInstance(updatedInstance);
      return { instance: updatedInstance, participant: updatedParticipant };
    });
  }
}
