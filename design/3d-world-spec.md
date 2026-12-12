# 3D Villa Environment Graphic Standard & UE5 Production Specification

## 1. Spatial Zoning Architecture (Expandable Masterplan)
1. **Infinity Pool & Firepit Deck (`zone_pool_deck`)**: Reflective water plane, underwater recessed LEDs, sunken limestone seating, coastal horizon skybox.
2. **Mediterranean Botanical Garden (`zone_garden`)**: Cypress, olive trees, lavender beds, stone footpaths connecting outer pavilions.
3. **Living Lounge (`zone_living_lounge`)**: Travertine stone floor, walnut paneling, frameless sliding glass walls, sculptural sofa & coffee table (interactive seating).
4. **Open Kitchen (`zone_kitchen`)**: Monolithic stone island, bar seating, warm under-cabinet illumination.
5. **Dining Hall (`zone_dining`)**: Solid walnut dining table, 8 seats, suspended linear luminaire.
6. **Social Gathering Terrace (`zone_terrace`)**: Covered pergola lounge bridging interior dining and outdoor pool deck.
7. **Entertainment & Screening Lounge (`zone_entertainment`)**: Acoustic vertical wood slats, projection wall, modular slate seating.

---

## 2. Polygon & Texture Budgets (Mobile-First UE5 Targets)

| Asset Category | LOD0 Triangle Budget | LOD1 / LOD2 / LOD3 Ratios | Max Texture Size (Mobile / Desktop) | Packing & Format |
|---|---|---|---|---|
| **Architectural Modules** (wall bay, pergola, glass frame) | `1,500 – 6,000` tris | `60% / 30% / 15%` | `1024px` (Mobile) · `2048px` (Desktop) | BC7 / ASTC 6x6 (`ORM` packed) |
| **Hero Furniture & Interactables** (sofa, dining set, firepit) | `3,000 – 8,000` tris | `55% / 25% / 12%` | `1024px` (Mobile) · `2048px` (Desktop) | ASTC 6x6 |
| **Small Decorative Props** (lamp, cushions, tableware) | `300 – 1,500` tris | `50% / 20% / Culled` | `512px` (Mobile) · `1024px` (Desktop) | Texture Atlas (`2048px` shared) |
| **Instanced Foliage** (cypress, olive, lavender clusters) | `1,800 – 4,000` tris | `50% / 20% / Imposter Card` | `512px – 1024px` | Alpha-tested masked atlas (no translucent cards) |
| **Humanoid Contestant Avatar** (body + outfit + hair) | `18,000 – 25,000` tris | `60% / 32% / 14%` | `1024px` body · `1024px` outfit | Single skeletal mesh + `<= 65` bones |
| **Total Visible Scene Frame Budget** | `<= 350K` tris (Low) · `<= 650K` tris (Medium) · `<= 1.1M` tris (High) | Dynamic HLOD + Cull Distance | `512MB – 1.5GB` VRAM Pool | Streaming Pool Hard-Clamped |

---

## 3. Modeling & UV Standards
* **Coordinate & Scale Standard**: Metric `1 UE Unit = 1 cm`; Z-Up; `+X` Forward. Snap architectural grids to `10 cm` / `50 cm` increments (`WorldAligned` wall/floor modules).
* **Geometry Hygiene**: Watertight manifold meshes where visible, zero coplanar Z-fighting faces, zero unmerged duplicate vertices, clean `UCX_` / `UBX_` simplified collision hulls generated for every walkable/interactable mesh.
* **Pivot Discipline**: Base-center `(0,0,0)` on floor-standing props; hinge-axis pivot on sliding glass doors; corner-snap origin on modular structural walls.
* **UV0 (Material & Tiling)**: Consistent texel density — `512 px/m` for architecture/floors (`1024 px/m` for close-up hero interactables like dining & firepit).
* **UV1 (Baked Lightmaps)**: Strictly non-overlapping, minimum `4px` UV shell padding at `64x64` target (`0.06` normalized margin), zero inverted UV islands, clean edge seams along UV splits.

---

## 4. Material & Shader Standards
* **Master Material Architecture**: Limit production scene to `<= 6` Master Materials (`M_Arch_PBR`, `M_Glass_Thin`, `M_Water_Villa`, `M_Foliage_Wind`, `M_Avatar_SkinCloth`, `M_Emissive_Accent`) and drive variations solely via **Material Instances**.
* **Channel Packing (`ORM`)**: Pack `R = Ambient Occlusion`, `G = Roughness`, `B = Metallic` into one linear texture (`sRGB = false`) + separate `BaseColor (sRGB)` and `Normal (BC5 / ASTC Normal)` to cut sampler count by 40%.
* **Mobile Instruction Budget**:
  * Opaque architectural/prop Material Instances: **`<= 85` pixel shader instructions** (`<= 5` texture samplers).
  * Water shader (`M_Water_Villa`): **`<= 115` instructions** using dual-panned normal waves + Fresnel specular without planar reflection captures on Low/Medium tiers.
  * Avoid multi-layer screen-space translucency overdraw; use `Masked` alpha cutout for foliage and simplified `ThinTranslucent` / `Additive` fresnel glass panes on Android.

---

## 5. Lighting & Atmospheric Standard
* **No Desktop-Only Raytracing on Mobile**: Zero hardware Raytracing and zero desktop-only Lumen GI dependency on Android targets (`Vulkan` / `OpenGL ES 3.2` Forward/Mobile Deferred).
* **Hybrid Baked + Stationary Setup**:
  * **Sun / Golden-Hour Key Light**: `Stationary` Directional Light casting `1024px–2048px` Cascaded Shadow Maps (`CSM`) near the player (`0–35m`), transitioning to baked GPU Lightmass shadows beyond `35m`.
  * **Skylight**: `Static` / `Stationary` HDRI twilight cubemap captured per atmosphere phase (`Day`, `Sunset`, `Night`).
  * **Architectural Practicals**: Baked `Static` Point/Rect lights for under-cabinet kitchen strips, travertine wall coves, and underwater pool glow (`Lightmap Resolution`: `128–256` for hero lounge floors, `32–64` for garden paths).
  * **Reflection Environment**: Pre-baked `SphereReflectionCapture` per zone + `BoxReflectionCapture` aligned to pool and living-room glass walls.

---

## 6. LOD & Streaming Architecture
* **Mesh LOD Chain (`LOD0` -> `LOD3`)**: Screen-size thresholds (`1.0`, `0.45`, `0.20`, `0.08`); aggressive polygon reduction (`50%` per step) plus automated `HLOD` merged proxies for distant hillside compound views.
* **World Partition / Level Streaming Cells**: Seven spatial zones partition into `3` loadable streaming groups (`Exterior Pool & Garden`, `Central Living/Kitchen/Dining`, `Entertainment Lounge`), keeping off-screen interior/exterior acoustic & detail props culled via `CullDistanceVolume`.
* **Texture Streaming (`r.Streaming.PoolSize`)**: Clamped dynamically per device RAM profile (`300MB` on 4GB Android, `600MB` on 6–8GB Android, `1200MB` on Flagship/Desktop), with `MipGenSettings` enforcing instant bias drops on Low tier.

---

## 7. Android Quality Settings & UE5 Scalability Matrix

| Tier | Target Device | Resolution Scale (`r.ScreenPercentage`) | Shadow Quality (`sg.ShadowQuality`) | Foliage (`sg.FoliageQuality`) | Anti-Aliasing & Post-FX | Draw Calls |
|---|---|---|---|---|---|---|
| **Low** | Entry Android (4GB RAM, Snapdragon 6xx) | `70%` | `0` (Baked + 512px single cascade) | `0` (50% density, fast cull) | `FXAA`, Bloom off, AO off | `<= 450` |
| **Medium** | Mid-Range Android (6–8GB RAM, Snapdragon 7xx) | `85%` | `1` (1024px 2-cascade CSM) | `1` (75% density) | `FXAA / Mobile TAA`, Lightweight Bloom | `<= 750` |
| **High** | Flagship Android / Desktop (8GB+ RAM) | `100%` | `2` (2048px 3-cascade soft shadows) | `2` (100% density) | `TAA`, Screen-space AO, Water refraction | `<= 1,200` |
| **Ultra** | Desktop / Cloud GPU Streamer (Spectator Host) | `100% – 125%` | `3–4` (Soft contact shadows + full specular) | `3` (Full wind + shadows) | `TSR`, Volumetric dusk fog, Multi-cam encode | `<= 2,000` |

---

## 8. FPS, Frame-Time & Memory Benchmarks (Acceptance Gates)

| Metric | Low Tier (Android 4GB) | Medium Tier (Android 6–8GB) | High Tier (Flagship / Desktop) | Ultra Tier (Cloud Streamer) |
|---|---|---|---|---|
| **Target FPS** | `30 FPS` steady | `45–60 FPS` steady | `60 FPS` locked | `60 FPS` locked (multi-feed) |
| **Frame Time Budget (`Game + Draw + GPU`)** | `<= 33.3 ms` (`<= 28ms` target headroom) | `<= 16.6 – 22.2 ms` | `<= 16.6 ms` | `<= 16.6 ms` |
| **Total App Memory (RSS RAM)** | `<= 1.35 GB` | `<= 1.85 GB` | `<= 2.6 GB` | `<= 6.0 GB` |
| **Texture & Mesh VRAM Budget** | `<= 512 MB` | `<= 900 MB` | `<= 1.5 GB` | `>= 3.0 GB` |
| **Thermal Sustained Gate (Android)** | No >10% FPS drop over 20-min session | Dynamic `r.ScreenPercentage` floor `75%` if thermal warning fires | Full fidelity with battery-saver step-down toggle | N/A (AC-powered server) |
| **Audio Budget (Spatial Voice + Ambience)** | Opus `24 kbps`, max `16` active voices | Opus `32 kbps`, max `24` active voices | Opus `48 kbps`, max `32` active voices | Multi-zone mixdown |

---

## 9. Required Commercial Asset Inventory (Pending Stage 2–4 Production)
- **Architecture Pack**: Modular travertine walls, glass curtain panels, walnut louver slats, pool coping (`CC0` / bespoke Blender FBX/glTF).
- **Foliage Pack**: Low-poly instanced cypress, olive, lavender with wind vertex shader (`<= 4K` triangles LOD0).
- **Furniture & Interactables**: Seating nodes, firepit emitter, dining set, kitchen island, doors/sliders with collision bounds.
- **PBR Materials**: Travertine (`albedo/ORM/normal`), oiled walnut, brushed bronze, acoustic felt, pool tile.
- **Audio & Ambience**: Spatialized water lap, firepit crackle, subtle wind rustle (Ogg/Opus compressed).
- **Avatar Base & Rig**: Humanoid modular skeleton, 4–6 resort outfit presets, locomotion/idle/sit/talk blendspaces.


---

## 10. Unreal Engine 5.9 Feature Integration Policy

The target engine baseline for new Villa World work is UE 5.9. The following capabilities are relevant, but their maturity and platform scope must be respected:

| UE 5.9 capability | Reality Villa use | Production rule |
|---|---|---|
| Unreal MCP + expanded Python editor APIs | Agent-assisted level assembly, asset inspection, profiling, repeatable editor tasks | Authoring only; reviewed diffs; no production secrets or participant data |
| Unreal Assistant external agents | Delegate bounded editor tasks to Codex or another supported agent | Optional toolchain; human approval and CI required |
| MetaHuman Animator automation / animation tools | Create and process facial/body performance assets | Validate licensing, runtime cost, Android LOD and memory before adoption |
| Gaussian Splats (Experimental) | Optional photorealistic scanned reference zones or background capture | Never use as the only collision/navigation representation; benchmark mobile GPU/memory |
| Dynamic Wind (Experimental) | Subtle foliage response in garden/terrace | Optional visual effect; disable or simplify on Low/Medium Android tiers |
| GaiA / Guided Animation and Unreal Animation Framework (Experimental) | Authoring-time animation exploration | Bake/export reviewed animation assets; do not make runtime dependent on experimental generation |
| Web platform (Experimental, WebAssembly/WebGPU) | Future browser-based 3D spectator experiment | Keep current React/Vite web client until compatibility and performance gates pass |

### 10.1 Mobile-first constraints

- UE 5.9 desktop feature availability is not evidence of Android support.
- Maintain a mobile-forward rendering path and conservative scalability profiles.
- Do not require hardware ray tracing, desktop Lumen, or experimental rendering features for the Android experience.
- Validate on physical Android devices, including sustained thermal behavior, GPU frame time, memory, shader compilation, and network quality.
- The existing numeric budgets in this document are engineering targets, not verified device results; adjust them only from captured profiling data.

### 10.2 Spatial audio and multiplayer

UE 5.9 adoption does not change the server-authoritative multiplayer design. Participant identity, permissions, season membership, persistence, moderation, and authoritative state remain backend/server controlled. Spatial voice must be independently designed and load-tested; no experimental animation, rendering, or web feature is allowed to affect voice privacy boundaries or spectator permissions.
