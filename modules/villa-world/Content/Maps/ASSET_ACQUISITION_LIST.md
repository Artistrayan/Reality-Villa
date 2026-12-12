# Asset Acquisition & Architectural Budget List (8 Villa Zones)

All production assets must be properly licensed (Fab / Quixel Megascans / bespoke studio `.fbx`/`.glb`) and stored with Git LFS. Primitive engine shapes must NEVER be shipped as final architectural surfaces.

| # | Scene Area | Streaming Package | Key Architectural Assets Required | LOD / Material Budget (Android Medium) |
|---|---|---|---|---|
| 0 | **Main Villa Exterior** | `/Game/Maps/VillaMaster` | Limestone cladding, cantilevered soffits, hillside retaining wall, glass curtain frames, skybox/HDRI | <= 120k tris visible, 1K–2K BC7/ASTC albedo/ORM |
| 1 | **Pool & Firepit** | `/Game/Maps/Zones/L_Zone_PoolFirepit` | Infinity overflow trough, travertine coping, sunken firepit lounge, single-layer water shader, chaise loungers | Planar reflection disabled on Low/Med; simple Fresnel water |
| 2 | **Garden** | `/Game/Maps/Zones/L_Zone_Garden` | Olive/cypress trees, ornamental grasses, stepping-stone path, garden bollard lights | Instanced foliage LOD0–LOD3 with cull distance <= 6000cm |
| 3 | **Living Lounge** | `/Game/Maps/Zones/L_Zone_LivingLounge` | Recessed architectural cove ceiling, modular linen sofa, travertine plinth table, rug | <= 35k tris hero props, baked indirect lightmaps |
| 4 | **Open Kitchen** | `/Game/Maps/Zones/L_Zone_OpenKitchen` | Monolithic marble island, fluted walnut cabinetry, integrated appliances, bar stools | Shared master PBR material instances to minimize draw calls |
| 5 | **Dining Area** | `/Game/Maps/Zones/L_Zone_Dining` | 8-seat walnut dining slab, upholstered dining chairs, linear brass pendant luminaire | Baked lightmaps + 1024px shadow cascades |
| 6 | **Terrace** | `/Game/Maps/Zones/L_Zone_Terrace` | Glass balustrade railing, outdoor pergola louvers, lounge armchairs, step lighting | Shared exterior stone/timber trim sheets |
| 7 | **Entertainment Lounge** | `/Game/Maps/Zones/L_Zone_EntertainmentLounge` | Acoustic walnut wall slats, tiered acoustic seating, recessed projection screen wall, sound-occluding door | Dedicated `EntertainmentWing` sublevel streamed on entry |
