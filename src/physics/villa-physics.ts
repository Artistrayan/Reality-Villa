import RAPIER from '@dimforge/rapier3d-compat';

export type VillaSurfaceId =
  | 'stone' | 'wood' | 'glass' | 'ceramic'
  | 'fabric' | 'carpet' | 'metal' | 'rubber';

export type VillaBodyKind = 'fixed' | 'dynamic' | 'kinematicPosition';

export interface VillaSurfaceMaterial {
  friction: number;
  restitution: number;
  densityKgM3: number;
  impactAbsorption: number;
  breakThresholdJoules?: number;
}

export const VILLA_SURFACE_MATERIALS: Readonly<Record<VillaSurfaceId, VillaSurfaceMaterial>> = Object.freeze({
  stone:    { friction: 0.72, restitution: 0.035, densityKgM3: 2600, impactAbsorption: 0.04 },
  wood:     { friction: 0.48, restitution: 0.12, densityKgM3: 650, impactAbsorption: 0.18 },
  glass:    { friction: 0.32, restitution: 0.08, densityKgM3: 2500, impactAbsorption: 0.02, breakThresholdJoules: 1.15 },
  ceramic:  { friction: 0.42, restitution: 0.06, densityKgM3: 2300, impactAbsorption: 0.035, breakThresholdJoules: 1.8 },
  fabric:   { friction: 0.82, restitution: 0.16, densityKgM3: 280, impactAbsorption: 0.62 },
  carpet:  { friction: 0.94, restitution: 0.08, densityKgM3: 380, impactAbsorption: 0.88 },
  metal:    { friction: 0.38, restitution: 0.22, densityKgM3: 7850, impactAbsorption: 0.025 },
  rubber:   { friction: 0.9, restitution: 0.72, densityKgM3: 1100, impactAbsorption: 0.3 },
});

export const VILLA_PHYSICS_CONFIG = Object.freeze({
  metersPerWorldUnit: 0.01,
  fixedTimeStep: 1 / 60,
  maxSubSteps: 5,
  gravityMetersPerSecondSquared: -9.81,
  maxFrameDeltaSeconds: 0.1,
});

export interface VillaVector3 {
  x: number;
  y: number;
  z: number;
}

export interface VillaQuaternion {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface VillaBoxBodyOptions {
  name: string;
  kind: VillaBodyKind;
  positionWorld: VillaVector3;
  halfExtentsWorld: VillaVector3;
  rotation?: VillaQuaternion;
  surface: VillaSurfaceId;
  massKg?: number;
  canSleep?: boolean;
  ccd?: boolean;
  lockRotation?: boolean;
}

export interface VillaPhysicsBodyHandle {
  readonly name: string;
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly surface: VillaSurfaceId;
  readonly material: VillaSurfaceMaterial;
}

export interface VillaObject3DLike {
  position: { set(x: number, y: number, z: number): void };
  quaternion: { set(x: number, y: number, z: number, w: number): void };
}

export function estimateImpactEnergyJoules(massKg: number, relativeSpeedMetersPerSecond: number): number {
  if (!Number.isFinite(massKg) || !Number.isFinite(relativeSpeedMetersPerSecond) || massKg <= 0) return 0;
  return 0.5 * massKg * relativeSpeedMetersPerSecond * relativeSpeedMetersPerSecond;
}

export function shouldBreakOnImpact(surface: VillaSurfaceId, impactEnergyJoules: number): boolean {
  const threshold = VILLA_SURFACE_MATERIALS[surface].breakThresholdJoules;
  return threshold !== undefined && impactEnergyJoules >= threshold;
}

/**
 * Shared Rapier world for every registered villa object.
 * Scene coordinates are centimeters; Rapier uses meters and SI units.
 * Register actual imported GLB meshes through their measured collider bounds.
 */
export class VillaPhysicsWorld {
  private world: RAPIER.World;
  private accumulator = 0;
  private readonly handles = new Map<string, VillaPhysicsBodyHandle>();

  private constructor(world: RAPIER.World) {
    this.world = world;
    this.world.timestep = VILLA_PHYSICS_CONFIG.fixedTimeStep;
  }

  static async create(): Promise<VillaPhysicsWorld> {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: VILLA_PHYSICS_CONFIG.gravityMetersPerSecondSquared, z: 0 });
    world.timestep = VILLA_PHYSICS_CONFIG.fixedTimeStep;
    return new VillaPhysicsWorld(world);
  }

  addBox(options: VillaBoxBodyOptions): VillaPhysicsBodyHandle {
    if (this.handles.has(options.name)) throw new Error(`Physics body "${options.name}" is already registered.`);
    const material = VILLA_SURFACE_MATERIALS[options.surface];
    const toMeters = VILLA_PHYSICS_CONFIG.metersPerWorldUnit;
    const bodyDesc = options.kind === 'fixed'
      ? RAPIER.RigidBodyDesc.fixed()
      : options.kind === 'kinematicPosition'
        ? RAPIER.RigidBodyDesc.kinematicPositionBased()
        : RAPIER.RigidBodyDesc.dynamic();

    bodyDesc
      .setTranslation(options.positionWorld.x * toMeters, options.positionWorld.y * toMeters, options.positionWorld.z * toMeters)
      .setCanSleep(options.canSleep ?? true)
      .setCcdEnabled(options.ccd ?? options.surface === 'glass');

    if (options.rotation) {
      bodyDesc.setRotation(options.rotation);
    }
    if (options.lockRotation) {
      bodyDesc.setEnabledRotations(false, false, false, true);
    }

    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cuboid(
      Math.max(0.005, options.halfExtentsWorld.x * toMeters),
      Math.max(0.005, options.halfExtentsWorld.y * toMeters),
      Math.max(0.005, options.halfExtentsWorld.z * toMeters),
    )
      .setFriction(material.friction)
      .setRestitution(material.restitution)
      .setDensity(material.densityKgM3);
    const collider = this.world.createCollider(colliderDesc, body);
    if (options.massKg && options.kind === 'dynamic') body.setAdditionalMass(options.massKg, true);

    const handle: VillaPhysicsBodyHandle = { name: options.name, body, collider, surface: options.surface, material };
    this.handles.set(options.name, handle);
    return handle;
  }

  get(name: string): VillaPhysicsBodyHandle | undefined {
    return this.handles.get(name);
  }

  remove(name: string): boolean {
    const handle = this.handles.get(name);
    if (!handle) return false;
    this.world.removeRigidBody(handle.body);
    this.handles.delete(name);
    return true;
  }

  applyImpulse(name: string, impulseNewtonSeconds: VillaVector3, wakeUp = true): void {
    const handle = this.requireBody(name);
    handle.body.applyImpulse(impulseNewtonSeconds, wakeUp);
  }

  setKinematicPosition(name: string, positionWorld: VillaVector3): void {
    const handle = this.requireBody(name);
    if (handle.body.bodyType() !== RAPIER.RigidBodyType.KinematicPositionBased) {
      throw new Error(`Physics body "${name}" is not kinematic-position based.`);
    }
    const scale = VILLA_PHYSICS_CONFIG.metersPerWorldUnit;
    handle.body.setNextKinematicTranslation({
      x: positionWorld.x * scale,
      y: positionWorld.y * scale,
      z: positionWorld.z * scale,
    });
  }

  step(frameDeltaSeconds: number): number {
    const safeDelta = Math.min(Math.max(frameDeltaSeconds, 0), VILLA_PHYSICS_CONFIG.maxFrameDeltaSeconds);
    this.accumulator += safeDelta;
    let steps = 0;
    while (this.accumulator >= VILLA_PHYSICS_CONFIG.fixedTimeStep && steps < VILLA_PHYSICS_CONFIG.maxSubSteps) {
      this.world.step();
      this.accumulator -= VILLA_PHYSICS_CONFIG.fixedTimeStep;
      steps += 1;
    }
    if (steps === VILLA_PHYSICS_CONFIG.maxSubSteps) this.accumulator = 0;
    return steps;
  }

  syncObject3D(handle: VillaPhysicsBodyHandle, object: VillaObject3DLike): void {
    const scale = 1 / VILLA_PHYSICS_CONFIG.metersPerWorldUnit;
    const position = handle.body.translation();
    const rotation = handle.body.rotation();
    object.position.set(position.x * scale, position.y * scale, position.z * scale);
    object.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
  }

  getImpactEnergy(name: string): number {
    const handle = this.requireBody(name);
    const velocity = handle.body.linvel();
    const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
    return estimateImpactEnergyJoules(handle.body.mass(), speed);
  }

  dispose(): void {
    this.handles.clear();
    this.world.free();
    this.accumulator = 0;
  }

  private requireBody(name: string): VillaPhysicsBodyHandle {
    const handle = this.handles.get(name);
    if (!handle) throw new Error(`Physics body "${name}" is not registered.`);
    return handle;
  }
}
