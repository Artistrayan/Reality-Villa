# @reality-villa/villa-world — Stage 2 Real Unreal Engine 5.4 & Multiplayer Foundation

This module implements the real **Unreal Engine 5.4** project foundation (`modules/villa-world/`) and its dedicated **World & Multiplayer Backend API** (`modules/villa-world/backend/`, mounted at `/api/v1/world`).

---

## 1. Honest Execution & Build Status
- **Backend (`/api/v1/world/*`), Contracts (`/contracts/v1/world-api.ts`), Schemas (`/shared/types/world.ts`), and Hardened `firestore.rules`**: Implemented, TypeScript-checked (`tsc --noEmit`), ESLint-verified, Firestore-rules-deployed, and executed under live Vitest integration tests.
- **Unreal Engine 5.4 C++ Project (`RealityVilla.uproject`, Targets, Configs, Multiplayer C++, 7-Zone Streaming, Android Scalability, Automation Tests)**: Source code and standard UE 5.4 project configuration files are authored cleanly; **however, UnrealBuildTool (`UBT`), `.NET SDK`, `Clang`, GPU/Vulkan, and Android NDK/SDK are NOT present in this container**, so UE5 C++ compilation (`RealityVilla` + `RealityVillaServer`), Unreal Automation Tests (`UnrealEditor-Cmd`), and Android APK/AAB packaging via UE5 **have NOT been executed yet** and await an approved external Cloud Build Runner (`.github/workflows/build-ue5-cloud.yml`).
- **Android Hardware Certification**: Quality tiers (`Low`, `Medium`, `High`), RAM/texture streaming pool clamps (`300 / 600 / 1200 MB`), and group-based zone streaming are configured in code/INI, **but compatibility and sustained frame-time on physical mid-range Android devices remain UNVERIFIED until built and tested on real phones**.
- **Engine Version Alignment Note**: `RealityVilla.uproject` and `*.Target.cs` target **UE 5.4** (`"EngineAssociation": "5.4"`, `Unreal5_4`) as requested in the Stage 2 build specification, using stable UE5 APIs (`GameModeBase`, `GameStateBase`, `PlayerState`, `FHttpModule`, `UGameUserSettings`). Meanwhile, recent commits on `main` prepared `.github/workflows/build-ue5-cloud.yml` (`dev-5.9`) and `docs/development-roadmap-and-cloud-build.md` for **UE 5.9**; align `EngineAssociation` and `Target.cs` explicitly when the target Cloud Runner image tag is verified.

---

## 2. UE 5.4 Project Structure
- `RealityVilla.uproject` — UE 5.4 descriptor (`Runtime` module `RealityVilla`, plugins `OnlineSubsystem`, `OnlineSubsystemUtils`, `EnhancedInput`).
- `Source/RealityVilla.Target.cs` & `Source/RealityVillaServer.Target.cs` — Client Game + Headless Dedicated Server build targets (`BuildSettingsVersion.V5`, `EngineIncludeOrderVersion.Unreal5_4`).
- `Source/RealityVilla/RealityVilla.Build.cs` — Links `Core`, `CoreUObject`, `Engine`, `InputCore`, `NetCore`, `HTTP`, `Json`, `JsonUtilities`, `OnlineSubsystem`, `OnlineSubsystemUtils`, `EnhancedInput`.
- `Config/DefaultEngine.ini`, `DefaultGame.ini`, `DefaultScalability.ini`, `Config/Android/AndroidEngine.ini` — Dedicated `IpNetDriver` replication, non-secret `[RealityVilla.Backend]` URL, Android ARM64 Vulkan + ES3.1 mobile settings, and scalability tiers.
- `.gitignore` & `.gitattributes` — Excludes `Binaries/`, `Intermediate/`, `Saved/`, `DerivedDataCache/`, and build binaries while configuring **Git LFS** for future `.uasset`/`.umap`/FBX/textures/audio.

---

## 3. Server-Authoritative Multiplayer & Backend Integration
- **C++ Classes**:
  - `AVillaGameMode` (`GameModeBase`): Enforces `PreLogin` room status/capacity/`?Uid=`/`?Token=` checks, `PostLogin` non-blocking Backend `/api/v1/world/instances/{id}/join` token verification (kicking unauthorized joins), `Logout` offline state transition + `/leave` sync, and Dedicated Server lifecycle.
  - `AVillaGameState`: Replicates `InstanceId`, `RoomCode`, `RoomStatus`, `MaxPlayers`, `OnlineParticipantCount`, and `ParticipantRoster`.
  - `AVillaPlayerState`: Replicates `ParticipantUid`, `BackendRole`, `ActiveInstanceId`, `PresenceStatus` (`Connecting`/`Online`/`Offline`), and `CurrentZoneId`.
  - `AVillaCharacter`: Network-replicated movement, skipping camera creation on `IsRunningDedicatedServer()`, and `ServerNotifyZoneEntered` validated RPC.
  - `UVillaBackendSubsystem`: Real async `FHttpModule` + `FJsonSerializer` HTTPS client enforcing TLS (`IsAllowedBackendUrl`), configurable timeout, volatile in-memory Bearer token (`SetAuthToken`/`ClearAuthToken`), and zero client secrets.
- **Shared Versioned Backend (`/api/v1/world/*`)**:
  - `GET /api/v1/world/zones` — Authoritative 7 Villa zones + streaming groups.
  - `GET /api/v1/world/instances` / `POST /api/v1/world/instances` / `GET /api/v1/world/instances/:instanceId` / `PATCH /api/v1/world/instances/:instanceId/state`
  - `POST /api/v1/world/instances/:instanceId/join` / `heartbeat` / `leave`
  - `GET /api/v1/world/health` & `GET /api/v1/world/openapi.json`

---

## 4. 7 Spatial Zones & Streaming Layout
Managed by `UVillaZoneStreamingSubsystem` + `AVillaZoneVolume` (`ExteriorHydro`, `CentralInterior`, `EntertainmentWing`):
1. **Pool & Firepit** (`zone_pool_deck` -> `/Game/Maps/Zones/L_Zone_PoolFirepit`)
2. **Garden** (`zone_garden` -> `/Game/Maps/Zones/L_Zone_Garden`)
3. **Living Lounge** (`zone_living_lounge` -> `/Game/Maps/Zones/L_Zone_LivingLounge`)
4. **Open Kitchen** (`zone_kitchen` -> `/Game/Maps/Zones/L_Zone_OpenKitchen`)
5. **Dining** (`zone_dining` -> `/Game/Maps/Zones/L_Zone_Dining`)
6. **Terrace** (`zone_terrace` -> `/Game/Maps/Zones/L_Zone_Terrace`)
7. **Entertainment Lounge** (`zone_entertainment` -> `/Game/Maps/Zones/L_Zone_EntertainmentLounge`)

No placeholder 3D meshes are fabricated; zone volumes and streaming packages are cleanly prepared for external commercial 3D assets (`.umap`/`.uasset` via Git LFS).
