export type VillaInteractionKind = 'mirror' | 'light-switch' | 'light' | 'television' | 'remote' | 'portable-prop';

export interface VillaTransform {
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number; w: number };
  scale: { x: number; y: number; z: number };
}

export interface VillaWorldEntity<TState = Record<string, unknown>> {
  id: string;
  villaId: string;
  kind: VillaInteractionKind;
  revision: number;
  transform: VillaTransform;
  state: TState;
  holderActorId: string | null;
  updatedAt: number;
}

export interface LightSwitchState {
  isOn: boolean;
  circuitId: string;
  linkedLightIds: string[];
}

export interface LightState {
  isOn: boolean;
  intensity: number;
}

export interface TelevisionState {
  isOn: boolean;
  channel: number;
  volume: number;
  input: string;
}

export interface RemoteState {
  pairedTelevisionId: string;
}

export type VillaWorldCommand =
  | { type: 'toggle-switch'; entityId: string; expectedRevision: number }
  | { type: 'set-television-power'; entityId: string; expectedRevision: number; isOn: boolean; actorId: string; remoteEntityId: string }
  | { type: 'set-television-channel'; entityId: string; expectedRevision: number; channel: number; actorId: string; remoteEntityId: string }
  | { type: 'set-television-volume'; entityId: string; expectedRevision: number; volume: number; actorId: string; remoteEntityId: string }
  | { type: 'pick-up'; entityId: string; expectedRevision: number; actorId: string }
  | { type: 'place'; entityId: string; expectedRevision: number; actorId: string; transform: VillaTransform }
  | { type: 'drop'; entityId: string; expectedRevision: number; actorId: string; transform: VillaTransform };

export interface VillaWorldEvent {
  id: string;
  villaId: string;
  entityId: string;
  actorId: string | null;
  type: VillaWorldCommand['type'];
  previousRevision: number;
  revision: number;
  occurredAt: number;
}

export class VillaWorldStateError extends Error {
  constructor(message: string, readonly code: 'NOT_FOUND' | 'REVISION_CONFLICT' | 'INVALID_STATE' | 'NOT_AUTHORIZED') {
    super(message);
    this.name = 'VillaWorldStateError';
  }
}

const clone = <T>(value: T): T => structuredClone(value);

export function applyVillaWorldCommand(
  entities: ReadonlyMap<string, VillaWorldEntity>,
  command: VillaWorldCommand,
  now = Date.now(),
): { entities: Map<string, VillaWorldEntity>; event: VillaWorldEvent; changedEntityIds: string[] } {
  const current = entities.get(command.entityId);
  if (!current) throw new VillaWorldStateError(`Entity "${command.entityId}" does not exist.`, 'NOT_FOUND');
  if (current.revision !== command.expectedRevision) {
    throw new VillaWorldStateError(`Entity revision conflict: expected ${command.expectedRevision}, current ${current.revision}.`, 'REVISION_CONFLICT');
  }

  const next = clone(current);
  const changed: VillaWorldEntity[] = [];
  let actorId: string | null = null;

  switch (command.type) {
    case 'toggle-switch': {
      if (current.kind !== 'light-switch') throw new VillaWorldStateError('Only a light switch can toggle a lighting circuit.', 'INVALID_STATE');
      const switchState = next.state as unknown as LightSwitchState;
      if (!switchState.circuitId || !Array.isArray(switchState.linkedLightIds)) {
        throw new VillaWorldStateError('Switch circuit configuration is incomplete.', 'INVALID_STATE');
      }
      switchState.isOn = !switchState.isOn;
      for (const lightId of switchState.linkedLightIds) {
        const light = entities.get(lightId);
        if (!light || light.kind !== 'light') throw new VillaWorldStateError(`Linked light "${lightId}" is missing or invalid.`, 'INVALID_STATE');
        const lightNext = clone(light);
        (lightNext.state as unknown as LightState).isOn = switchState.isOn;
        lightNext.revision += 1;
        lightNext.updatedAt = now;
        changed.push(lightNext);
      }
      break;
    }
    case 'set-television-power':
    case 'set-television-channel':
    case 'set-television-volume': {
      if (current.kind !== 'television') throw new VillaWorldStateError('Command target is not a television.', 'INVALID_STATE');
      const remote = entities.get(command.remoteEntityId);
      if (!remote || remote.kind !== 'remote' || remote.holderActorId !== command.actorId) {
        throw new VillaWorldStateError('The actor must be holding the paired remote.', 'NOT_AUTHORIZED');
      }
      const remoteState = remote.state as unknown as RemoteState;
      if (remoteState.pairedTelevisionId !== current.id) throw new VillaWorldStateError('This remote is not paired with the television.', 'NOT_AUTHORIZED');
      const tv = next.state as unknown as TelevisionState;
      if (command.type === 'set-television-power') tv.isOn = command.isOn;
      if (command.type === 'set-television-channel') {
        if (!tv.isOn || !Number.isInteger(command.channel) || command.channel < 1 || command.channel > 999) {
          throw new VillaWorldStateError('Channel change requires a powered-on TV and a valid channel.', 'INVALID_STATE');
        }
        tv.channel = command.channel;
      }
      if (command.type === 'set-television-volume') {
        if (!tv.isOn || !Number.isFinite(command.volume) || command.volume < 0 || command.volume > 100) {
          throw new VillaWorldStateError('Volume must be between 0 and 100 while the TV is on.', 'INVALID_STATE');
        }
        tv.volume = command.volume;
      }
      actorId = command.actorId;
      break;
    }
    case 'pick-up': {
      if (current.kind !== 'remote' && current.kind !== 'portable-prop') {
        throw new VillaWorldStateError('This entity cannot be picked up.', 'INVALID_STATE');
      }
      if (current.holderActorId !== null) throw new VillaWorldStateError('This object is already being held.', 'NOT_AUTHORIZED');
      next.holderActorId = command.actorId;
      actorId = command.actorId;
      break;
    }
    case 'place':
    case 'drop': {
      if (current.holderActorId !== command.actorId) throw new VillaWorldStateError('Only the current holder can place or drop this object.', 'NOT_AUTHORIZED');
      if (![command.transform.position.x, command.transform.position.y, command.transform.position.z].every(Number.isFinite)) {
        throw new VillaWorldStateError('Object transform contains invalid coordinates.', 'INVALID_STATE');
      }
      next.transform = clone(command.transform);
      next.holderActorId = null;
      actorId = command.actorId;
      break;
    }
  }

  next.revision += 1;
  next.updatedAt = now;
  const result = new Map(entities);
  result.set(next.id, next);
  for (const item of changed) result.set(item.id, item);

  const event: VillaWorldEvent = {
    id: `${now.toString(36)}-${next.id}-r${next.revision}`,
    villaId: current.villaId,
    entityId: next.id,
    actorId,
    type: command.type,
    previousRevision: current.revision,
    revision: next.revision,
    occurredAt: now,
  };
  return { entities: result, event, changedEntityIds: [next.id, ...changed.map(item => item.id)] };
}

export interface VillaWorldRepository {
  loadVilla(villaId: string): Promise<VillaWorldEntity[]>;
  saveEntity(entity: VillaWorldEntity, expectedRevision: number | null): Promise<void>;
  appendEvent(event: VillaWorldEvent): Promise<void>;
}

export class IndexedDbVillaWorldRepository implements VillaWorldRepository {
  private databasePromise: Promise<IDBDatabase>;

  constructor(databaseName = 'reality-villa-world-state') {
    if (typeof indexedDB === 'undefined') throw new Error('IndexedDB is required for persistent villa world state.');
    this.databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('entities')) {
          const store = db.createObjectStore('entities', { keyPath: ['villaId', 'id'] });
          store.createIndex('by-villa', 'villaId', { unique: false });
        }
        if (!db.objectStoreNames.contains('events')) {
          const store = db.createObjectStore('events', { keyPath: 'id' });
          store.createIndex('by-villa-time', ['villaId', 'occurredAt'], { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Unable to open villa world database.'));
      request.onblocked = () => reject(new Error('Villa world database upgrade is blocked by another open tab.'));
    });
  }

  async loadVilla(villaId: string): Promise<VillaWorldEntity[]> {
    const db = await this.databasePromise;
    return new Promise((resolve, reject) => {
      const tx = db.transaction('entities', 'readonly');
      const request = tx.objectStore('entities').index('by-villa').getAll(villaId);
      request.onsuccess = () => resolve(request.result as VillaWorldEntity[]);
      request.onerror = () => reject(request.error ?? new Error('Unable to load villa entities.'));
    });
  }

  async saveEntity(entity: VillaWorldEntity, expectedRevision: number | null): Promise<void> {
    const db = await this.databasePromise;
    return new Promise((resolve, reject) => {
      const tx = db.transaction('entities', 'readwrite');
      const store = tx.objectStore('entities');
      const request = store.get([entity.villaId, entity.id]);
      request.onsuccess = () => {
        const existing = request.result as VillaWorldEntity | undefined;
        if (expectedRevision === null ? Boolean(existing) : existing?.revision !== expectedRevision) {
          tx.abort();
          reject(new VillaWorldStateError('Persistent entity revision conflict.', 'REVISION_CONFLICT'));
          return;
        }
        store.put(clone(entity));
      };
      request.onerror = () => reject(request.error ?? new Error('Unable to read entity before save.'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Unable to persist villa entity.'));
      tx.onabort = () => reject(tx.error ?? new Error('Villa entity save was aborted.'));
    });
  }

  async appendEvent(event: VillaWorldEvent): Promise<void> {
    const db = await this.databasePromise;
    return new Promise((resolve, reject) => {
      const tx = db.transaction('events', 'readwrite');
      tx.objectStore('events').add(clone(event));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Unable to persist villa interaction event.'));
      tx.onabort = () => reject(tx.error ?? new Error('Villa interaction event save was aborted.'));
    });
  }

  async close(): Promise<void> {
    (await this.databasePromise).close();
  }
}
