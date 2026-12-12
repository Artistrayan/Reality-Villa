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
- This change adds the sofa model and additional zone placements. It does **not** make the binary GLBs local/offline assets, and it does not constitute a completed browser/device QA run.
- Image3D's individual model pages record the source and CC0 1.0 rights. Review the source record before redistributing assets outside this project.
