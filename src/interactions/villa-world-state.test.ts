import { describe, expect, it } from 'vitest';
import {
  applyVillaWorldCommand,
  VillaWorldEntity,
  VillaWorldStateError,
} from './villa-world-state';

const transform = {
  position: { x: 10, y: 20, z: 30 },
  rotation: { x: 0, y: 0, z: 0, w: 1 },
  scale: { x: 1, y: 1, z: 1 },
};

function entity<T>(id: string, kind: VillaWorldEntity['kind'], state: T, holderActorId: string | null = null): VillaWorldEntity<T> {
  return { id, villaId: 'villa-a', kind, revision: 0, transform, state, holderActorId, updatedAt: 0 };
}

describe('villa persistent interaction state transitions', () => {
  it('toggles a switch and all linked lights in one transition', () => {
    const entities = new Map<string, VillaWorldEntity>([
      ['switch-1', entity('switch-1', 'light-switch', { isOn: false, circuitId: 'living', linkedLightIds: ['light-1'] })],
      ['light-1', entity('light-1', 'light', { isOn: false, intensity: 1 })],
    ]);
    const result = applyVillaWorldCommand(entities, { type: 'toggle-switch', entityId: 'switch-1', expectedRevision: 0 }, 100);
    expect((result.entities.get('switch-1')?.state as { isOn: boolean }).isOn).toBe(true);
    expect((result.entities.get('light-1')?.state as { isOn: boolean }).isOn).toBe(true);
    expect(result.changedEntityIds).toEqual(['switch-1', 'light-1']);
  });

  it('requires the actor to hold the paired remote before controlling TV', () => {
    const entities = new Map<string, VillaWorldEntity>([
      ['tv', entity('tv', 'television', { isOn: false, channel: 1, volume: 20, input: 'live' })],
      ['remote', entity('remote', 'remote', { pairedTelevisionId: 'tv' }, 'actor-1')],
    ]);
    const result = applyVillaWorldCommand(entities, {
      type: 'set-television-power', entityId: 'tv', expectedRevision: 0,
      isOn: true, actorId: 'actor-1', remoteEntityId: 'remote',
    }, 101);
    expect((result.entities.get('tv')?.state as { isOn: boolean }).isOn).toBe(true);
    expect(() => applyVillaWorldCommand(entities, {
      type: 'set-television-power', entityId: 'tv', expectedRevision: 0,
      isOn: true, actorId: 'actor-2', remoteEntityId: 'remote',
    })).toThrow(VillaWorldStateError);
  });

  it('persists the remote location when the holder places it', () => {
    const remote = entity('remote', 'remote', { pairedTelevisionId: 'tv' }, 'actor-1');
    const result = applyVillaWorldCommand(new Map([['remote', remote]]), {
      type: 'place', entityId: 'remote', expectedRevision: 0, actorId: 'actor-1',
      transform: { ...transform, position: { x: 220, y: 44, z: -130 } },
    }, 102);
    expect(result.entities.get('remote')?.holderActorId).toBeNull();
    expect(result.entities.get('remote')?.transform.position).toEqual({ x: 220, y: 44, z: -130 });
  });

  it('rejects stale updates to prevent duplicate pickup and lost updates', () => {
    const remote = entity('remote', 'remote', { pairedTelevisionId: 'tv' });
    const first = applyVillaWorldCommand(new Map([['remote', remote]]), {
      type: 'pick-up', entityId: 'remote', expectedRevision: 0, actorId: 'actor-1',
    }, 103);
    expect(() => applyVillaWorldCommand(first.entities, {
      type: 'pick-up', entityId: 'remote', expectedRevision: 0, actorId: 'actor-2',
    })).toThrow(VillaWorldStateError);
  });
});
