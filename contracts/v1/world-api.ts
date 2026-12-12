import type { VerifiedActor } from './core-api.ts';
import type {
  VillaInstance,
  VillaParticipant,
  VillaZoneSpec,
} from '../../shared/types/world.ts';

export interface IVillaWorldContract {
  listZones(): VillaZoneSpec[];
  listInstances(authContext: string): Promise<VillaInstance[]>;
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
