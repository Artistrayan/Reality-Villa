import { z } from 'zod';
import { ID_PATTERN, UserRole } from './core.ts';

export const WORLD_API_VERSION = '1.0.0' as const;

export enum VillaZoneId {
  POOL_DECK = 'zone_pool_deck',
  GARDEN = 'zone_garden',
  LIVING_LOUNGE = 'zone_living_lounge',
  OPEN_KITCHEN = 'zone_kitchen',
  DINING = 'zone_dining',
  TERRACE = 'zone_terrace',
  ENTERTAINMENT_LOUNGE = 'zone_entertainment',
}

export enum VillaStreamingGroup {
  EXTERIOR_HYDRO = 'exterior_hydro',
  CENTRAL_INTERIOR = 'central_interior',
  ENTERTAINMENT_WING = 'entertainment_wing',
}

export enum VillaRoomStatus {
  PROVISIONING = 'provisioning',
  ACTIVE = 'active',
  DRAINING = 'draining',
  CLOSED = 'closed',
}

export enum ParticipantPresenceStatus {
  ONLINE = 'online',
  OFFLINE = 'offline',
}

export enum VillaQualityTier {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
}

export interface VillaZoneSpec {
  zoneId: VillaZoneId;
  displayName: string;
  streamingGroup: VillaStreamingGroup;
  streamingLevelName: string;
  anchorCm: { x: number; y: number; z: number };
  boundsRadiusCm: number;
  mobileCullDistanceCm: number;
  maxRecommendedConcurrentPlayers: number;
}

export const ROOM_CODE_PATTERN = /^[A-Z0-9]{4,16}$/;

export const VillaInstanceCreateInputSchema = z.object({
  instanceId: z.string().regex(ID_PATTERN),
  roomCode: z.string().trim().regex(ROOM_CODE_PATTERN),
  villaName: z.string().trim().min(2).max(80),
  maxPlayers: z.number().int().min(2).max(32),
  dedicatedServerEndpoint: z
    .string()
    .trim()
    .max(256)
    .regex(/^[a-zA-Z0-9.-]+:\d{2,5}$/)
    .optional(),
  initialZoneId: z.nativeEnum(VillaZoneId).default(VillaZoneId.LIVING_LOUNGE),
});

export type VillaInstanceCreateInput = z.infer<typeof VillaInstanceCreateInputSchema>;

export const VillaInstanceStateUpdateInputSchema = z.object({
  status: z.nativeEnum(VillaRoomStatus),
  dedicatedServerEndpoint: z
    .string()
    .trim()
    .max(256)
    .regex(/^[a-zA-Z0-9.-]+:\d{2,5}$/)
    .optional(),
});

export type VillaInstanceStateUpdateInput = z.infer<typeof VillaInstanceStateUpdateInputSchema>;

export const VillaJoinInputSchema = z.object({
  initialZoneId: z.nativeEnum(VillaZoneId).optional(),
  clientPlatform: z.enum(['ue5-linux', 'ue5-android', 'ue5-windows', 'web', 'android']).default('ue5-linux'),
  qualityTier: z.nativeEnum(VillaQualityTier).default(VillaQualityTier.MEDIUM),
});

export type VillaJoinInput = z.infer<typeof VillaJoinInputSchema>;

export const VillaHeartbeatInputSchema = z.object({
  activeZoneId: z.nativeEnum(VillaZoneId),
  qualityTier: z.nativeEnum(VillaQualityTier).optional(),
});

export type VillaHeartbeatInput = z.infer<typeof VillaHeartbeatInputSchema>;

export interface VillaInstance {
  instanceId: string;
  roomCode: string;
  villaName: string;
  hostUid: string;
  status: VillaRoomStatus;
  maxPlayers: number;
  activeParticipantCount: number;
  initialZoneId: VillaZoneId;
  dedicatedServerEndpoint?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface VillaParticipant {
  participantId: string;
  instanceId: string;
  uid: string;
  displayName: string;
  role: UserRole;
  presenceStatus: ParticipantPresenceStatus;
  activeZoneId: VillaZoneId;
  clientPlatform: 'ue5-linux' | 'ue5-android' | 'ue5-windows' | 'web' | 'android';
  qualityTier: VillaQualityTier;
  joinedAt?: string;
  lastHeartbeatAt?: string;
  disconnectedAt?: string;
  updatedAt?: string;
}
