# Reality Villa — UE 5.9 `Content/` Structure & Level Organization

Binary `.umap` / `.uasset` / `.ubulk` files are NOT committed without real authored 3D geometry and **Git LFS** tracking (`.gitattributes`). This directory defines the authoritative UE 5.9 scene layout so no primitive cubes or mock meshes pretend to be finished architecture.

## Level Hierarchy
- `/Game/Maps/VillaMaster` (Persistent Level — `Main Villa Exterior`, SkyAtmosphere, Directional Light, NavMeshBoundsVolume, ExponentialHeightFog, ReflectionCapture anchors, PlayerStart array)
- Sublevels streamed by `UVillaZoneStreamingSubsystem` + `AVillaZoneVolume`:
  1. `/Game/Maps/Zones/L_Zone_PoolFirepit` (`ExteriorHydro` group)
  2. `/Game/Maps/Zones/L_Zone_Garden` (`ExteriorHydro` group)
  3. `/Game/Maps/Zones/L_Zone_Terrace` (`ExteriorHydro` group)
  4. `/Game/Maps/Zones/L_Zone_LivingLounge` (`CentralInterior` group)
  5. `/Game/Maps/Zones/L_Zone_OpenKitchen` (`CentralInterior` group)
  6. `/Game/Maps/Zones/L_Zone_Dining` (`CentralInterior` group)
  7. `/Game/Maps/Zones/L_Zone_EntertainmentLounge` (`EntertainmentWing` group)

## Technical Requirements Before `.umap` Commit
1. Every architectural static mesh must assign `LOD0–LOD3` (`ScreenSize` thresholds calibrated for `Low/Medium/High` Android tiers) and `Simple + Complex` collision channels (`ECC_Pawn`, `ECC_Visibility`).
2. `NavMeshBoundsVolume` must span exterior stone paths and interior threshold openings without un-navigable gaps.
3. Private suite boundaries must attach server-verified camera occlusion blockers preventing Spectator camera clipping.
4. Keep `r.Streaming.PoolSize` within Android tier caps (`300 / 600 / 1200 MB`) defined in `Config/DefaultScalability.ini`.
