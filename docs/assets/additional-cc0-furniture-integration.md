# Reality Villa — Additional CC0 Furniture Integration

Date: 2026-12-15  
Branch: `main`  
Runtime: Three.js GLTFLoader  
Scope: Add furniture and room props only. Existing walls, ceilings, chandeliers, switches, outlets, camera controls and room geometry are not modified.

## Added scene assets

The following eight distinct GLB models are loaded through Mint's official GLB download routes. The wooden sun lounger is instantiated twice, for nine new scene instances.

| Model | Zone | Model facts published by Mint | Source page | Runtime GLB |
|---|---|---:|---|---|
| Dining Table Set | Kitchen & Dining | 19,422 triangles; 1.6 MB | https://mint.gg/free-3d-models/dining-table-set | https://mint.gg/free-3d-models/download/dining-table-set |
| White Top Freezer Refrigerator | Kitchen | 19,952 triangles; 1.2 MB | https://mint.gg/free-3d-models/white-top-freezer-refrigerator | https://mint.gg/free-3d-models/download/white-top-freezer-refrigerator |
| King Size Bed | Master Suite | 18,572 triangles; 1.5 MB | https://mint.gg/free-3d-models/king-size-bed | https://mint.gg/free-3d-models/download/king-size-bed |
| Modern Freestanding Bathtub | Private Suite | 18,824 triangles; 1.1 MB | https://mint.gg/free-3d-models/modern-freestanding-bathtub | https://mint.gg/free-3d-models/download/modern-freestanding-bathtub |
| Pedestal Bathroom Sink | Private Suite | 18,670 triangles; 1.1 MB | https://mint.gg/free-3d-models/pedestal-bathroom-sink | https://mint.gg/free-3d-models/download/pedestal-bathroom-sink |
| Wooden Sun Lounger (two instances) | Pool Deck | 19,356 triangles; 1.6 MB each | https://mint.gg/free-3d-models/wooden-sun-lounger | https://mint.gg/free-3d-models/download/wooden-sun-lounger |
| Fiddle Leaf Fig in Pot | Main Living Room | 19,740 triangles; 2.4 MB | https://mint.gg/free-3d-models/fiddle-leaf-fig-in-pot | https://mint.gg/free-3d-models/download/fiddle-leaf-fig-in-pot |
| Areca Palm in White Planter | Social Lounge | 19,414 triangles; 3.8 MB | https://mint.gg/free-3d-models/areca-palm-in-white-planter | https://mint.gg/free-3d-models/download/areca-palm-in-white-planter |

## Licensing

Each individual Mint model page identifies the model as CC0 1.0 Universal and links to the CC0 deed. This permits reuse and modification, including commercial use, without attribution. The model pages are recorded above for provenance.

## Placement policy

The coordinates in `Villa3DViewer.tsx` are provisional zone placements only. They are not a final interior-design pass; users retain control of the final placement, rotation and scale using the existing furniture arrangement controls.

## Delivery and verification limits

- The models are loaded as real GLB assets by the existing `loadRealFurniture` / Three.js `GLTFLoader` path. No primitive or box fallback was added.
- The GLBs are hosted by Mint and are not vendored into this Git repository. Runtime availability therefore depends on Mint's download service.
- The official download endpoints returned GLB binary content during page retrieval. Cross-origin browser loading, actual visual fit and mobile GPU/memory performance still require a real GitHub Pages test on the target phone.
- No changes were made to the villa architecture, ceilings, walls, chandelier models, electrical switches or power outlets.
