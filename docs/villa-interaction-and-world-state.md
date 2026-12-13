# Villa Interaction and Persistent World-State System

## Goal
All interactive villa fixtures and portable props use one interaction registry and one persistent world-state service. Interactions must be driven by actual scene objects and state, not scripted visual-only effects.

## Interaction model

Each interactable has:
- stable `entityId` that never changes when picked up or moved;
- type and capability set;
- current transform (position, quaternion, scale);
- current state payload;
- interaction range and optional line-of-sight requirement;
- owner/holder reference while carried;
- persistence policy and schema version.

Actions are validated against the current state and capabilities. A client cannot directly invent state transitions. Every successful action emits a versioned event with entity ID, previous state, next state, actor ID, and timestamp. The world-state repository persists the latest snapshot and event history. On joining or re-entering a villa, the client loads the latest snapshot and reconstructs object transforms and states.

## Mirror
- Mirror surface uses a real-time scene render target / reflection camera, not a static image.
- Reflection camera copies the active player camera pose and renders the scene from the mirrored view.
- Use a dedicated reflection layer to avoid recursively rendering the mirror into itself.
- Mirror updates are throttled/adaptive on mobile; use lower resolution and update rate when GPU frame time rises.
- If the mirror shader/render target is unavailable, show the actual reflective material rather than a fake avatar image.

## Lighting switches
- Each wall switch has a stable entity ID and a configured set of light IDs.
- Toggle action changes the authoritative `isOn` state of that switch and its linked lights.
- Light intensity, emissive materials and any practical light sources derive from that state.
- Persist switch and light state. On reload, lights restore their last saved state.
- Multiple switches can control the same circuit only through explicit circuit mapping; avoid independent conflicting booleans.

## Television and remote
- TV has stable entity ID and state: `power`, `channel`, `volume`, `input`.
- Remote is a physical portable prop with stable entity ID and transform.
- Pick-up attaches the remote to the character's hand/socket while preserving its world transform.
- Place/drop detaches it and writes its exact world transform; physics then governs resting and collision.
- Remote commands are accepted only when the remote is held by the actor (or explicitly within configured remote-control range and line of sight if later enabled).
- TV state changes are real application state changes; screen content is a renderer bound to the selected channel/input, not a random looped texture.
- When a participant leaves, the remote remains at its last persisted transform. The next participant loads it from that exact location and can pick it up.
- If two participants act at once, use optimistic concurrency with a monotonically increasing entity revision; reject stale updates and reconcile from server state.

## Portable objects
- Shared pickup/place/drop contract applies to remotes, cups, books, plates, keys, cleaning tools and future props.
- Carrying object follows a hand socket; dropped object is registered in the shared physics world.
- Placement saves transform and physics state. Support-surface relationship is stored where applicable.
- No automatic reset to spawn point when the scene reloads unless an administrator explicitly resets the entity.

## Persistence and multiplayer
- World-state repository API: load villa snapshot, get entity, apply action with expected revision, save transform/physics state, append event.
- Backend is authoritative for multiplayer. Browser local storage may be used only as a temporary offline cache, never as the source of truth for shared villas.
- On reconnect, fetch authoritative revisions and replay only valid local pending actions.
- Store timestamps in UTC and use stable IDs, not array positions or display names.

## Implementation phases
1. Define interaction entities, capabilities, commands, events, and versioned persistence contracts.
2. Implement client interaction registry and raycast-based focus/action routing.
3. Implement mirror reflection render target with mobile performance controls.
4. Implement linked lighting circuits and persisted switch state.
5. Implement TV state and remote pickup/place/drop with persistence.
6. Connect all portable props to the shared Rapier world and persistent transforms.
7. Add backend authoritative state, concurrency control, and multiplayer synchronization.

## Acceptance criteria
- A switch toggles its linked lights and the state survives refresh/re-entry.
- A participant picks up the TV remote, uses it, places it on a chosen table, exits; a different participant enters and sees the remote at the saved position and can pick it up.
- A mirror shows the live scene reflection from the correct viewpoint without recursive mirror feedback.
- Objects cannot be duplicated by simultaneous pickup; stale actions are rejected.
