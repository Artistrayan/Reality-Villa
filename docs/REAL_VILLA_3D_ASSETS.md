# Reality Villa — Luxury Furniture Asset Register

## Interior direction
Modern ultra-luxury with warm cream stone and upholstery, restrained brushed-gold metal, and dark walnut accents. The browser scene uses Three.js GLTFLoader and preserves the imported GLB materials and textures.

## Imported GLB furniture

All listed furniture downloads are presented by Image3D as CC0 1.0 assets sourced from Poly Haven. Each GLB is loaded at runtime from its published direct-download URL; the repository does not currently vendor the binary files. The browser preview therefore requires the asset host to remain reachable and permit cross-origin requests.

| Asset | Villa placement | Source | License |
|---|---|---|---|
| Modern Arm Chair 01 | Main living room, entrance reception, social lounge, poolside, outdoor recreation | [Image3D model page](https://image3d.io/models/modern-arm-chair-01/) | CC0 1.0 |
| Sofa 01 | Main living room and conversation lounge | [Image3D model page](https://image3d.io/models/sofa-01/) | CC0 1.0 |
| Wooden Table 02 | Kitchen/dining and garden side-table placement | [Image3D model page](https://image3d.io/models/wooden-table-02/) | CC0 1.0 |
| Steel Frame Shelves 01 | Conversation/social lounge | [Image3D model page](https://image3d.io/models/steel-frame-shelves-01/) | CC0 1.0 |
| Wooden Display Shelves 01 | Bedroom/private suite and dressing suite | [Image3D model page](https://image3d.io/models/wooden-display-shelves-01/) | CC0 1.0 |

## Seven-zone furnishing coverage

1. **Entrance & reception:** walnut shelving and imported armchair for a hotel-style arrival.
2. **Main living room:** imported sofa and armchair, with cream upholstery and warm brass/walnut architectural accents.
3. **Kitchen & dining:** imported wooden table plus existing kitchen/island fixtures.
4. **Garden & swimming pool:** imported armchairs and a wooden side table; existing pool/deck scene remains.
5. **Bedrooms & private suites:** imported display shelving and existing suite furniture.
6. **Conversation & social lounge:** imported sofa, armchair and steel-frame shelving.
7. **Outdoor recreation:** imported armchair seating with the existing exterior recreation layout.

## Runtime and validation notes

- GLTFLoader loads each GLB asynchronously and registers successful imports with the scene's proximity interaction/collision list.
- Existing procedural scene elements remain as fallback scenery if a remote asset fails.
- Imported models preserve their authored PBR materials; the scene's architectural palette uses cream linen, warm walnut and brushed-gold accents.
- Chandeliers, pendant lights, wall sconces, floor lamps, light switches, and wall power outlets are all real CC0 1.0 GLB models mounted flush to the ceiling stucco medallions or room walls.
- All 9 light switches are wired to real Three.js `PointLight` groups per villa zone (`entrance`, `living`, `kitchen`, `lounge`, `bedroom`) and toggle room illumination on interaction.

## Imported GLB lighting & electrical fixtures (CC0 1.0)

| Asset | Placement & Function | Verified GLB Source | License |
|---|---|---|---|
| Crystal Chandelier | Main Living Room North (mounted to stucco medallion) | `https://cdn.mint.gg/owned-artifacts/881a81c930aa343c6d8dd3c66c54f3216ba062165b058077b322dc630c39c5e2` | CC0 1.0 |
| Crystal Brass Chandelier | Living Salon South & Social Lounge | `https://mint.gg/examples/library-imports/crystal-brass-chandelier.glb` | CC0 1.0 |
| Brass Chandelier | Main Entrance & Reception | `https://mint.gg/examples/library-imports/brass-chandelier.glb` | CC0 1.0 |
| Pendant Ceiling Light | Kitchen Island & Dining Table | `https://cdn.mint.gg/owned-artifacts/ef9ef4d9a959c10e653892543a0459400d4ce35f69949835bdaa06e106d22149` | CC0 1.0 |
| Globe Ceiling Lamp | Master Bedroom & Dressing Suite | `https://mint.gg/examples/library-imports/globe-ceiling-lamp.glb` | CC0 1.0 |
| Modern Floor Lamp | Main Living Room & Social Lounge | `https://cdn.mint.gg/owned-artifacts/65c8bb0a8386fbb3398fba39a65fb52b7163667610d7074b5ca606fb1df8128e` | CC0 1.0 |
| Brass Wall Sconce | Living Room & Entrance Reception Walls | `https://mint.gg/examples/library-imports/brass-industrial-wall-sconce.glb` | CC0 1.0 |
| Wall Light Switch (9x) | Flush-mounted on interior room walls; toggles zone lights | `https://cdn.mint.gg/owned-artifacts/02f0ec13a1149c9bfb33127cd27cec805587f151bedfeffdce31bab463cbc812` | CC0 1.0 |
| Wall Power Outlet (14x) | Flush-mounted on living, kitchen, lounge, bedroom & vanity walls | `https://cdn.mint.gg/owned-artifacts/55861664bdb6a9ff2e0f9b613359806e1de961bbc262cdc355b1c1f5350c4cd3` | CC0 1.0 |

