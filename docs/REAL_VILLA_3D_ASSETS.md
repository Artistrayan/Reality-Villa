# Reality Villa — Imported 3D Asset Register

The browser-based villa scene loads the following original, self-contained GLB files through Three.js GLTFLoader. These are actual 3D meshes with embedded materials, not generated box substitutes.

All five placements use assets from Poly Haven and are distributed by Image3D under CC0 1.0. The models are loaded at runtime from their published GLB URLs; the source GLB files are not vendored into this repository.

| Asset | Scene placement | Source GLB | License |
|---|---|---|---|
| Modern Arm Chair 01 | Main living room | https://image3d.io/models/files/modern-arm-chair-01/modern-arm-chair-01.glb | CC0 1.0 |
| Modern Arm Chair 01 | Social lounge | https://image3d.io/models/files/modern-arm-chair-01/modern-arm-chair-01.glb | CC0 1.0 |
| Wooden Table 02 | Dining area | https://image3d.io/models/files/wooden-table-02/wooden-table-02.glb | CC0 1.0 |
| Steel Frame Shelves 01 | Social lounge | https://image3d.io/models/files/steel-frame-shelves-01/steel-frame-shelves-01.glb | CC0 1.0 |
| Wooden Display Shelves 01 | Private suite | https://image3d.io/models/files/wooden-display-shelves-01/wooden-display-shelves-01.glb | CC0 1.0 |

## Runtime behavior

- GLTFLoader loads the models asynchronously.
- Imported meshes preserve their authored PBR materials.
- Shadows are enabled on imported mesh nodes.
- Imported object bounds are registered with the villa collision/interactable system after successful loading.
- Existing procedural furniture remains visible as a fallback if a remote asset fails to load.
- Runtime delivery depends on the asset host remaining reachable and allowing cross-origin GLB requests.

## Source and license evidence

Image3D furniture catalog: https://image3d.io/models/furniture/

The catalog identifies these models as Poly Haven assets and records CC0 1.0 source licensing. See the catalog's individual asset entries for creator/source details.
