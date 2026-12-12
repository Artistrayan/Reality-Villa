import type { VerifiedActor } from './core-api.ts';
import type {
  ParticipantDirectoryEntry,
  PublicVillaOverview,
  VillaInstance,
  VillaParticipant,
  VillaZoneSpec,
} from '../../shared/types/world.ts';

export interface IVillaWorldContract {
  listZones(): VillaZoneSpec[];
  getPublicOverview(authContext?: string): Promise<PublicVillaOverview>;
  listInstances(authContext: string): Promise<VillaInstance[]>;
  getInstanceDirectory(
    instanceId: string,
    actor: VerifiedActor,
    authContext: string,
  ): Promise<{ instance: VillaInstance; directory: ParticipantDirectoryEntry[] }>;
  getInstanceWithParticipants(
    instanceId: string,
    actor: VerifiedActor,
    includeFullRoster: boolean,
    authContext: string,
  ): Promise<{ instance: VillaInstance; participants: VillaParticipant[] }>;
  createInstance(
    actor: VerifiedActor,
    rawInput: unknown,
    authContext: string,
  ): Promise<VillaInstance>;
  updateInstanceState(
    actor: VerifiedActor,
    instanceId: string,
    rawInput: unknown,
    authContext: string,
  ): Promise<VillaInstance>;
  joinInstance(
    actor: VerifiedActor,
    instanceId: string,
    rawInput: unknown,
    authContext: string,
  ): Promise<{ instance: VillaInstance; participant: VillaParticipant }>;
  heartbeatParticipant(
    actor: VerifiedActor,
    instanceId: string,
    rawInput: unknown,
    authContext: string,
  ): Promise<{ participant: VillaParticipant; zoneChanged: boolean }>;
  leaveInstance(
    actor: VerifiedActor,
    instanceId: string,
    targetUid: string,
    authContext: string,
  ): Promise<{ instance: VillaInstance; participant: VillaParticipant }>;
}
