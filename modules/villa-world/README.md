# @reality-villa/villa-world — Unreal Engine 5.9 & 7-Zone 3D Villa

This module houses the **Unreal Engine 5.9** project (`modules/villa-world/RealityVilla.uproject`) and its backend API (`modules/villa-world/backend/`, mounted at `/api/v1/world`).

---

## 1. Honest Execution & Build Status
- **Source Code & Project Config**: Phase 2 C++ architectural world builder, interactive doors/props, procedural swimming pool + water, Day/Night lighting controller, 1P/3P + sprint character, EnhancedInput + Android virtual touch controls, and UE 5.9 Editor Python `.umap`/`.uasset` generator are implemented in source.
- **Native Binary `.umap`/`.uasset` & Compilation Status**: Unreal Engine 5.9 (`UnrealEditor-Cmd`, `UnrealBuildTool`, `.NET 8`, `Clang`, GPU/Vulkan, Android SDK/NDK) is **not installed** in this Linux sandbox container. Fake `.uasset`/`.umap` binaries are never fabricated; therefore `Content/Maps/Villa_Main.umap`, `Content/Materials/*.uasset`, C++ binary compilation, PIE execution, and Android APK packaging **must be executed on a UE 5.9 workstation or approved Cloud Runner** (see `Scripts/generate_villa_assets.*` and `.github/workflows/build-ue5-cloud.yml`).

---

## 2. Connected 7-Zone Villa Architecture (`AVillaArchitectureBuilder`)
All seven zones are physically connected via walkable slabs, wide door frames, and exterior paths in one continuous `45m x 34m` estate:
1. **Main Entrance & Reception** (`X: -1400..-400, Y: -450..450`) — Arrival portico, `APlayerStart` spawn (`-1240, 0, 96`), welcome bench, `ConciergeKiosk`, and double-swing glass entrance doors.
2. **Main Living Room** (`X: -400..600, Y: -550..550`) — L-shaped sectional sofa, marble coffee table, area rug, interactive `FireplaceHearth`, double-height ceiling (`Z = 380–405`).
3. **Kitchen & Dining Area** (`X: -400..600, Y: 550..1500`) — Open archway from Living Room, marble kitchen island + bar stools, `KitchenEspressoBar`, walnut cabinetry, 8-seat dining table & chairs, sliding patio doors.
4. **Garden & Swimming Pool** (`X: 600..2760, Y: -650..1500`) — Travertine surround, `AVillaPoolWaterActor` (`UProceduralMeshComponent` recessed basin + steps + animated water surface + underwater lights), poolside loungers, sunken `PoolFirepit`, instanced cypress trees, hedges, stepping stones, and bollards.
5. **Bedrooms & Private Suites** (`X: -1400..-200, Y: -1550..-550`) — Hinged `AVillaDoorActor` privacy entry from Living Room, Master Suite + Guest Suite beds, headboards, wardrobe, and corridor access to the south terrace.
6. **Conversation & Social Lounge** (`X: -1400..-400, Y: 550..1500`) — Acoustic sliding double doors from Kitchen/Dining + portal from Entrance, U-shaped seating, instanced vertical timber acoustic slats, and `EntertainmentScreen` media wall.
7. **Outdoor Recreation Area** (`X: 600..2400, Y: -1650..-650`) — Direct promenade from Garden/Pool & South Terrace, louvered architectural pergola (`UInstancedStaticMeshComponent`), `RecreationTable`, outdoor bar counter, and lounge seating.

---

## 3. Player Exploration Controls
- **Desktop (Keyboard & Mouse)**: `WASD` / Arrows move, `Mouse` look, `Mouse Wheel` zoom, `Shift` Sprint, `Space` Jump, `E` Interact (open/close doors, toggle fireplace/firepit/screen/kiosk), `V` Toggle 3rd-Person / 1st-Person camera, `L` Toggle Daylight / Night lighting, `H` Return to Main Entrance.
- **Android (Touch)**: Built-in left-thumb virtual joystick (`UTouchInterface`), right-half screen swipe camera rotation, plus touch-accessible on-screen HUD buttons (`UVillaExplorationHudWidget`) for Interact, 1P/3P Camera, Day/Night, Walk/Run, Entrance Reset, and Quality Tier (`Low`/`Medium`/`High`).
