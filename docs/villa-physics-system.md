# Villa Physics System

## Current implementation boundary

The browser client now has a shared Rapier 3D physics core in `src/physics/villa-physics.ts`. It is deliberately separate from the current Three.js viewer so that imported furniture, props, doors, breakable objects, and later character rigs can all register with one world rather than inventing local collision rules.

**The engine is not yet connected to the viewer's existing furniture.** Existing objects will not move, fall, collide, or break until the viewer migration registers them and synchronizes their transforms. This separation is intentional: it avoids partially enabling physics on only some assets.

## Coordinate and simulation rules

- Three.js villa coordinates are centimeters; Rapier simulation uses meters.
- Gravity is 9.81 m/s² downward.
- Fixed timestep is 1/60 s, with bounded catch-up steps to avoid unstable large frame updates.
- Imported mesh collider dimensions and positions must be converted through the shared centimeters-to-meters scale.
- Dynamic bodies are for loose objects; fixed bodies are for floors/walls; position-kinematic bodies are for player-controlled furniture and doors.
- Kinematic furniture must use `setKinematicPosition` so Rapier can derive velocity and transfer momentum to objects resting on it. Do not teleport a supporting table by directly editing its Three.js transform once physics is active.

## Central material profiles

The central `VILLA_SURFACE_MATERIALS` catalog defines friction, restitution, density, impact absorption, and optional break thresholds for stone, wood, glass, ceramic, fabric, carpet, metal, and rubber.

These values are starting simulation parameters, not certified real-world material measurements. They must be tuned against the scale and feel of the actual villa assets.

## Required asset integration contract

Every physical asset must be registered once by a stable unique name and receive:
1. A body kind: fixed, dynamic, or kinematic-position.
2. A collider derived from the imported asset's measured geometry, preferably convex decomposition for complex furniture and compound colliders for articulated shapes. The current core exposes a box-collider entry point; mesh-specific collider cooking is the next integration task.
3. A central surface material profile.
4. A real mass override where appropriate, plus CCD for small/fast objects.
5. A transform sync from Rapier back to the rendered Three.js object each frame.

Do not create a second ad-hoc collision system for a new prop.

## Breakable glass and cleanup

The shared rules include impact kinetic-energy estimation and material break thresholds. A threshold crossing is only the decision signal; it does not fabricate fragments. Real glass breakage requires authored/pre-fractured GLB shard assets or a validated geometry-fracture pipeline, plus a fragment body/collider registration step. Carpet impact absorption is represented as a material response and lower rebound; it is not a deformable soft-body simulation.

The broom/dustpan workflow must later use actual imported assets and a physical sweep/collection volume. Collected shard bodies should be removed from Rapier and their persistent cleanup state saved.

## Future multiplayer

The server must become the authoritative owner of the physics world before public multiplayer. Clients should interpolate server snapshots and may predict local input, but must not independently decide breakage, shard collection, or object ownership.

## Next integration sequence

1. Register the villa floor, walls, and fixed architecture as static colliders.
2. Register imported furniture as kinematic bodies while in arrange mode, and fixed/dynamic according to its runtime behavior.
3. Register small props (cups, plates, books) as dynamic bodies.
4. Add compound/convex colliders and test support contacts and momentum transfer.
5. Add breakable-glass fragment assets and impact event handling.
6. Add broom/dustpan collection and persistence.
7. Add authoritative server simulation and snapshot replication.
