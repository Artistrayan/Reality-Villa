import * as THREE from 'three';

export interface PoolSystemHandle {
  waterNormalMap: THREE.CanvasTexture;
  mosaicTextures: THREE.Texture[];
  poolLights: THREE.PointLight[];
  poolWaterMesh: THREE.Mesh;
  poolCopingBoxes: THREE.Box3[];
  updateWater: (elapsed: number, isNight: boolean) => void;
  dispose: () => void;
}

export const POOL_BOUNDS = {
  minX: 1080,
  maxX: 1880,
  minZ: -450,
  maxZ: 650,
  depth: 160,
} as const;

function createMosaicTileTextures(maxAnisotropy: number) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#0c4a6e';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#555555';
  bCtx.fillRect(0, 0, size, size);

  const tiles = 16;
  const step = size / tiles;
  const palette = ['#0284c7', '#0ea5e9', '#0369a1', '#38bdf8', '#0891b2', '#0e7490'];

  for (let row = 0; row < tiles; row++) {
    for (let col = 0; col < tiles; col++) {
      const idx = (row * 17 + col * 31) % palette.length;
      cCtx.fillStyle = palette[idx];
      cCtx.fillRect(col * step + 2, row * step + 2, step - 4, step - 4);
      // subtle glassy specular highlight inside each mosaic tile
      cCtx.fillStyle = 'rgba(255,255,255,0.16)';
      cCtx.fillRect(col * step + 3, row * step + 3, step - 6, 4);

      bCtx.fillStyle = '#e5e5e5';
      bCtx.fillRect(col * step + 2, row * step + 2, step - 4, step - 4);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 11);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(maxAnisotropy, 4);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(8, 11);
  bumpMap.anisotropy = Math.min(maxAnisotropy, 4);

  return { map, bumpMap };
}

function createWaterNormalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const wave =
        Math.sin(u * 4 + v * 2) * 0.35 +
        Math.cos(u * 3 - v * 5) * 0.3 +
        Math.sin(u * 7 + v * 6) * 0.2 +
        Math.cos(u * 9 - v * 4) * 0.15;
      heights[y * size + x] = wave;
    }
  }

  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    const yU = (y - 1 + size) % size;
    const yD = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xL = (x - 1 + size) % size;
      const xR = (x + 1) % size;
      const dx = (heights[y * size + xR] - heights[y * size + xL]) * strength;
      const dy = (heights[yD * size + x] - heights[yU * size + x]) * strength;
      const nx = -dx;
      const ny = dy;
      const nz = 1;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      const p4 = (y * size + x) * 4;
      img.data[p4] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      img.data[p4 + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      img.data[p4 + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      img.data[p4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 7);
  tex.anisotropy = Math.min(maxAnisotropy, 4);
  tex.needsUpdate = true;
  return tex;
}

export function buildRealSwimmingPool(
  villaGroup: THREE.Group,
  scene: THREE.Scene,
  travertineMat: THREE.Material,
  maxAnisotropy: number
): PoolSystemHandle {
  const { minX, maxX, minZ, maxZ, depth } = POOL_BOUNDS;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const width = maxX - minX;   // 800 cm
  const length = maxZ - minZ;  // 1100 cm

  const poolGroup = new THREE.Group();
  poolGroup.name = 'RealLuxurySwimmingPool';
  villaGroup.add(poolGroup);

  const poolCopingBoxes: THREE.Box3[] = [];
  const addPoolPart = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collidable = false
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    poolGroup.add(mesh);
    if (collidable) {
      poolCopingBoxes.push(new THREE.Box3().setFromObject(mesh));
    }
    return mesh;
  };

  // 1. Surround Travertine Pool Deck Slabs with REAL OPEN CUTOUT for the pool basin
  // Ground top at y = 0 (thickness 22cm -> center y = -11)
  // West deck strip (from villa glass wall x=600 to pool west edge x=1080)
  addPoolPart(840, -11, 0, 480, 22, 3000, travertineMat);
  // East sun-lounger deck strip (x=1880..2300)
  addPoolPart(2090, -11, 0, 420, 22, 3000, travertineMat);
  // North deck strip above pool (x=1080..1880, z=-1500..-450)
  addPoolPart(cx, -11, -975, width, 22, 1050, travertineMat);
  // South deck strip below pool (x=1080..1880, z=650..1500)
  addPoolPart(cx, -11, 1075, width, 22, 850, travertineMat);

  // 2. Mosaic Ceramic Pool Basin (Floor + 4 Vertical Basin Walls)
  const { map: mosaicMap, bumpMap: mosaicBump } = createMosaicTileTextures(maxAnisotropy);
  const mosaicMat = new THREE.MeshStandardMaterial({
    map: mosaicMap,
    bumpMap: mosaicBump,
    bumpScale: 1.4,
    roughness: 0.24,
    metalness: 0.08,
  });

  // Pool bottom slab (y = -160 top face)
  addPoolPart(cx, -depth - 10, cz, width + 32, 20, length + 32, mosaicMat);
  // 4 tiled basin walls (collidable below deck so player cannot clip into walls when wading)
  addPoolPart(minX - 10, -depth * 0.5, cz, 20, depth, length, mosaicMat, true);
  addPoolPart(maxX + 10, -depth * 0.5, cz, 20, depth, length, mosaicMat, true);
  addPoolPart(cx, -depth * 0.5, minZ - 10, width + 40, depth, 20, mosaicMat, true);
  addPoolPart(cx, -depth * 0.5, maxZ + 10, width + 40, depth, 20, mosaicMat, true);

  // 3. Underwater Roman Entry Steps (North-West corner descending smoothly into water)
  for (let stepIdx = 0; stepIdx < 5; stepIdx++) {
    const stepTopY = -25 - stepIdx * 28;
    const stepH = depth + stepTopY;
    const stepZ = minZ + 32 + stepIdx * 48;
    addPoolPart(minX + 150, -depth + stepH * 0.5, stepZ, 280, stepH, 48, mosaicMat);
  }

  // 4. Travertine Stone Bullnose Coping Rim + Overflow Drain Channel
  const copingMat = new THREE.MeshStandardMaterial({ color: 0xe6ddd0, roughness: 0.35 });
  const grateMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.55 });
  const copingW = 34;
  // Coping around 4 edges (y = 0..6)
  addPoolPart(minX - copingW / 2, 3, cz, copingW, 6, length + copingW * 2, copingMat);
  addPoolPart(maxX + copingW / 2, 3, cz, copingW, 6, length + copingW * 2, copingMat);
  addPoolPart(cx, 3, minZ - copingW / 2, width, 6, copingW, copingMat);
  addPoolPart(cx, 3, maxZ + copingW / 2, width, 6, copingW, copingMat);
  // Perimeter skimmer drain slot outside coping
  addPoolPart(minX - copingW - 8, 0.5, cz, 12, 2, length + copingW * 2 + 24, grateMat);
  addPoolPart(maxX + copingW + 8, 0.5, cz, 12, 2, length + copingW * 2 + 24, grateMat);
  addPoolPart(cx, 0.5, minZ - copingW - 8, width + copingW * 2, 2, 12, grateMat);
  addPoolPart(cx, 0.5, maxZ + copingW + 8, width + copingW * 2, 2, 12, grateMat);

  // 5. Curved Stainless Steel Pool Ladder on East Coping Edge
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.94, roughness: 0.14 });
  const ladderZOffsets = [320, 376];
  for (const lz of ladderZOffsets) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(maxX + 24, 2, lz),
      new THREE.Vector3(maxX + 24, 58, lz),
      new THREE.Vector3(maxX - 18, 72, lz),
      new THREE.Vector3(maxX - 24, 34, lz),
      new THREE.Vector3(maxX - 24, -125, lz),
    ]);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 2.4, 12, false), chromeMat);
    rail.castShadow = true;
    poolGroup.add(rail);
  }
  for (let r = 0; r < 4; r++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(6, 2.5, 56), chromeMat);
    rung.position.set(maxX - 24, -22 - r * 30, 348);
    poolGroup.add(rung);
  }

  // 6. Underwater LED Pool Luminaires & Real PointLights
  const ledGlowMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const poolLights: THREE.PointLight[] = [];
  const lightZs = [-220, 120, 460];
  for (const lz of lightZs) {
    for (const sideX of [minX + 3, maxX - 3]) {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 4, 20), chromeMat);
      bezel.rotation.z = Math.PI / 2;
      bezel.position.set(sideX, -68, lz);
      poolGroup.add(bezel);

      const lens = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 5, 20), ledGlowMat);
      lens.rotation.z = Math.PI / 2;
      lens.position.set(sideX, -68, lz);
      poolGroup.add(lens);
    }

    const pt = new THREE.PointLight(0x22d3ee, 1.5, 850, 0);
    pt.position.set(cx, -50, lz);
    scene.add(pt);
    poolLights.push(pt);
  }

  // 7. Animated Rippling Translucent Water Surface (y = -12 cm)
  const waterNormalMap = createWaterNormalTexture(maxAnisotropy);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5c6,
    emissive: 0x044e63,
    emissiveIntensity: 0.22,
    roughness: 0.08,
    metalness: 0.05,
    normalMap: waterNormalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.76,
    side: THREE.DoubleSide,
  });

  const waterGeom = new THREE.PlaneGeometry(width - 4, length - 4, 1, 1);
  const poolWaterMesh = new THREE.Mesh(waterGeom, waterMat);
  poolWaterMesh.rotation.x = -Math.PI / 2;
  poolWaterMesh.position.set(cx, -12, cz);
  poolWaterMesh.receiveShadow = true;
  poolGroup.add(poolWaterMesh);

  return {
    waterNormalMap,
    mosaicTextures: [mosaicMap, mosaicBump],
    poolLights,
    poolWaterMesh,
    poolCopingBoxes,
    updateWater(elapsed: number, isNight: boolean) {
      waterNormalMap.offset.x = elapsed * 0.032;
      waterNormalMap.offset.y = elapsed * 0.022;
      waterMat.emissiveIntensity = isNight ? 0.52 : 0.16;
      ledGlowMat.emissiveIntensity = isNight ? 2.4 : 0.85;
      for (const light of poolLights) {
        light.intensity = isNight ? 2.2 : 0.55;
      }
    },
    dispose() {
      waterNormalMap.dispose();
      mosaicMap.dispose();
      mosaicBump.dispose();
      mosaicMat.dispose();
      copingMat.dispose();
      grateMat.dispose();
      chromeMat.dispose();
      ledGlowMat.dispose();
      waterMat.dispose();
    },
  };
}
