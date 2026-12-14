# Main Living Room — CC0 Furniture Assets

The main living room now loads a coordinated set of real, static glTF 2.0 binary models (GLB). The files are hosted as single-file assets with embedded PBR textures; no separate texture folders or procedural furniture fallbacks are used.

| Asset | Scene placement (X, Y, Z) | Scene scale | Published file facts | Source |
|---|---:|---:|---|---|
| Beige Three-Seat Sofa | (0, 0, -160) | 100 | 19,572 triangles; 1.8 MB; 3 embedded textures; 1.9 × 0.86 × 0.859 m | https://mint.gg/free-3d-models/beige-three-seat-sofa |
| Marble Coffee Table | (0, 0, 75) | 100 | 4,044 triangles; 290 KB; 3 embedded textures; 1.3 × 0.491 × 1.3 m | https://mint.gg/free-3d-models/round-marble-coffee-table |
| Mid-Century Modern Armchair | (-205, 0, 45) | 55 | 18,642 triangles; 1.6 MB; 3 embedded textures; 1.61 × 1.9 × 1.77 m as delivered | https://mint.gg/free-3d-models/mid-century-modern-armchair |
| Mid-Century Modern Armchair (second position) | (250, 0, 10) | 55 | Same source GLB as the first armchair | https://mint.gg/free-3d-models/mid-century-modern-armchair |
| TV Stand Cabinet | (410, 0, -520) | 100 | 19,386 triangles; 1.3 MB; 3 embedded textures; 1.88 × 0.552 × 0.513 m | https://mint.gg/free-3d-models/tv-stand-cabinet |

## License

All listed source models are published under CC0 1.0 Universal. The source pages state that personal and commercial use, modification, and redistribution are permitted without attribution.

## Delivery and runtime checks

- The GLB endpoints were requested from a browser session using byte-range requests.
- Each endpoint returned HTTP 206 and `Content-Type: model/gltf-binary`.
- Each endpoint returned `Access-Control-Allow-Origin: *`, allowing browser GLTFLoader access from the GitHub Pages origin.
- Asset payload lengths reported by the range responses: sofa 1,796,676 bytes; armchair 1,613,904 bytes; marble table 290,080 bytes; TV stand 1,309,612 bytes.
- The GLBs are remotely hosted rather than vendored into this Git repository. The villa therefore depends on Mint's asset CDN remaining available.
- The models are static meshes; this asset addition does not create sitting animations, physics, or server-shared object state.
