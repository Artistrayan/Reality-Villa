import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  VillaSceneInteractionController,
} from './villa-scene-interaction';
import {
  VillaWorldEntity,
  VillaWorldEvent,
  VillaWorldRepository,
} from './villa-world-state';

const initialTransform = {
  position: { x: 20, y: 30, z: 40 },
  rotation: { x: 0, y: 0, z: 0, w: 1 },
  scale: { x: 1, y: 1, z: 1 },
};

function makeEntity(): VillaWorldEntity {
  return {
    id: 'remote-01',
    villaId: 'villa-test',
    kind: 'remote',
    revision: 0,
    transform: initialTransform,
    state: { pairedTelevisionId: 'tv-01' },
    holderActorId: null,
    updatedAt: 0,
  };
}

class MemoryRepository implements VillaWorldRepository {
  entities = new Map<string, VillaWorldEntity>();
  events: VillaWorldEvent[] = [];

  async loadVilla(villaId: string): Promise<VillaWorldEntity[]> {
    return [...this.entities.values()].filter((entity) => entity.villaId === villaId);
  }

  async commitTransition(
    updates: Array<{ entity: VillaWorldEntity; expectedRevision: number | null }>,
    event: VillaWorldEvent,
  ): Promise<void> {
    for (const update of updates) {
      const current = this.entities.get(update.entity.id);
      if (update.expectedRevision === null ? Boolean(current) : current?.revision !== update.expectedRevision) {
        throw new Error('revision conflict');
      }
    }
    for (const update of updates) this.entities.set(update.entity.id, structuredClone(update.entity));
    this.events.push(structuredClone(event));
  }
}

describe('VillaSceneInteractionController', () => {
  it('attaches a picked-up scene object to the real hand socket and persists its holder', async () => {
    const scene = new THREE.Scene();
    const handSocket = new THREE.Group();
    scene.add(handSocket);
    const object = new THREE.Group();
    object.position.set(20, 30, 40);
    scene.add(object);
    const repository = new MemoryRepository();
    repository.entities.set('remote-01', makeEntity());
    const controller = new VillaSceneInteractionController('villa-test', 'actor-01', scene, handSocket, repository);
    controller.register({ entity: makeEntity(), object });
    await controller.hydrate();
    await controller.pickUp('remote-01');

    expect(object.parent).toBe(handSocket);
    expect(repository.entities.get('remote-01')?.holderActorId).toBe('actor-01');
    expect(repository.entities.get('remote-01')?.revision).toBe(1);
    expect(repository.events).toHaveLength(1);
  });

  it('places the held object in the scene and persists its world transform', async () => {
    const scene = new THREE.Scene();
    const handSocket = new THREE.Group();
    handSocket.position.set(2, 1, 0);
    scene.add(handSocket);
    const object = new THREE.Group();
    scene.add(object);
    const repository = new MemoryRepository();
    repository.entities.set('remote-01', { ...makeEntity(), holderActorId: 'actor-01' });
    const controller = new VillaSceneInteractionController('villa-test', 'actor-01', scene, handSocket, repository);
    controller.register({ entity: { ...makeEntity(), holderActorId: 'actor-01' }, object });
    await controller.hydrate();
    await controller.place('remote-01', new THREE.Vector3(220, 44, -130));

    const saved = repository.entities.get('remote-01')!;
    expect(object.parent).toBe(scene);
    expect(saved.holderActorId).toBeNull();
    expect(saved.transform.position).toEqual({ x: 220, y: 44, z: -130 });
    expect(saved.revision).toBe(1);
  });

  it('rejects a second actor after a persisted pickup revision has advanced', async () => {
    const scene = new THREE.Scene();
    const handSocket = new THREE.Group();
    scene.add(handSocket);
    const object = new THREE.Group();
    scene.add(object);
    const repository = new MemoryRepository();
    repository.entities.set('remote-01', { ...makeEntity(), holderActorId: 'actor-02', revision: 1 });
    const controller = new VillaSceneInteractionController('villa-test', 'actor-01', scene, handSocket, repository);
    controller.register({ entity: makeEntity(), object });
    await controller.hydrate();
    await expect(controller.pickUp('remote-01')).rejects.toMatchObject({ code: 'NOT_AUTHORIZED' });
  });
});
