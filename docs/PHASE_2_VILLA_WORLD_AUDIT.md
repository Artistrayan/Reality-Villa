# Phase 2 Audit — Reality Villa Unreal Engine 5.9 Project (`modules/villa-world/`)

**Audit Date:** 2026-12-12  
**Branch:** `main`  
**Inspected Directory:** `modules/villa-world/`  
**Environment Inspection:** Linux container (`4096 MB` RAM, `/usr/bin/g++`, `/usr/bin/git` present; **no Unreal Engine 5.9, no UnrealBuildTool, no `.NET 8`, no Clang, no Vulkan GPU, no Android SDK/NDK**).

---

## 1. Existing Project Inventory (Verified Before Phase 2 Edits)

### 1.1 Project Descriptor, Targets & Module Rules
- **`modules/villa-world/RealityVilla.uproject`**:
  - `EngineAssociation`: `"5.9"`
  - `Modules`: `RealityVilla` (`Runtime`), `RealityVillaServer` (`ServerOnly`)
  - `Plugins`: `OnlineSubsystem`, `OnlineSubsystemUtils`, `EnhancedInput`
  - `TargetPlatforms`: `Linux`, `LinuxArm64`, `Android`, `Windows`
- **`Source/RealityVilla.Target.cs` & `Source/RealityVillaServer.Target.cs`**:
  - Configured with `BuildSettingsVersion.V5`, `IncludeOrderVersion = EngineIncludeOrderVersion.Latest`.
- **`Source/RealityVilla/RealityVilla.Build.cs`**:
  - Public dependencies: `Core`, `CoreUObject`, `Engine`, `InputCore`, `NetCore`, `HTTP`, `Json`, `JsonUtilities`, `OnlineSubsystem`, `OnlineSubsystemUtils`, `EnhancedInput`
  - Private dependencies: `Slate`, `SlateCore`
  - **Missing dependencies for Phase 2**: `ProceduralMeshComponent` (for runtime/C++ custom 3D pool basin, stairs, architectural slabs & furniture with real complex/convex collision), `UMG` (for cross-platform desktop + Android exploration HUD), `NavigationSystem` (for walkable path & navigation integration).
- **`Source/RealityVillaServer/RealityVillaServer.Build.cs`**:
  - Public dependencies: `Core`, `CoreUObject`, `Engine`, `HTTP`, `Json`, `RealityVilla`.

### 1.2 Existing C++ Source Files
- **`RealityVilla.h/.cpp`**: Module registration (`LogRealityVilla`); startup log string still says `"UE 5.4"` instead of `"UE 5.9"`.
- **`Gameplay/VillaGameMode.h/.cpp`**:
  - Server-authoritative `AGameModeBase` setting `AVillaGameState`, `AVillaPlayerState`, `AVillaCharacter`.
  - Validates `?Uid=` and `?Token=` in `PreLogin` and runs async `/api/v1/world/instances/{id}/join` check in `PostLogin`.
  - **Gap**: Always requires `?Uid=` and `?Token=` when `bRequireBackendJoinValidation=true` (`DefaultGame.ini`), blocking offline/local single-player PIE & standalone walkaround when the user opens `Villa_Main` locally or when auth is paused.
- **`Gameplay/VillaGameState.h/.cpp` & `VillaPlayerState.h/.cpp`**:
  - Full property replication (`InstanceId`, `RoomCode`, `RoomStatus`, `ParticipantRoster`, `ParticipantUid`, `BackendRole`, `PresenceStatus`, `CurrentZoneId`). Working foundation; must be preserved.
- **`Gameplay/VillaCharacter.h/.cpp`**:
  - Basic third-person `SpringArm` + `FollowCamera` (skipped on Dedicated Server) and `ServerNotifyZoneEntered` RPC.
  - Legacy `BindAxis("MoveForward"/"MoveRight"/"Turn"/"LookUp")` only; **no** `EnhancedInput` actions, **no** sprint/run, **no** 1P/3P camera toggle, **no** smooth camera zoom, **no** door/object interaction trace, **no** return-to-entrance reset, and **no** Android touch look/movement controls.
- **`Network/VillaBackendSubsystem.h/.cpp`**:
  - Async `FHttpModule` HTTPS client synced to `/api/v1/core/*` and `/api/v1/world/*`. Preserved intact.
- **`Performance/VillaGraphicsSettingsSubsystem.h/.cpp`**:
  - Configures `Low` (300MB pool, 70% scale), `Medium` (600MB, 85%), `High` (1200MB, 100%) tiers. Preserved and extended for dynamic mesh/shadow quality.
- **`World/VillaWorldTypes.h/.cpp`, `VillaZoneStreamingSubsystem.h/.cpp`, `VillaZoneVolume.h/.cpp`**:
  - Defines 7 backend-synced zones (`PoolDeck`, `Garden`, `LivingLounge`, `OpenKitchen`, `Dining`, `Terrace`, `EntertainmentLounge`) and overlap-based streaming volume.
  - **Gap**: Does not yet model **Main Entrance & Reception**, **Bedrooms & Private Suites**, or **Outdoor Recreation Area** as walkable spatial zones in a unified floorplan, and `AVillaZoneVolume` contains no 3D architectural geometry.
- **`Tests/VillaFoundationAutomationTests.cpp`**:
  - Contains 3 UE Automation Tests (`ZoneCatalogCompleteness`, `BackendHttpsPolicy`, `ScalabilityPoolClamps`). Never compiled/executed here due to absent UE5 toolchain.

### 1.3 Existing Config, Maps & Content
- **`Config/DefaultEngine.ini`**: Points `GameDefaultMap`, `ServerDefaultMap`, `EditorStartupMap`, `TransitionMap` to `/Game/Maps/VillaMaster` (which does **not** exist on disk). Configures `IpNetDriver`, Android ARM64 Vulkan + ES3.1, `r.Mobile.ShadingPath=0`, `r.DynamicGlobalIlluminationMethod=0` (mobile-safe, does NOT assume Lumen/Nanite on Android).
- **`Config/DefaultGame.ini`**, **`Config/DefaultScalability.ini`**, **`Config/Android/AndroidEngine.ini`**: Clean baseline settings for `MaxPlayers=16`, scalability tiers `0/1/2`, and Android texture/GC clamps.
- **`Content/`**: Contains **only** `Content/README.md` and `Content/Maps/ASSET_ACQUISITION_LIST.md`. **Zero `.umap` or `.uasset` files exist on disk.**

---

## 2. Phase 2 Missing Components & Action Plan

1. **Missing Playable 3D Architecture & Connected 7 Zones**:
   - Build a unified, physically connected architectural villa compound in UE 5.9 C++ (`AVillaArchitectureBuilder`, `AVillaDoorActor`, `AVillaPoolWaterActor`, `AVillaInteractableProp`, `AVillaLightingController`) covering all 7 required Phase 2 zones (`Main Entrance & Reception`, `Main Living Room`, `Kitchen & Dining Area`, `Garden & Swimming Pool`, `Bedrooms & Private Suites`, `Conversation & Social Lounge`, `Outdoor Recreation Area`) with continuous walkable floors, wide door thresholds, collision, furniture, vegetation instancing, real pool basin + water surface, and daylight/night lighting presets.
2. **Missing Player Exploration, Camera, Interaction & Android Touch Controls**:
   - Upgrade `AVillaCharacter` and introduce `AVillaPlayerController` + `UVillaTouchInterface` + `UVillaExplorationHudWidget` supporting desktop keyboard/mouse (`WASD` + `Shift` sprint + `Mouse` look + `Wheel` zoom + `E` interact + `V` 1P/3P + `L` Day/Night + `H` Return to Entrance) and Android touch virtual joystick + swipe-look + touch HUD buttons.
3. **Missing Standalone / Offline Entry Safety**:
   - Allow `AVillaGameMode` in `NM_Standalone` mode (or when backend validation is bypassed in offline testing) to spawn cleanly at the Main Entrance `APlayerStart` without requiring a Firebase Bearer token, while preserving strict server-authoritative token validation in Dedicated/Listen Server multiplayer mode.
4. **Missing Native `.umap` / `.uasset` Materialization Pipeline**:
   - Because UE 5.9 Editor cannot execute inside this sandbox container, fake binary `.umap`/`.uasset` files will **not** be fabricated. Instead, provide an official UE 5.9 Editor Python generator (`Content/Python/generate_villa_main_map.py`) + scripts + Cloud CI integration that generate and save the real binary `Content/Maps/Villa_Main.umap` and native `Content/Materials/*.uasset` inside UE 5.9, paired with runtime-safe C++ architectural construction so opening or playing the map works end-to-end.
