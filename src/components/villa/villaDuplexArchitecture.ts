import * as THREE from 'three';
import { applyWorldWallpaperUVs } from './luxuryWallpaper.ts';

export interface WallOpeningSpec {
  center: number;
  width: number;
  height: number;
  yBottom?: number;
  isGlassWindow?: boolean;
  doorId?: string;
}

export interface DoorOpeningRecord {
  id: string;
  name: string;
  axis: 'x' | 'z';
  fixedCoord: number;
  center: number;
  yBase: number;
  width: number;
  height: number;
  doorStyle: 'woodenSingle' | 'woodenDouble' | 'slidingGlass';
}

export const STAIRCASE_BOUNDS = {
  minX: -1240,
  maxX: -560,
  minZ: -450,
  maxZ: -210,
  cutMinX: -1300,
  cutMaxX: -560,
  cutMinZ: -470,
  cutMaxZ: -190,
  upperY: 380,
} as const;

export function getVillaFloorElevation(x: number, z: number, currentY: number): number {
  const { minX, maxX, minZ, maxZ, upperY } = STAIRCASE_BOUNDS;

  // Grand Duplex Staircase slope (walkable seamlessly between y=0 and y=380)
  if (z >= minZ && z <= maxZ && x >= minX - 24 && x <= maxX + 24) {
    const t = THREE.MathUtils.clamp((x - minX) / (maxX - minX), 0, 1);
    return t * upperY;
  }

  // Upper floor slab footprint (keep player at y=380 if already upstairs and outside stairwell hole)
  if (currentY >= 190 && x >= -1400 && x <= 600 && z >= -1500 && z <= 1500) {
    return upperY;
  }

  return 0;
}

export function getVillaZoneName(x: number, y: number, z: number): string {
  if (y >= 220) {
    if (x >= -240) {
      return z < 0
        ? '10. Upper Suite 3 & Bath (Pool View)'
        : '11. Upper Suite 4 & Bath (Garden View)';
    }
    if (x < -480) {
      if (z < -540) return '8. Upper Master Suite 1 & Bath';
      if (z >= 420) return '9. Upper West Suite 2 & Bath';
      return '7. Upper Atrium Lounge & Staircase';
    }
    return '7. Upper Floor Gallery Hallway';
  }

  if (x >= 600) {
    return z < -550 ? '6. Outdoor Garden & Sun Deck' : '6. Real Swimming Pool & Terrace';
  }
  if (x < -400) {
    if (z <= -550) return '5. Home Gym & Fitness Center';
    if (z >= 550) {
      return x < -920 && z >= 1120
        ? '4. Ground Guest Bathroom (Iranian & Western)'
        : '4. Social & Conversation Lounge';
    }
    return '1. Grand Entrance & Duplex Staircase';
  }
  return z >= 550 ? '3. Open Kitchen & Formal Dining' : '2. Main Luxury Living Salon';
}

export function createIranianSquatToilet(
  name: string,
  position: [number, number, number],
  rotationY: number
): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(...position);
  group.rotation.y = rotationY;

  const porcelainMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.1,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.05,
    transparent: true,
    opacity: 0.8,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.94,
    roughness: 0.14,
  });

  // 1. Beveled ceramic floor surround slab (64 x 54 x 6 cm)
  const rimShape = new THREE.Shape();
  const rw = 29;
  const rd = 33;
  const rad = 7;
  rimShape.moveTo(-rw + rad, -rd);
  rimShape.lineTo(rw - rad, -rd);
  rimShape.quadraticCurveTo(rw, -rd, rw, -rd + rad);
  rimShape.lineTo(rw, rd - rad);
  rimShape.quadraticCurveTo(rw, rd, rw - rad, rd);
  rimShape.lineTo(-rw + rad, rd);
  rimShape.quadraticCurveTo(-rw, rd, -rw, rd - rad);
  rimShape.lineTo(-rw, -rd + rad);
  rimShape.quadraticCurveTo(-rw, -rd, -rw + rad, -rd);

  const bowlHole = new THREE.Path();
  bowlHole.absellipse(0, -2, 12, 20, 0, Math.PI * 2, true, 0);
  rimShape.holes.push(bowlHole);

  const slabGeo = new THREE.ExtrudeGeometry(rimShape, {
    depth: 5.5,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 1.2,
    bevelThickness: 1.2,
  });
  slabGeo.rotateX(-Math.PI / 2);
  const slabMesh = new THREE.Mesh(slabGeo, porcelainMat);
  slabMesh.position.y = 1.2;
  slabMesh.castShadow = true;
  slabMesh.receiveShadow = true;
  group.add(slabMesh);

  // 2. Sculpted recessed porcelain basin (LatheGeometry elliptical bowl)
  const pts = [
    new THREE.Vector2(0.1, 0),
    new THREE.Vector2(4.5, 0.5),
    new THREE.Vector2(8.5, 2.2),
    new THREE.Vector2(11.8, 5.2),
    new THREE.Vector2(12.6, 6.2),
  ];
  const bowlGeo = new THREE.LatheGeometry(pts, 28);
  bowlGeo.scale(1.0, 1.0, 1.66);
  const bowlMesh = new THREE.Mesh(bowlGeo, porcelainMat);
  bowlMesh.position.set(0, 0.5, -2);
  bowlMesh.receiveShadow = true;
  group.add(bowlMesh);

  // 3. Glazed ceramic trap water seal
  const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(4.6, 20), waterMat);
  waterDisc.rotation.x = -Math.PI / 2;
  waterDisc.position.set(0, 1.4, -8);
  group.add(waterDisc);

  // 4. Twin raised anti-slip ribbed porcelain footrests
  for (const sx of [-1, 1]) {
    const padShape = new THREE.Shape();
    padShape.moveTo(-4.5, -13);
    padShape.quadraticCurveTo(0, -15, 4.5, -13);
    padShape.lineTo(5.2, 12);
    padShape.quadraticCurveTo(0, 14.5, -5.2, 12);
    padShape.closePath();

    const padGeo = new THREE.ExtrudeGeometry(padShape, {
      depth: 1.4,
      bevelEnabled: true,
      bevelSize: 0.5,
      bevelThickness: 0.5,
      bevelSegments: 2,
    });
    padGeo.rotateX(-Math.PI / 2);
    const pad = new THREE.Mesh(padGeo, porcelainMat);
    pad.position.set(sx * 18.5, 6.8, 2);
    pad.rotation.y = sx * -0.09;
    pad.castShadow = true;
    group.add(pad);
  }

  // 5. Rear porcelain splash hood & chrome flush riser + valve
  const hoodGeo = new THREE.CylinderGeometry(8, 10, 6.5, 20, 1, false, -Math.PI * 0.5, Math.PI);
  const hood = new THREE.Mesh(hoodGeo, porcelainMat);
  hood.rotation.y = Math.PI;
  hood.position.set(0, 9.5, -24);
  group.add(hood);

  const flushCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 8, -28),
    new THREE.Vector3(0, 92, -28),
    new THREE.Vector3(0, 96, -34),
  ]);
  const flushPipe = new THREE.Mesh(new THREE.TubeGeometry(flushCurve, 16, 1.4, 10, false), chromeMat);
  group.add(flushPipe);

  // Chrome bidet / health faucet hose mounted beside rear wall
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(24, 48, -33),
    new THREE.Vector3(25, 32, -29),
    new THREE.Vector3(23, 22, -25),
    new THREE.Vector3(22, 34, -27),
  ]);
  const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 16, 0.7, 8, false), chromeMat);
  group.add(hose);

  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.8, 7, 10), chromeMat);
  nozzle.position.set(22, 37, -27);
  nozzle.rotation.x = 0.25;
  group.add(nozzle);

  return group;
}

export interface DuplexArchitectureBuildContext {
  villaGroup: THREE.Group;
  wallBoxes: THREE.Box3[];
  parquetMat: THREE.Material;
  lawnMat: THREE.Material;
  travertineMat: THREE.Material;
  ceramicMat: THREE.Material;
  stuccoMat: THREE.Material;
  stuccoTrimMat: THREE.Material;
  goldLeafMat: THREE.Material;
  coveGlowMat: THREE.Material;
  walnutMat: THREE.Material;
  darkBronzeMat: THREE.Material;
  glassMat: THREE.Material;
  imperialDamaskMat: THREE.Material;
  palaceSilkMat: THREE.Material;
}

export function buildDuplexVillaArchitecture(ctx: DuplexArchitectureBuildContext): DoorOpeningRecord[] {
  const {
    villaGroup,
    wallBoxes,
    parquetMat,
    lawnMat,
    travertineMat,
    ceramicMat,
    stuccoMat,
    stuccoTrimMat,
    goldLeafMat,
    coveGlowMat,
    walnutMat,
    darkBronzeMat,
    glassMat,
    imperialDamaskMat,
    palaceSilkMat,
  } = ctx;

  const doorOpenings: DoorOpeningRecord[] = [];

  const addBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    isCollidable = true,
    useWallpaperUV = false
  ) => {
    const geom = new THREE.BoxGeometry(w, h, d);
    if (useWallpaperUV) {
      applyWorldWallpaperUVs(geom, w, h, d, 92);
    }
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    villaGroup.add(mesh);
    if (isCollidable) {
      wallBoxes.push(new THREE.Box3().setFromObject(mesh));
    }
    return mesh;
  };

  const addDetailBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material
  ) => addBox(x, y, z, w, h, d, mat, false);

  /**
   * Builds a completely continuous wall along axis 'x' or 'z' with exact cut openings,
   * full wall lintels above doorways, window sills/glass panes, and architectural door frames.
   */
  const addWallWithOpenings = (
    axis: 'x' | 'z',
    fixedCoord: number,
    start: number,
    end: number,
    yBase: number,
    wallHeight: number,
    thickness: number,
    mat: THREE.Material,
    openings: WallOpeningSpec[] = [],
    useWallpaperUV = false,
    doorStyleById: Record<string, { name: string; style: 'woodenSingle' | 'woodenDouble' | 'slidingGlass' }> = {}
  ) => {
    const sorted = [...openings].sort((a, b) => a.center - b.center);
    let cursor = start;

    const placeSegment = (segStart: number, segEnd: number, yLow: number, yHigh: number, segMat: THREE.Material, collidable = true, wallpaperUV = useWallpaperUV) => {
      const len = segEnd - segStart;
      const h = yHigh - yLow;
      if (len <= 0.5 || h <= 0.5) return;
      const mid = (segStart + segEnd) * 0.5;
      const cy = yBase + (yLow + yHigh) * 0.5;
      if (axis === 'x') {
        addBox(mid, cy, fixedCoord, len, h, thickness, segMat, collidable, wallpaperUV);
      } else {
        addBox(fixedCoord, cy, mid, thickness, h, len, segMat, collidable, wallpaperUV);
      }
    };

    for (const op of sorted) {
      const opStart = op.center - op.width * 0.5;
      const opEnd = op.center + op.width * 0.5;
      const opBottom = op.yBottom ?? 0;
      const opTop = opBottom + op.height;

      if (opStart > cursor) {
        placeSegment(cursor, opStart, 0, wallHeight, mat);
      }
      if (opBottom > 0) {
        placeSegment(opStart, opEnd, 0, opBottom, mat);
      }
      if (opTop < wallHeight) {
        placeSegment(opStart, opEnd, opTop, wallHeight, mat);
      }

      if (op.isGlassWindow) {
        // Tempered architectural window glass + bronze mullions (collidable so player never exits window)
        const mid = op.center;
        const cy = yBase + opBottom + op.height * 0.5;
        if (axis === 'x') {
          addBox(mid, cy, fixedCoord, op.width, op.height, 4, glassMat, true);
          addDetailBox(mid, yBase + opBottom + 3, fixedCoord, op.width, 6, thickness + 4, darkBronzeMat);
          addDetailBox(mid, yBase + opTop - 3, fixedCoord, op.width, 6, thickness + 4, darkBronzeMat);
          addDetailBox(opStart + 3, cy, fixedCoord, 6, op.height, thickness + 4, darkBronzeMat);
          addDetailBox(opEnd - 3, cy, fixedCoord, 6, op.height, thickness + 4, darkBronzeMat);
        } else {
          addBox(fixedCoord, cy, mid, 4, op.height, op.width, glassMat, true);
          addDetailBox(fixedCoord, yBase + opBottom + 3, mid, thickness + 4, 6, op.width, darkBronzeMat);
          addDetailBox(fixedCoord, yBase + opTop - 3, mid, thickness + 4, 6, op.width, darkBronzeMat);
          addDetailBox(fixedCoord, cy, opStart + 3, thickness + 4, op.height, 6, darkBronzeMat);
          addDetailBox(fixedCoord, cy, opEnd - 3, thickness + 4, op.height, 6, darkBronzeMat);
        }
      } else if (op.doorId) {
        // Carved architectural walnut & bronze doorway frame (چهارچوب در)
        const frameT = 6;
        const frameD = thickness + 6;
        const cy = yBase + op.height * 0.5;
        if (axis === 'x') {
          addDetailBox(opStart + frameT / 2, cy, fixedCoord, frameT, op.height, frameD, walnutMat);
          addDetailBox(opEnd - frameT / 2, cy, fixedCoord, frameT, op.height, frameD, walnutMat);
          addDetailBox(op.center, yBase + op.height - frameT / 2, fixedCoord, op.width, frameT, frameD, walnutMat);
        } else {
          addDetailBox(fixedCoord, cy, opStart + frameT / 2, frameD, op.height, frameT, walnutMat);
          addDetailBox(fixedCoord, cy, opEnd - frameT / 2, frameD, op.height, frameT, walnutMat);
          addDetailBox(fixedCoord, yBase + op.height - frameT / 2, op.center, frameD, frameT, op.width, walnutMat);
        }

        const meta = doorStyleById[op.doorId];
        if (meta) {
          doorOpenings.push({
            id: op.doorId,
            name: meta.name,
            axis,
            fixedCoord,
            center: op.center,
            yBase,
            width: op.width - frameT * 2,
            height: op.height - frameT,
            doorStyle: meta.style,
          });
        }
      }

      cursor = Math.max(cursor, opEnd);
    }

    if (cursor < end) {
      placeSegment(cursor, end, 0, wallHeight, mat);
    }
  };

  // =========================================================================
  // 1. FLOOR SLABS & LANDSCAPED PERIMETER GROUND (Pool Cutout Preserved!)
  // =========================================================================
  // Ground Floor Interior Parquet (X: -1400..600, Z: -1500..1500, top at y = 0)
  addBox(-400, -10, 0, 2000, 20, 3000, parquetMat, false);

  // West Entrance Travertine Porch & Walkway (leads from perimeter gate to Grand Front Door)
  addBox(-1575, -10, 0, 350, 20, 440, travertineMat, false);
  // West Entrance Flanking Garden Lawns
  addBox(-1575, -12, -985, 350, 20, 1530, lawnMat, false);
  addBox(-1575, -12, 985, 350, 20, 1530, lawnMat, false);

  // Outer Landscaped Garden Lawn Strips (around Pool Travertine Deck X: 600..2300, Z: -1500..1500)
  addBox(2540, -12, 0, 520, 20, 3500, lawnMat, false);     // East lush lawn
  addBox(1450, -12, -1635, 1700, 20, 270, lawnMat, false); // North garden bed
  addBox(1450, -12, 1610, 1700, 20, 220, lawnMat, false);  // South garden bed

  // Outer Property Perimeter Walls (collidable courtyard enclosure)
  addBox(-1770, 180, 0, 40, 360, 3530, darkBronzeMat, true);
  addBox(2800, 180, 0, 40, 360, 3530, darkBronzeMat, true);
  addBox(515, 180, 1720, 4610, 360, 40, darkBronzeMat, true);
  addBox(515, 180, -1770, 4610, 360, 40, darkBronzeMat, true);

  // =========================================================================
  // 2. SECOND FLOOR STRUCTURAL SLAB (y = 360..380) WITH STAIRWELL CUTOUT
  // =========================================================================
  const { cutMinX, cutMaxX, cutMinZ, cutMaxZ } = STAIRCASE_BOUNDS;
  // North slab above stairwell
  addBox(-400, 370, (-1500 + cutMinZ) * 0.5, 2000, 20, cutMinZ + 1500, parquetMat, false);
  // South slab below stairwell
  addBox(-400, 370, (cutMaxZ + 1500) * 0.5, 2000, 20, 1500 - cutMaxZ, parquetMat, false);
  // East bridge slab (X: -560..600, Z: -470..-190)
  addBox((cutMaxX + 600) * 0.5, 370, (cutMinZ + cutMaxZ) * 0.5, 600 - cutMaxX, 20, cutMaxZ - cutMinZ, parquetMat, false);
  // West landing lip (X: -1400..-1300, Z: -470..-190)
  addBox((-1400 + cutMinX) * 0.5, 370, (cutMinZ + cutMaxZ) * 0.5, cutMinX + 1400, 20, cutMaxZ - cutMinZ, parquetMat, false);

  // Second Floor Roof Slab (y = 740..768)
  addBox(-400, 754, 0, 2080, 28, 3080, stuccoMat, false);

  // =========================================================================
  // 3. GRAND DUPLEX FLOATING STAIRCASE & GLASS BALUSTRADES (y = 0 -> 380)
  // =========================================================================
  const stepCount = 20;
  const sMinX = STAIRCASE_BOUNDS.minX;
  const sMaxX = STAIRCASE_BOUNDS.maxX;
  const sMidZ = (STAIRCASE_BOUNDS.minZ + STAIRCASE_BOUNDS.maxZ) * 0.5;
  const stepW = (sMaxX - sMinX) / stepCount;
  const stepRise = STAIRCASE_BOUNDS.upperY / stepCount;

  for (let i = 0; i < stepCount; i++) {
    const sx = sMinX + (i + 0.5) * stepW;
    const sy = (i + 1) * stepRise - 4;
    addDetailBox(sx, sy, sMidZ, stepW + 4, 8, 232, walnutMat);
    addDetailBox(sx + stepW * 0.35, sy + 4.3, sMidZ, 3, 1, 232, goldLeafMat);
  }
  // Diagonal dark-bronze structural stringer beams
  const stairRun = sMaxX - sMinX;
  const stairLen = Math.hypot(stairRun, STAIRCASE_BOUNDS.upperY);
  const stairPitch = Math.atan2(STAIRCASE_BOUNDS.upperY, stairRun);
  for (const sz of [STAIRCASE_BOUNDS.minZ + 22, STAIRCASE_BOUNDS.maxZ - 22]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(stairLen + 20, 18, 12), darkBronzeMat);
    beam.position.set((sMinX + sMaxX) * 0.5, STAIRCASE_BOUNDS.upperY * 0.5 - 12, sz);
    beam.rotation.z = stairPitch;
    beam.castShadow = true;
    villaGroup.add(beam);

    // Angled tempered glass stair railing + gold handrail
    const glassRail = new THREE.Mesh(new THREE.BoxGeometry(stairLen + 10, 92, 4), glassMat);
    glassRail.position.set((sMinX + sMaxX) * 0.5, STAIRCASE_BOUNDS.upperY * 0.5 + 48, sz);
    glassRail.rotation.z = stairPitch;
    villaGroup.add(glassRail);

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(stairLen + 14, 5, 7), goldLeafMat);
    topRail.position.set((sMinX + sMaxX) * 0.5, STAIRCASE_BOUNDS.upperY * 0.5 + 95, sz);
    topRail.rotation.z = stairPitch;
    villaGroup.add(topRail);
  }

  // Second-floor Atrium Stairwell Safety Balustrades (y = 380..478, collidable upstairs)
  addBox((cutMinX + cutMaxX) * 0.5, 428, cutMinZ - 4, cutMaxX - cutMinX, 96, 8, glassMat, true);
  addDetailBox((cutMinX + cutMaxX) * 0.5, 478, cutMinZ - 4, cutMaxX - cutMinX, 5, 10, goldLeafMat);
  addBox((cutMinX + cutMaxX) * 0.5, 428, cutMaxZ + 4, cutMaxX - cutMinX, 96, 8, glassMat, true);
  addDetailBox((cutMinX + cutMaxX) * 0.5, 478, cutMaxZ + 4, cutMaxX - cutMinX, 5, 10, goldLeafMat);
  addBox(cutMinX - 4, 428, (cutMinZ + cutMaxZ) * 0.5, 8, 96, cutMaxZ - cutMinZ + 12, glassMat, true);
  addDetailBox(cutMinX - 4, 478, (cutMinZ + cutMaxZ) * 0.5, 10, 5, cutMaxZ - cutMinZ + 12, goldLeafMat);

  // =========================================================================
  // 4. GROUND FLOOR WATERTIGHT WALLS & DOORS (y = 0..360)
  // =========================================================================
  const doorMeta: Record<string, { name: string; style: 'woodenSingle' | 'woodenDouble' | 'slidingGlass' }> = {
    'g_entrance': { name: 'Main Villa Double Entrance Doors', style: 'woodenDouble' },
    'g_living': { name: 'Main Living Room Double Doors', style: 'woodenDouble' },
    'g_pool_slider': { name: 'Pool Terrace Sliding Glass Doors', style: 'slidingGlass' },
    'g_lounge': { name: 'Social Lounge Wooden Doors', style: 'woodenDouble' },
    'g_gym': { name: 'Home Gym Door', style: 'woodenSingle' },
    'g_bath': { name: 'Ground Guest Bathroom Door', style: 'woodenSingle' },
    'u_bed1': { name: 'Suite 1 Master Bedroom Door', style: 'woodenSingle' },
    'u_bath1': { name: 'Suite 1 En-Suite Bathroom Door', style: 'woodenSingle' },
    'u_bed2': { name: 'Suite 2 West Bedroom Door', style: 'woodenSingle' },
    'u_bath2': { name: 'Suite 2 En-Suite Bathroom Door', style: 'woodenSingle' },
    'u_bed3': { name: 'Suite 3 Pool-View Bedroom Door', style: 'woodenSingle' },
    'u_bath3': { name: 'Suite 3 En-Suite Bathroom Door', style: 'woodenSingle' },
    'u_bed4': { name: 'Suite 4 Garden-View Bedroom Door', style: 'woodenSingle' },
    'u_bath4': { name: 'Suite 4 En-Suite Bathroom Door', style: 'woodenSingle' },
  };

  // Ground Floor West Building Wall (x = -1400, z: -1500..1500)
  addWallWithOpenings('z', -1400, -1500, 1500, 0, 360, 24, imperialDamaskMat, [
    { center: -1020, width: 280, height: 220, yBottom: 60, isGlassWindow: true },
    { center: 0, width: 220, height: 245, doorId: 'g_entrance' },
    { center: 820, width: 260, height: 220, yBottom: 60, isGlassWindow: true },
  ], true, doorMeta);

  // Ground Floor North Building Wall (z = -1500, x: -1400..600)
  addWallWithOpenings('x', -1500, -1400, 600, 0, 360, 24, imperialDamaskMat, [
    { center: -900, width: 320, height: 220, yBottom: 60, isGlassWindow: true },
    { center: 100, width: 360, height: 220, yBottom: 60, isGlassWindow: true },
  ], true, doorMeta);

  // Ground Floor South Building Wall (z = 1500, x: -1400..600)
  addWallWithOpenings('x', 1500, -1400, 600, 0, 360, 24, imperialDamaskMat, [
    { center: 220, width: 340, height: 220, yBottom: 60, isGlassWindow: true },
  ], true, doorMeta);

  // Ground Floor East Pool-Facing Glass Facade (x = 600, z: -1500..1500)
  addWallWithOpenings('z', 600, -1500, 1500, 0, 360, 24, darkBronzeMat, [
    { center: -1020, width: 760, height: 320, yBottom: 15, isGlassWindow: true },
    { center: -380, width: 420, height: 320, yBottom: 15, isGlassWindow: true },
    { center: 0, width: 280, height: 255, doorId: 'g_pool_slider' },
    { center: 420, width: 480, height: 320, yBottom: 15, isGlassWindow: true },
    { center: 1080, width: 660, height: 320, yBottom: 15, isGlassWindow: true },
  ], false, doorMeta);

  // Ground Floor Central Spine Wall (x = -400, z: -1500..1500)
  addWallWithOpenings('z', -400, -1500, 1500, 0, 360, 24, imperialDamaskMat, [
    { center: 0, width: 220, height: 245, doorId: 'g_living' },
    { center: 980, width: 210, height: 240, doorId: 'g_lounge' },
  ], true, doorMeta);

  // Ground North Partition: Entrance Atrium vs Home Gym (z = -550, x: -1400..-400)
  addWallWithOpenings('x', -550, -1400, -400, 0, 360, 24, imperialDamaskMat, [
    { center: -580, width: 120, height: 238, doorId: 'g_gym' },
  ], true, doorMeta);

  // Ground South Partition (z = 550, x: -1400..600)
  // West half (-1400..-400): Entrance -> Social Lounge archway
  addWallWithOpenings('x', 550, -1400, -400, 0, 360, 24, imperialDamaskMat, [
    { center: -860, width: 200, height: 245 },
  ], true, doorMeta);
  // East half (-400..600): Living Salon (north face imperialDamask) -> Kitchen Ceramic (south face ceramic) + Dining Archway
  addWallWithOpenings('x', 544, -400, 600, 0, 360, 12, imperialDamaskMat, [
    { center: 340, width: 460, height: 280 },
  ], true, doorMeta);
  addWallWithOpenings('x', 556, -400, 600, 0, 360, 12, ceramicMat, [
    { center: 340, width: 460, height: 280 },
  ], false, doorMeta);

  // Ground Guest Bathroom Enclosure (X: -1400..-920, Z: 1120..1500, Ceramic Interior)
  addWallWithOpenings('x', 1120, -1400, -920, 0, 360, 20, ceramicMat, [
    { center: -1120, width: 110, height: 235, doorId: 'g_bath' },
  ], false, doorMeta);
  addWallWithOpenings('z', -920, 1120, 1500, 0, 360, 20, ceramicMat, [], false, doorMeta);

  // =========================================================================
  // 5. SECOND FLOOR WATERTIGHT WALLS — 4 BEDROOMS + 4 EN-SUITE BATHROOMS (y = 380..740)
  // =========================================================================
  // Outer Perimeter Walls (yBase = 380, height = 360)
  addWallWithOpenings('z', -1400, -1500, 1500, 380, 360, 24, palaceSilkMat, [
    { center: -1150, width: 320, height: 220, yBottom: 60, isGlassWindow: true },
    { center: -360, width: 260, height: 240, yBottom: 50, isGlassWindow: true },
    { center: 1080, width: 320, height: 220, yBottom: 60, isGlassWindow: true },
  ], true, doorMeta);

  addWallWithOpenings('x', -1500, -1400, 600, 380, 360, 24, palaceSilkMat, [
    { center: -920, width: 320, height: 220, yBottom: 60, isGlassWindow: true },
    { center: 220, width: 360, height: 220, yBottom: 60, isGlassWindow: true },
  ], true, doorMeta);

  addWallWithOpenings('x', 1500, -1400, 600, 380, 360, 24, palaceSilkMat, [
    { center: -920, width: 320, height: 220, yBottom: 60, isGlassWindow: true },
    { center: 220, width: 360, height: 220, yBottom: 60, isGlassWindow: true },
  ], true, doorMeta);

  // Second Floor East Pool-Facing Panoramic Glass Facade (x = 600)
  addWallWithOpenings('z', 600, -1500, 1500, 380, 360, 24, darkBronzeMat, [
    { center: -920, width: 780, height: 290, yBottom: 35, isGlassWindow: true },
    { center: -240, width: 360, height: 290, yBottom: 35, isGlassWindow: true },
    { center: 240, width: 360, height: 290, yBottom: 35, isGlassWindow: true },
    { center: 920, width: 780, height: 290, yBottom: 35, isGlassWindow: true },
  ], false, doorMeta);

  // Upstairs Central Corridor West Wall (x = -480, z: -1500..1500)
  addWallWithOpenings('z', -480, -1500, 1500, 380, 360, 22, palaceSilkMat, [
    { center: -820, width: 120, height: 238, doorId: 'u_bed1' },
    { center: -360, width: 340, height: 350 }, // Open gallery atrium access to stairs
    { center: 100, width: 220, height: 255 },  // Open arch to Upper Sitting Lounge
    { center: 960, width: 120, height: 238, doorId: 'u_bed2' },
  ], true, doorMeta);

  // Upstairs Central Corridor East Wall (x = -240, z: -1500..1500)
  addWallWithOpenings('z', -240, -1500, 1500, 380, 360, 22, palaceSilkMat, [
    { center: -640, width: 120, height: 238, doorId: 'u_bed3' },
    { center: 640, width: 120, height: 238, doorId: 'u_bed4' },
  ], true, doorMeta);

  // Suite 1 (NW) Boundary & En-Suite Bath 1
  addWallWithOpenings('x', -540, -1400, -480, 380, 360, 22, palaceSilkMat, [], true, doorMeta);
  addWallWithOpenings('x', -940, -1400, -960, 380, 360, 20, ceramicMat, [], false, doorMeta);
  addWallWithOpenings('z', -960, -940, -540, 380, 360, 20, ceramicMat, [
    { center: -740, width: 105, height: 232, doorId: 'u_bath1' },
  ], false, doorMeta);

  // Suite 2 (SW) Boundary & En-Suite Bath 2
  addWallWithOpenings('x', 420, -1400, -480, 380, 360, 22, palaceSilkMat, [], true, doorMeta);
  addWallWithOpenings('x', 820, -1400, -960, 380, 360, 20, ceramicMat, [], false, doorMeta);
  addWallWithOpenings('z', -960, 420, 820, 380, 360, 20, ceramicMat, [
    { center: 620, width: 105, height: 232, doorId: 'u_bath2' },
  ], false, doorMeta);

  // Suite 3 (NE) & Suite 4 (SE) Divider (z = 0, x: -240..600) + En-Suite Baths 3 & 4
  addWallWithOpenings('x', 0, -240, 600, 380, 360, 22, palaceSilkMat, [], true, doorMeta);
  // Bath 3 (NE: X: -240..220, Z: -440..0)
  addWallWithOpenings('x', -440, -240, 220, 380, 360, 20, ceramicMat, [
    { center: -10, width: 105, height: 232, doorId: 'u_bath3' },
  ], false, doorMeta);
  addWallWithOpenings('z', 220, -440, 0, 380, 360, 20, ceramicMat, [], false, doorMeta);
  // Bath 4 (SE: X: -240..220, Z: 0..440)
  addWallWithOpenings('x', 440, -240, 220, 380, 360, 20, ceramicMat, [
    { center: -10, width: 105, height: 232, doorId: 'u_bath4' },
  ], false, doorMeta);
  addWallWithOpenings('z', 220, 0, 440, 380, 360, 20, ceramicMat, [], false, doorMeta);

  // =========================================================================
  // 6. LUXURY LAYERED STUCCO CEILINGS & MEDALLIONS (GROUND + SECOND FLOOR)
  // =========================================================================
  const addLuxuryCeilingZone = (cx: number, cz: number, width: number, depth: number, ceilingBottomY: number) => {
    const band = 52;
    const innerRim = 20;
    const inset = 110;
    const frameW = Math.max(width - inset * 2, 220);
    const frameD = Math.max(depth - inset * 2, 220);

    const addPerimeterRect = (rx: number, rz: number, rw: number, rd: number, thickness: number, yCenter: number, h: number, mat: THREE.Material) => {
      addDetailBox(rx, yCenter, rz - rd / 2 + thickness / 2, rw, h, thickness, mat);
      addDetailBox(rx, yCenter, rz + rd / 2 - thickness / 2, rw, h, thickness, mat);
      addDetailBox(rx - rw / 2 + thickness / 2, yCenter, rz, thickness, h, Math.max(rd - thickness * 2, 10), mat);
      addDetailBox(rx + rw / 2 - thickness / 2, yCenter, rz, thickness, h, Math.max(rd - thickness * 2, 10), mat);
    };

    // Stepped crown frieze + overhanging cornice + 24K gold trim + indirect cove LEDs
    addPerimeterRect(cx, cz, width, depth, band, ceilingBottomY - 4, 8, stuccoTrimMat);
    addPerimeterRect(cx, cz, width - 20, depth - 20, band + 14, ceilingBottomY - 15.5, 9, stuccoMat);
    addPerimeterRect(cx, cz, width - band * 2 - 8, depth - band * 2 - 8, 3, ceilingBottomY - 20.5, 2, goldLeafMat);
    addPerimeterRect(cx, cz, width - band * 2 + 12, depth - band * 2 + 12, 8, ceilingBottomY - 9.5, 3, coveGlowMat);
    addPerimeterRect(cx, cz, frameW, frameD, innerRim, ceilingBottomY - 3, 6, stuccoTrimMat);
    addPerimeterRect(cx, cz, frameW - innerRim - 8, frameD - innerRim - 8, 2.5, ceilingBottomY - 7, 2, goldLeafMat);
  };

  const addStuccoMedallion = (cx: number, cz: number, ceilingBottomY: number, radius = 84) => {
    const group = new THREE.Group();
    group.position.set(cx, ceilingBottomY, cz);

    const outerDisc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.96, 5, 36), stuccoTrimMat);
    outerDisc.position.y = -2.5;
    group.add(outerDisc);

    const goldRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.7, 1.8, 10, 36), goldLeafMat);
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = -6;
    group.add(goldRing);

    const innerDisc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.54, radius * 0.48, 5, 28), stuccoMat);
    innerDisc.position.y = -5;
    group.add(innerDisc);

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.3, 3, 3.8), stuccoTrimMat);
      rib.position.set(Math.cos(a) * radius * 0.72, -5, Math.sin(a) * radius * 0.72);
      rib.rotation.y = -a;
      group.add(rib);
    }

    const centerHub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.16, radius * 0.12, 8, 20), stuccoTrimMat);
    centerHub.position.y = -7;
    group.add(centerHub);

    villaGroup.add(group);
  };

  // Ground Floor Ceilings (y = 360)
  addLuxuryCeilingZone(-900, 180, 950, 680, 360);    // Entrance Hall South
  addLuxuryCeilingZone(100, -460, 960, 1980, 360);   // Main Living Salon
  addLuxuryCeilingZone(100, 1025, 960, 900, 360);    // Kitchen & Dining
  addLuxuryCeilingZone(-900, 820, 950, 520, 360);    // Social Lounge
  addLuxuryCeilingZone(-900, -1025, 950, 900, 360);  // Home Gym

  addStuccoMedallion(-900, 120, 360, 76);
  addStuccoMedallion(100, -760, 360, 88);
  addStuccoMedallion(100, 80, 360, 88);
  addStuccoMedallion(240, 1140, 360, 62);
  addStuccoMedallion(-120, 1020, 360, 58);
  addStuccoMedallion(-700, 840, 360, 72);
  addStuccoMedallion(-900, -1025, 360, 68);

  // Second Floor Ceilings (y = 740)
  addLuxuryCeilingZone(-940, -1020, 880, 920, 740);  // Suite 1
  addLuxuryCeilingZone(-940, 960, 880, 1040, 740);   // Suite 2
  addLuxuryCeilingZone(180, -750, 800, 1460, 740);   // Suite 3
  addLuxuryCeilingZone(180, 750, 800, 1460, 740);    // Suite 4

  addStuccoMedallion(-740, -1180, 740, 76);
  addStuccoMedallion(-740, 1120, 740, 76);
  addStuccoMedallion(380, -960, 740, 76);
  addStuccoMedallion(380, 960, 740, 76);

  // Sculpted 3D Wall Boiserie Frames + Fireplace in Main Living Salon
  const addWallDadoAndSkirting = (cx: number, wallZ: number, dirZ: 1 | -1, spanW: number, yBase = 0) => {
    addDetailBox(cx, yBase + 7, wallZ + dirZ * 1.8, spanW, 14, 3.6, stuccoMat);
    addDetailBox(cx, yBase + 15, wallZ + dirZ * 2.2, spanW, 2.2, 2, goldLeafMat);
    addDetailBox(cx, yBase + 94, wallZ + dirZ * 2.0, spanW, 5, 4, stuccoTrimMat);
    addDetailBox(cx, yBase + 97, wallZ + dirZ * 2.4, spanW, 1.8, 2, goldLeafMat);
  };
  const addBoiserieBay = (cx: number, wallZ: number, dirZ: 1 | -1, bayW: number, yBase = 0) => {
    const zOut = wallZ + dirZ * 1.5;
    const zGold = wallZ + dirZ * 2.4;
    const bar = 6;
    const yMin = yBase + 114;
    const yMax = yBase + 322;
    const midY = (yMin + yMax) * 0.5;
    const hSpan = yMax - yMin;
    addDetailBox(cx, yMax, zOut, bayW, bar, 3, stuccoTrimMat);
    addDetailBox(cx, yMin, zOut, bayW, bar, 3, stuccoTrimMat);
    addDetailBox(cx - bayW / 2 + bar / 2, midY, zOut, bar, hSpan - bar * 2, 3, stuccoTrimMat);
    addDetailBox(cx + bayW / 2 - bar / 2, midY, zOut, bar, hSpan - bar * 2, 3, stuccoTrimMat);
    const innerW = bayW - 20;
    const innerH = hSpan - 20;
    addDetailBox(cx, midY + innerH / 2, zGold, innerW, 2.2, 2, goldLeafMat);
    addDetailBox(cx, midY - innerH / 2, zGold, innerW, 2.2, 2, goldLeafMat);
    addDetailBox(cx - innerW / 2 + 1, midY, zGold, 2.2, innerH, 2, goldLeafMat);
    addDetailBox(cx + innerW / 2 - 1, midY, zGold, 2.2, innerH, 2, goldLeafMat);
  };

  // Living Salon feature fireplace against North-West spine wall (x = -388, z = -420)
  addDetailBox(-382, 165, -760, 20, 300, 420, travertineMat);
  addDetailBox(-372, 42, -760, 32, 12, 380, darkBronzeMat);
  addDetailBox(-372, 80, -760, 14, 46, 300, new THREE.MeshStandardMaterial({ color: 0x101316, emissive: 0xff6a22, emissiveIntensity: 0.4 }));

  // Ground Dining South Wall Boiserie (z=1488)
  addWallDadoAndSkirting(200, 1488, -1, 720, 0);
  for (const bx of [-160, 480]) addBoiserieBay(bx, 1488, -1, 155, 0);

  // Upstairs Suite 1 & Suite 2 & Suite 3 & Suite 4 Boiserie Panels
  addWallDadoAndSkirting(-940, -552, -1, 880, 380);
  for (const bx of [-1220, -680]) addBoiserieBay(bx, -552, -1, 175, 380);
  addWallDadoAndSkirting(-940, 432, 1, 880, 380);
  for (const bx of [-1220, -680]) addBoiserieBay(bx, 432, 1, 175, 380);
  addWallDadoAndSkirting(180, -12, -1, 780, 380);
  addWallDadoAndSkirting(180, 12, 1, 780, 380);

  return doorOpenings;
}
