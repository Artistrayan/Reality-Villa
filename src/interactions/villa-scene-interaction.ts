import * as THREE from 'three';
import {
  applyVillaWorldCommand,
  VillaTransform,
  VillaWorldEntity,
  VillaWorldRepository,
  VillaWorldStateError,
} from './villa-world-state';

export interface VillaSceneInteractable {
  entity: VillaWorldEntity;
  object: THREE.Object3D;
}

function toVillaTransform(object: THREE.Object3D): VillaTransform {
  object.updateWorldMatrix(true, false);
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  object.matrixWorld.decompose(position, rotation, scale);
  return {
    position: { x: position.x, y: position.y, z: position.z },
    rotation: { x: rotation.x, y: rotation.y, z: rotation.z, w: rotation.w },
    scale: { x: scale.x, y: scale.y, z: scale.z },
  };
}

function applyWorldTransform(object: THREE.Object3D, transform: VillaTransform): void {
  object.position.set(transform.position.x, transform.position.y, transform.position.z);
  object.quaternion.set(transform.rotation.x, transform.rotation.y, transform.rotation.z, transform.rotation.w);
  object.scale.set(transform.scale.x, transform.scale.y, transform.scale.z);
  object.updateMatrixWorld(true);
}

/**
 * Bridges authoritative interaction transitions to real Three.js scene objects.
 * A hand socket must be supplied by the character rig; no placeholder hand is created.
 */
export class VillaSceneInteractionController {
  private readonly interactables = new Map<string, VillaSceneInteractable>();
  private readonly entities = new Map<string, VillaWorldEntity>();

  constructor(
    private readonly villaId: string,
    private readonly actorId: string,
    private readonly scene: THREE.Scene,
    private readonly handSocket: THREE.Object3D,
    private readonly repository: VillaWorldRepository,
  ) {
    if (!villaId.trim() || !actorId.trim()) throw new Error('Villa and actor IDs are required.');
  }

  register(item: VillaSceneInteractable): void {
    if (item.entity.villaId !== this.villaId) throw new Error('Interactable belongs to a different villa.');
    if (this.interactables.has(item.entity.id)) throw new Error(`Duplicate scene entity: ${item.entity.id}`);
    this.interactables.set(item.entity.id, item);
    this.entities.set(item.entity.id, structuredClone(item.entity));
  }

  async hydrate(): Promise<void> {
    const persisted = await this.repository.loadVilla(this.villaId);
    for (const entity of persisted) {
      const item = this.interactables.get(entity.id);
      if (!item) continue;
      this.entities.set(entity.id, structuredClone(entity));
      applyWorldTransform(item.object, entity.transform);
      if (entity.holderActorId === this.actorId) this.handSocket.attach(item.object);
      else if (entity.holderActorId === null && item.object.parent !== this.scene) this.scene.attach(item.object);
    }
  }

  async pickUp(entityId: string): Promise<void> {
    const item = this.requireInteractable(entityId);
    const current = this.requireEntity(entityId);
    const transition = applyVillaWorldCommand(this.entities, {
      type: 'pick-up',
      entityId,
      expectedRevision: current.revision,
      actorId: this.actorId,
    });
    const next = transition.entities.get(entityId)!;
    await this.repository.commitTransition(
      [{ entity: next, expectedRevision: current.revision }],
      transition.event,
    );
    this.entities.set(entityId, next);
    this.handSocket.attach(item.object);
  }

  async place(entityId: string, worldPosition?: THREE.Vector3): Promise<void> {
    const item = this.requireInteractable(entityId);
    const current = this.requireEntity(entityId);
    if (current.holderActorId !== this.actorId) {
      throw new VillaWorldStateError('This actor is not holding the object.', 'NOT_AUTHORIZED');
    }

    this.scene.attach(item.object);
    if (worldPosition) item.object.position.copy(worldPosition);
    item.object.updateMatrixWorld(true);
    const transform = toVillaTransform(item.object);
    const transition = applyVillaWorldCommand(this.entities, {
      type: 'place',
      entityId,
      expectedRevision: current.revision,
      actorId: this.actorId,
      transform,
    });
    const next = transition.entities.get(entityId)!;
    try {
      await this.repository.commitTransition(
        [{ entity: next, expectedRevision: current.revision }],
        transition.event,
      );
      this.entities.set(entityId, next);
    } catch (error) {
      this.handSocket.attach(item.object);
      throw error;
    }
  }

  async drop(entityId: string): Promise<void> {
    const item = this.requireInteractable(entityId);
    const current = this.requireEntity(entityId);
    if (current.holderActorId !== this.actorId) {
      throw new VillaWorldStateError('This actor is not holding the object.', 'NOT_AUTHORIZED');
    }
    this.scene.attach(item.object);
    item.object.updateMatrixWorld(true);
    const transition = applyVillaWorldCommand(this.entities, {
      type: 'drop',
      entityId,
      expectedRevision: current.revision,
      actorId: this.actorId,
      transform: toVillaTransform(item.object),
    });
    const next = transition.entities.get(entityId)!;
    try {
      await this.repository.commitTransition(
        [{ entity: next, expectedRevision: current.revision }],
        transition.event,
      );
      this.entities.set(entityId, next);
    } catch (error) {
      this.handSocket.attach(item.object);
      throw error;
    }
  }

  getEntity(entityId: string): VillaWorldEntity {
    return structuredClone(this.requireEntity(entityId));
  }

  private requireInteractable(entityId: string): VillaSceneInteractable {
    const item = this.interactables.get(entityId);
    if (!item) throw new VillaWorldStateError(`Scene object "${entityId}" is not registered.`, 'NOT_FOUND');
    return item;
  }

  private requireEntity(entityId: string): VillaWorldEntity {
    const entity = this.entities.get(entityId);
    if (!entity) throw new VillaWorldStateError(`World entity "${entityId}" is not loaded.`, 'NOT_FOUND');
    return entity;
  }
}
