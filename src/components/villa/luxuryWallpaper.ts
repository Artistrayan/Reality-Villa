import * as THREE from 'three';

export type LuxuryWallpaperVariant = 'imperialDamask' | 'palaceSilk';

export interface LuxuryWallpaperBundle {
  material: THREE.MeshPhysicalMaterial;
  textures: THREE.Texture[];
}

interface PaletteConfig {
  recessRgb: [number, number, number];
  midRgb: [number, number, number];
  crestRgb: [number, number, number];
  goldLightRgb: [number, number, number];
  goldDeepRgb: [number, number, number];
  sheenHex: number;
  normalStrength: number;
}

const PALETTES: Record<LuxuryWallpaperVariant, PaletteConfig> = {
  imperialDamask: {
    // Rich champagne-taupe velvet recess -> warm pearl-ivory raised silk -> 24K burnished gold foil
    recessRgb: [152, 134, 108],
    midRgb: [212, 194, 165],
    crestRgb: [246, 236, 214],
    goldLightRgb: [239, 206, 124],
    goldDeepRgb: [176, 134, 52],
    sheenHex: 0xfff1d6,
    normalStrength: 4.8,
  },
  palaceSilk: {
    // Warm pearl-mink silk recess -> luminous ivory-cream raised lotus motif -> champagne rose-gold foil
    recessRgb: [168, 152, 136],
    midRgb: [222, 209, 192],
    crestRgb: [249, 242, 230],
    goldLightRgb: [236, 198, 138],
    goldDeepRgb: [178, 136, 78],
    sheenHex: 0xfff5ea,
    normalStrength: 4.4,
  },
};

function drawDamaskUnit(
  hCtx: CanvasRenderingContext2D,
  gCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  variant: LuxuryWallpaperVariant
) {
  const drawSymMirrored = (
    ctx: CanvasRenderingContext2D,
    drawHalf: () => void
  ) => {
    for (const sx of [1, -1]) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sx, 1);
      drawHalf();
      ctx.restore();
    }
  };

  // 1. Sculpted outer ogee diamond medallion frame (embossed relief)
  const radGrad = hCtx.createRadialGradient(cx, cy, s * 0.04, cx, cy, s * 0.44);
  radGrad.addColorStop(0, 'rgba(255,255,255,0.92)');
  radGrad.addColorStop(0.55, 'rgba(215,215,215,0.75)');
  radGrad.addColorStop(1, 'rgba(130,130,130,0)');

  drawSymMirrored(hCtx, () => {
    hCtx.fillStyle = radGrad;
    hCtx.beginPath();
    hCtx.moveTo(0, -s * 0.42);
    hCtx.bezierCurveTo(s * 0.14, -s * 0.34, s * 0.28, -s * 0.2, s * 0.32, 0);
    hCtx.bezierCurveTo(s * 0.28, s * 0.2, s * 0.14, s * 0.34, 0, s * 0.42);
    hCtx.closePath();
    hCtx.fill();

    // Raised sculpted border ridge
    hCtx.strokeStyle = 'rgba(245,245,245,0.95)';
    hCtx.lineWidth = s * 0.022;
    hCtx.beginPath();
    hCtx.moveTo(0, -s * 0.38);
    hCtx.bezierCurveTo(s * 0.12, -s * 0.3, s * 0.24, -s * 0.16, s * 0.27, 0);
    hCtx.bezierCurveTo(s * 0.24, s * 0.16, s * 0.12, s * 0.3, 0, s * 0.38);
    hCtx.stroke();

    // Sweeping Baroque acanthus scroll arms
    hCtx.lineWidth = s * 0.028;
    hCtx.lineCap = 'round';
    hCtx.beginPath();
    hCtx.moveTo(s * 0.06, -s * 0.12);
    hCtx.bezierCurveTo(s * 0.24, -s * 0.26, s * 0.34, -s * 0.08, s * 0.22, s * 0.04);
    hCtx.bezierCurveTo(s * 0.34, s * 0.14, s * 0.2, s * 0.28, s * 0.05, s * 0.14);
    hCtx.stroke();

    // Secondary lower & upper scroll curls
    hCtx.lineWidth = s * 0.018;
    hCtx.beginPath();
    hCtx.moveTo(0, -s * 0.24);
    hCtx.bezierCurveTo(s * 0.12, -s * 0.26, s * 0.16, -s * 0.14, s * 0.08, -s * 0.08);
    hCtx.moveTo(0, s * 0.24);
    hCtx.bezierCurveTo(s * 0.12, s * 0.26, s * 0.16, s * 0.14, s * 0.08, s * 0.08);
    hCtx.stroke();
  });

  // 2. Central multi-petal royal lotus / rosette crest
  const petals = variant === 'imperialDamask' ? 8 : 12;
  for (let i = 0; i < petals; i++) {
    const angle = (i / petals) * Math.PI * 2;
    hCtx.save();
    hCtx.translate(cx, cy);
    hCtx.rotate(angle);
    hCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.96)' : 'rgba(228,228,228,0.88)';
    hCtx.beginPath();
    hCtx.moveTo(0, 0);
    hCtx.bezierCurveTo(s * 0.045, -s * 0.07, s * 0.032, -s * 0.16, 0, -s * 0.18);
    hCtx.bezierCurveTo(-s * 0.032, -s * 0.16, -s * 0.045, -s * 0.07, 0, 0);
    hCtx.fill();
    hCtx.restore();
  }

  // Raised center cabochon jewel
  const hubGrad = hCtx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.055);
  hubGrad.addColorStop(0, '#ffffff');
  hubGrad.addColorStop(0.7, '#d8d8d8');
  hubGrad.addColorStop(1, 'rgba(180,180,180,0)');
  hCtx.fillStyle = hubGrad;
  hCtx.beginPath();
  hCtx.arc(cx, cy, s * 0.055, 0, Math.PI * 2);
  hCtx.fill();

  // Finial fleur-de-lis tips top and bottom
  for (const dir of [-1, 1]) {
    hCtx.fillStyle = 'rgba(250,250,250,0.94)';
    hCtx.beginPath();
    hCtx.moveTo(cx, cy + dir * s * 0.45);
    hCtx.bezierCurveTo(cx + s * 0.04, cy + dir * s * 0.38, cx + s * 0.025, cy + dir * s * 0.31, cx, cy + dir * s * 0.28);
    hCtx.bezierCurveTo(cx - s * 0.025, cy + dir * s * 0.31, cx - s * 0.04, cy + dir * s * 0.38, cx, cy + dir * s * 0.45);
    hCtx.fill();
  }

  // 3. 24K Gold-leaf filigree outlines & beaded ornament peaks
  drawSymMirrored(gCtx, () => {
    gCtx.strokeStyle = 'rgba(255,255,255,0.95)';
    gCtx.lineWidth = s * 0.0085;
    gCtx.beginPath();
    gCtx.moveTo(0, -s * 0.385);
    gCtx.bezierCurveTo(s * 0.125, -s * 0.305, s * 0.245, -s * 0.165, s * 0.275, 0);
    gCtx.bezierCurveTo(s * 0.245, s * 0.165, s * 0.125, s * 0.305, 0, s * 0.385);
    gCtx.stroke();

    // Inner delicate gold filigree line
    gCtx.lineWidth = s * 0.0055;
    gCtx.strokeStyle = 'rgba(225,225,225,0.85)';
    gCtx.beginPath();
    gCtx.moveTo(0, -s * 0.34);
    gCtx.bezierCurveTo(s * 0.095, -s * 0.265, s * 0.195, -s * 0.135, s * 0.22, 0);
    gCtx.bezierCurveTo(s * 0.195, s * 0.135, s * 0.095, s * 0.265, 0, s * 0.34);
    gCtx.stroke();

    // Scroll gold accent veins
    gCtx.lineWidth = s * 0.007;
    gCtx.strokeStyle = 'rgba(255,255,255,0.92)';
    gCtx.beginPath();
    gCtx.moveTo(s * 0.06, -s * 0.12);
    gCtx.bezierCurveTo(s * 0.24, -s * 0.26, s * 0.34, -s * 0.08, s * 0.22, s * 0.04);
    gCtx.bezierCurveTo(s * 0.34, s * 0.14, s * 0.2, s * 0.28, s * 0.05, s * 0.14);
    gCtx.stroke();
  });

  // Gold center ring & petal veins
  gCtx.strokeStyle = 'rgba(255,255,255,0.96)';
  gCtx.lineWidth = s * 0.007;
  gCtx.beginPath();
  gCtx.arc(cx, cy, s * 0.048, 0, Math.PI * 2);
  gCtx.stroke();

  for (let i = 0; i < petals; i++) {
    const angle = (i / petals) * Math.PI * 2;
    gCtx.save();
    gCtx.translate(cx, cy);
    gCtx.rotate(angle);
    gCtx.strokeStyle = 'rgba(235,235,235,0.82)';
    gCtx.lineWidth = s * 0.0045;
    gCtx.beginPath();
    gCtx.moveTo(0, -s * 0.052);
    gCtx.lineTo(0, -s * 0.155);
    gCtx.stroke();
    gCtx.restore();
  }

  // Pearl bead filigree dots along outer crest
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const rx = cx + Math.cos(angle) * s * 0.21;
    const ry = cy + Math.sin(angle) * s * 0.29;
    hCtx.fillStyle = 'rgba(255,255,255,0.95)';
    hCtx.beginPath();
    hCtx.arc(rx, ry, s * 0.009, 0, Math.PI * 2);
    hCtx.fill();
    gCtx.fillStyle = 'rgba(255,255,255,0.9)';
    gCtx.beginPath();
    gCtx.arc(rx, ry, s * 0.007, 0, Math.PI * 2);
    gCtx.fill();
  }
}

export function createLuxuryWallpaperMaterial(
  variant: LuxuryWallpaperVariant,
  maxAnisotropy = 4
): LuxuryWallpaperBundle {
  const size = 512;
  const palette = PALETTES[variant];

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hCtx = heightCanvas.getContext('2d')!;

  const goldCanvas = document.createElement('canvas');
  goldCanvas.width = size;
  goldCanvas.height = size;
  const gCtx = goldCanvas.getContext('2d')!;

  // Base recessed velvet ground + fine vertical silk-jacquard ribs
  hCtx.fillStyle = '#343434';
  hCtx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 4) {
    const wave = 46 + Math.round(Math.sin((x / size) * Math.PI * 16) * 14);
    hCtx.fillStyle = `rgb(${wave},${wave},${wave})`;
    hCtx.fillRect(x, 0, 2, size);
  }
  for (let y = 0; y < size; y += 6) {
    hCtx.fillStyle = 'rgba(255,255,255,0.06)';
    hCtx.fillRect(0, y, size, 1);
  }

  gCtx.fillStyle = '#000000';
  gCtx.fillRect(0, 0, size, size);

  // Seamless half-drop Baroque damask lattice (center + 4 wrapped corners)
  const centers: Array<[number, number]> = [
    [size * 0.5, size * 0.5],
    [0, 0],
    [size, 0],
    [0, size],
    [size, size],
  ];
  for (const [cx, cy] of centers) {
    drawDamaskUnit(hCtx, gCtx, cx, cy, size * 0.56, variant);
  }

  // Interconnecting diamond lattice ribbons
  hCtx.strokeStyle = 'rgba(195,195,195,0.55)';
  hCtx.lineWidth = 4;
  gCtx.strokeStyle = 'rgba(205,205,205,0.75)';
  gCtx.lineWidth = 1.8;
  for (const ctx of [hCtx, gCtx]) {
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size * 0.5, 0);
    ctx.lineTo(size, size * 0.5);
    ctx.lineTo(size * 0.5, size);
    ctx.closePath();
    ctx.stroke();
  }

  const hData = hCtx.getImageData(0, 0, size, size).data;
  const gData = gCtx.getImageData(0, 0, size, size).data;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = size;
  metalCanvas.height = size;
  const mCtx = metalCanvas.getContext('2d')!;
  const mImg = mCtx.createImageData(size, size);

  const heightBuf = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    heightBuf[i] = hData[i * 4] / 255;
  }

  const strength = palette.normalStrength;
  for (let y = 0; y < size; y++) {
    const yU = (y - 1 + size) % size;
    const yD = (y + 1) % size;
    const rowOff = y * size;

    for (let x = 0; x < size; x++) {
      const idx = rowOff + x;
      const p4 = idx * 4;

      const xL = (x - 1 + size) % size;
      const xR = (x + 1) % size;

      const h = heightBuf[idx];
      const hL = heightBuf[rowOff + xL];
      const hR = heightBuf[rowOff + xR];
      const hU = heightBuf[yU * size + x];
      const hD = heightBuf[yD * size + x];

      const goldMask = gData[p4] / 255;

      // Tangent-space normal (flipY=true CanvasTexture -> +dy slopes toward +V top)
      const nx = -(hR - hL) * strength;
      const ny = (hD - hU) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nImg.data[p4] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      nImg.data[p4 + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      nImg.data[p4 + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      nImg.data[p4 + 3] = 255;

      // Albedo: recessed dark velvet -> mid silk -> luminous raised crest -> 24K gold foil
      const t = Math.min(1, Math.max(0, (h - 0.16) / 0.84));
      let r: number;
      let g: number;
      let b: number;
      if (t < 0.48) {
        const k = t / 0.48;
        r = palette.recessRgb[0] + (palette.midRgb[0] - palette.recessRgb[0]) * k;
        g = palette.recessRgb[1] + (palette.midRgb[1] - palette.recessRgb[1]) * k;
        b = palette.recessRgb[2] + (palette.midRgb[2] - palette.recessRgb[2]) * k;
      } else {
        const k = (t - 0.48) / 0.52;
        r = palette.midRgb[0] + (palette.crestRgb[0] - palette.midRgb[0]) * k;
        g = palette.midRgb[1] + (palette.crestRgb[1] - palette.midRgb[1]) * k;
        b = palette.midRgb[2] + (palette.crestRgb[2] - palette.midRgb[2]) * k;
      }

      if (goldMask > 0.02) {
        const gr = palette.goldDeepRgb[0] + (palette.goldLightRgb[0] - palette.goldDeepRgb[0]) * h;
        const gg = palette.goldDeepRgb[1] + (palette.goldLightRgb[1] - palette.goldDeepRgb[1]) * h;
        const gb = palette.goldDeepRgb[2] + (palette.goldLightRgb[2] - palette.goldDeepRgb[2]) * h;
        r = r * (1 - goldMask) + gr * goldMask;
        g = g * (1 - goldMask) + gg * goldMask;
        b = b * (1 - goldMask) + gb * goldMask;
      }

      aImg.data[p4] = Math.min(255, Math.max(0, Math.round(r)));
      aImg.data[p4 + 1] = Math.min(255, Math.max(0, Math.round(g)));
      aImg.data[p4 + 2] = Math.min(255, Math.max(0, Math.round(b)));
      aImg.data[p4 + 3] = 255;

      // Roughness: velvet troughs (~0.88) -> satin relief (~0.52) -> burnished gold (~0.22)
      const silkRough = 0.88 - t * 0.36;
      const finalRough = silkRough * (1 - goldMask) + 0.22 * goldMask;
      const roughByte = Math.round(finalRough * 255);
      rImg.data[p4] = roughByte;
      rImg.data[p4 + 1] = roughByte;
      rImg.data[p4 + 2] = roughByte;
      rImg.data[p4 + 3] = 255;

      // Metalness: 0 on velvet/silk, up to 0.86 on 24K gold leaf inlay
      const metalByte = Math.round(goldMask * 0.86 * 255);
      mImg.data[p4] = metalByte;
      mImg.data[p4 + 1] = metalByte;
      mImg.data[p4 + 2] = metalByte;
      mImg.data[p4 + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);

  const configureTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.min(maxAnisotropy, 4);
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  };

  const map = configureTex(albedoCanvas, true);
  const normalMap = configureTex(normalCanvas, false);
  const roughnessMap = configureTex(roughCanvas, false);
  const metalnessMap = configureTex(metalCanvas, false);

  const material = new THREE.MeshPhysicalMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(2.35, 2.35),
    roughnessMap,
    roughness: 1.0,
    metalnessMap,
    metalness: 1.0,
    sheen: 0.55,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(palette.sheenHex),
    envMapIntensity: 1.15,
  });

  return {
    material,
    textures: [map, normalMap, roughnessMap, metalnessMap],
  };
}

/**
 * Scales BoxGeometry UVs proportionally to physical wall dimensions (in cm)
 * so embossed wallpaper patterns render at a uniform, distortion-free architectural scale
 * across every wall in the villa.
 */
export function applyWorldWallpaperUVs(
  geom: THREE.BoxGeometry,
  w: number,
  h: number,
  d: number,
  tileCm = 92
) {
  const uv = geom.attributes.uv;
  if (!uv) return;

  // Three.js BoxGeometry vertex layout (4 vertices per face):
  // 0..3: +X (d x h), 4..7: -X (d x h), 8..11: +Y (w x d), 12..15: -Y (w x d), 16..19: +Z (w x h), 20..23: -Z (w x h)
  const faceDims: Array<[number, number]> = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];

  for (let face = 0; face < 6; face++) {
    const [fw, fh] = faceDims[face];
    const repU = Math.max(0.25, fw / tileCm);
    const repV = Math.max(0.25, fh / tileCm);
    const base = face * 4;
    for (let i = 0; i < 4; i++) {
      const idx = base + i;
      uv.setXY(idx, uv.getX(idx) * repU, uv.getY(idx) * repV);
    }
  }
  uv.needsUpdate = true;
}
