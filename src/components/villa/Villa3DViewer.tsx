import React, { useRef, useState, useEffect, useCallback } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Camera, Moon, Sun, RotateCcw, RotateCw, Move, Hand, Check, PackageOpen, MousePointerClick, Footprints, Sparkles, Navigation, X, MousePointer, Clock } from 'lucide-react';
import { VillaZoneId } from '../../../shared/types/world.ts';
import { createLuxuryWallpaperMaterial, applyWorldWallpaperUVs } from './luxuryWallpaper.ts';

interface Villa3DViewerProps {
  onClose?: () => void;
  initialZoneId?: VillaZoneId;
}

interface InteractivePropItem {
  name: string;
  category: string;
  pos: [number, number, number];
  box: THREE.Box3;
  mesh: THREE.Object3D;
  isActivated: boolean;
  actionMessage: string;
  initialPos: [number, number, number];
  initialRotationY: number;
  initialScale: THREE.Vector3;
  supportName: string | null;
  collidable?: boolean;
  lightGroup?: string;
  mountType?: 'floor' | 'ceiling' | 'wall';
}

interface FixtureLightEntry {
  light: THREE.PointLight;
  group: string;
  baseIntensity: number;
  enabled: boolean;
  emitters: THREE.MeshStandardMaterial[];
}

export function Villa3DViewer({ onClose }: Villa3DViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeZoneName, setActiveZoneName] = useState('1. Main Entrance & Reception');
  const [cameraMode, setCameraMode] = useState<'1P' | '3P'>('1P');
  const [isNight, setIsNight] = useState(false);
  const [autoMode, setAutoMode] = useState(true);
  const [currentTimeStr, setCurrentTimeStr] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [showZoneMenu, setShowZoneMenu] = useState(false);
  const [isPointerLocked, setIsPointerLocked] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [isArrangeMode, setIsArrangeMode] = useState(false);
  const [selectedFurnitureName, setSelectedFurnitureName] = useState<string | null>(null);
  const [selectedDoorName, setSelectedDoorName] = useState<string | null>(null);
  const [selectedFurnitureScale, setSelectedFurnitureScale] = useState(100);
  const [showObjectActions, setShowObjectActions] = useState(false);
  const [showMoveActions, setShowMoveActions] = useState(false);
  const editSnapshotRef = useRef<{ prop: InteractivePropItem; position: THREE.Vector3; rotationY: number; scale: THREE.Vector3 } | null>(null);
  const arrangeModeRef = useRef(false);
  const selectedPropRef = useRef<InteractivePropItem | null>(null);
  const selectedDoorRef = useRef<{ name: string; pos: number[]; isOpen: boolean; box: THREE.Box3; mesh: THREE.Mesh } | null>(null);
  const arrangeCameraRef = useRef({ yaw: 0, pitch: 0.62, distance: 1150 });
  const joystickBaseRef = useRef<HTMLDivElement>(null);
  const joystickKnobRef = useRef<HTMLDivElement>(null);
  const joystickPointerRef = useRef<number | null>(null);

  const updateJoystick = useCallback((clientX: number, clientY: number) => {
    const base = joystickBaseRef.current;
    const knob = joystickKnobRef.current;
    if (!base || !knob) return;
    const rect = base.getBoundingClientRect();
    const radius = Math.min(rect.width, rect.height) * 0.34;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(dx, dy);
    const scale = length > radius ? radius / length : 1;
    const x = dx * scale;
    const y = dy * scale;
    stateRef.current.touchMoveDir.set(
      THREE.MathUtils.clamp(-x / radius, -1, 1),
      THREE.MathUtils.clamp(-y / radius, -1, 1)
    );
    knob.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }, []);

  const resetJoystick = useCallback(() => {
    joystickPointerRef.current = null;
    stateRef.current.touchMoveDir.set(0, 0);
    if (joystickKnobRef.current) joystickKnobRef.current.style.transform = 'translate3d(0, 0, 0)';
  }, []);

  const handleJoystickPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (joystickPointerRef.current !== null) return;
    joystickPointerRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateJoystick(event.clientX, event.clientY);
  }, [updateJoystick]);

  const handleJoystickPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (joystickPointerRef.current !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    updateJoystick(event.clientX, event.clientY);
  }, [updateJoystick]);

  const handleJoystickPointerEnd = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (joystickPointerRef.current !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    resetJoystick();
  }, [resetJoystick]);

  const stateRef = useRef({
    pos: new THREE.Vector3(-1240, 0, 0),
    yaw: 0,
    pitch: 0,
    cameraMode: '1P' as '1P' | '3P',
    isNight: false,
    keys: { w: false, a: false, s: false, d: false, shift: false },
    touchMoveDir: new THREE.Vector2(0, 0),
  });

  const doorsRef = useRef<{ name: string; pos: number[]; isOpen: boolean; box: THREE.Box3; mesh: THREE.Mesh }[]>([]);
  const propsRef = useRef<InteractivePropItem[]>([]);
  const wallBoxesRef = useRef<THREE.Box3[]>([]);
  const fixtureLightsRef = useRef<FixtureLightEntry[]>([]);
  const feedbackTimerRef = useRef<number | null>(null);
  const furnitureLayoutStorageKey = 'reality-villa-furniture-layout-v1';

  const saveFurnitureLayout = () => {
    try {
      const layout: Record<string, { x: number; y: number; z: number; rotationY: number; scale: number; supportName: string | null }> = {};
      for (const prop of propsRef.current) {
        layout[prop.name] = { x: prop.mesh.position.x, z: prop.mesh.position.z, y: prop.mesh.position.y, rotationY: prop.mesh.rotation.y, scale: prop.mesh.scale.x / (prop.initialScale.x || 1), supportName: prop.supportName };
      }
      window.localStorage.setItem(furnitureLayoutStorageKey, JSON.stringify(layout));
    } catch (error) {
      console.warn('[Reality Villa] Furniture layout could not be saved:', error);
      showFeedback('Could not save furniture layout in this browser.');
    }
  };

  const isFurniturePlacementValid = (prop: InteractivePropItem, candidate: THREE.Box3, support: InteractivePropItem | null = null) => {
    const floorClearance = 1.5;
    if (candidate.min.y < -floorClearance) return false;
    if (wallBoxesRef.current.some((box) => candidate.intersectsBox(box))) return false;
    return !propsRef.current.some((other) => other !== prop && other !== support && other.supportName !== prop.name && candidate.intersectsBox(other.box));
  };

  const rotateSelectedFurniture = (angle: number) => {
    const prop = selectedPropRef.current;
    if (!prop) return;
    const previousRotation = prop.mesh.rotation.y;
    prop.mesh.rotation.y += angle;
    prop.mesh.updateMatrixWorld(true);
    const candidate = new THREE.Box3().setFromObject(prop.mesh);
    if (!isFurniturePlacementValid(prop, candidate)) {
      prop.mesh.rotation.y = previousRotation;
      prop.mesh.updateMatrixWorld(true);
      showFeedback('Rotation blocked: the furniture would overlap another object or wall.');
      return;
    }
    prop.box.copy(candidate);
    if (!arrangeModeRef.current) saveFurnitureLayout();
    showFeedback(`Rotated ${prop.name}`);
  };

  const resizeSelectedFurniture = (factor: number) => {
    const prop = selectedPropRef.current;
    if (!prop) return;
    const previousScale = prop.mesh.scale.clone();
    const ratio = THREE.MathUtils.clamp((prop.mesh.scale.x / (prop.initialScale.x || 1)) * factor, 0.35, 2.5);
    prop.mesh.scale.copy(prop.initialScale).multiplyScalar(ratio);
    prop.mesh.updateMatrixWorld(true);
    const candidate = new THREE.Box3().setFromObject(prop.mesh);
    const support = prop.supportName ? propsRef.current.find((item) => item.name === prop.supportName) || null : null;
    if (!isFurniturePlacementValid(prop, candidate, support)) {
      prop.mesh.scale.copy(previousScale);
      prop.mesh.updateMatrixWorld(true);
      showFeedback('Size change blocked: the new volume would intersect another object or wall.');
      return;
    }
    prop.box.copy(candidate);
    setSelectedFurnitureScale(Math.round(ratio * 100));
    if (!arrangeModeRef.current) saveFurnitureLayout();
  };

  const resetSelectedFurnitureSize = () => {
    const prop = selectedPropRef.current;
    if (!prop) return;
    const previousScale = prop.mesh.scale.clone();
    prop.mesh.scale.copy(prop.initialScale);
    prop.mesh.updateMatrixWorld(true);
    const candidate = new THREE.Box3().setFromObject(prop.mesh);
    const support = prop.supportName ? propsRef.current.find((item) => item.name === prop.supportName) || null : null;
    if (!isFurniturePlacementValid(prop, candidate, support)) {
      prop.mesh.scale.copy(previousScale);
      prop.mesh.updateMatrixWorld(true);
      showFeedback('Original size cannot fit here. Move the object to a larger clear area first.');
      return;
    }
    prop.box.copy(candidate);
    setSelectedFurnitureScale(100);
    if (!arrangeModeRef.current) saveFurnitureLayout();
  };

  const resetFurnitureLayout = () => {
    for (const prop of propsRef.current) {
      prop.mesh.position.set(...prop.initialPos);
      prop.mesh.rotation.y = prop.initialRotationY;
      prop.supportName = null;
      prop.mesh.scale.copy(prop.initialScale);
      prop.mesh.updateMatrixWorld(true);
      prop.box.setFromObject(prop.mesh);
      prop.pos = [prop.mesh.position.x, prop.mesh.position.y, prop.mesh.position.z];
    }
    selectedPropRef.current = null;
    setSelectedFurnitureName(null);
    try {
      window.localStorage.removeItem(furnitureLayoutStorageKey);
    } catch (error) {
      console.warn('[Reality Villa] Could not clear saved furniture layout:', error);
    }
    showFeedback('All furniture returned to its original placement.');
  };

  const showFeedback = useCallback((msg: string) => {
    setFeedbackMessage(msg);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setFeedbackMessage(null), 3500);
  }, []);

  useEffect(() => {
    const updateClockAndLighting = () => {
      const now = new Date();
      const hours = now.getHours();
      const minutes = now.getMinutes();
      const seconds = now.getSeconds();
      const timeStr = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
      setCurrentTimeStr(timeStr);

      if (autoMode) {
        // Automatic Day (6:00 to 18:00) / Night (18:00 to 6:00)
        const night = hours < 6 || hours >= 18;
        setIsNight(night);
        stateRef.current.isNight = night;
      }
    };
    updateClockAndLighting();
    const interval = setInterval(updateClockAndLighting, 1000);
    return () => clearInterval(interval);
  }, [autoMode]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    doorsRef.current = [];
    propsRef.current = [];
    wallBoxesRef.current = [];
    fixtureLightsRef.current = [];

    const touchCapable = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
    setIsTouchDevice(touchCapable);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xc8d1d2);
    scene.fog = new THREE.FogExp2(0xc8d1d2, 0.00022);

    const camera = new THREE.PerspectiveCamera(65, container.clientWidth / container.clientHeight, 10, 20000);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.userSelect = 'none';
    renderer.domElement.style.webkitUserSelect = 'none';
    renderer.domElement.style.display = 'block';
    container.style.touchAction = 'none';
    container.style.overscrollBehavior = 'contain';
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    scene.environmentIntensity = 0.85;
    pmremGenerator.dispose();

    const ambientLight = new THREE.AmbientLight(0xffead5, 0.82);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xffe3bd, 2.7);
    sunLight.position.set(2000, 3000, 1500);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    scene.add(sunLight);

    const travertineMat = new THREE.MeshStandardMaterial({ color: 0xd8ccc0, roughness: 0.55 });
    const plasterMat = new THREE.MeshStandardMaterial({ color: 0xede8e2, roughness: 0.8 });
    const walnutMat = new THREE.MeshStandardMaterial({ color: 0x3d2516, roughness: 0.4 });
    const slateMat = new THREE.MeshStandardMaterial({ color: 0x282c34, roughness: 0.6 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x5a88a0, roughness: 0.1, transparent: true, opacity: 0.4, side: THREE.DoubleSide });
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x1089a8, roughness: 0.1, transparent: true, opacity: 0.7 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x285c24, roughness: 0.9 });
    const fabricMat = new THREE.MeshStandardMaterial({ color: 0xe7ddcc, roughness: 0.88 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xc8a45e, roughness: 0.26, metalness: 0.84 });
    const applianceMat = new THREE.MeshStandardMaterial({ color: 0xd0d4dc, roughness: 0.2, metalness: 0.9 });
    const tvScreenMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.1, emissive: new THREE.Color(0x112244) });
    const mirrorMat = new THREE.MeshStandardMaterial({ color: 0x90a4ae, roughness: 0.05, metalness: 0.95 });


    const makeSurfaceTexture = (base: string, marks: string[], repeatX: number, repeatY: number) => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 90; i++) {
        const y = (i * 47) % 512;
        const x = (i * 83) % 512;
        ctx.strokeStyle = marks[i % marks.length];
        ctx.globalAlpha = 0.10 + ((i * 13) % 20) / 100;
        ctx.lineWidth = 1 + (i % 3);
        ctx.beginPath();
        ctx.moveTo(x - 100, y + ((i % 7) - 3) * 3);
        ctx.bezierCurveTo(x - 35, y - 16, x + 40, y + 18, x + 130, y + ((i % 5) - 2) * 5);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const texture = new THREE.CanvasTexture(canvas);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeatX, repeatY);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
      return texture;
    };

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const parquetMat = new THREE.MeshStandardMaterial({ color: 0xcdad82, roughness: 0.38 });
    const imperialDamaskBundle = createLuxuryWallpaperMaterial('imperialDamask', maxAnisotropy);
    const palaceSilkBundle = createLuxuryWallpaperMaterial('palaceSilk', maxAnisotropy);
    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xeae6e0, roughness: 0.18, metalness: 0.08 });
    const woodenDoorMat = new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.32 });

    const parquetTexture = makeSurfaceTexture('#cdad82', ['#b89772', '#decca8', '#9e7a55'], 4, 6);
    const ceramicTexture = makeSurfaceTexture('#eae6e0', ['#ffffff', '#d5d0c8', '#f0ede8'], 4, 4);
    const doorTexture = makeSurfaceTexture('#4a3222', ['#382417', '#5e412e', '#2c1c11'], 2, 1);

    if (parquetTexture) parquetMat.map = parquetTexture;
    if (ceramicTexture) ceramicMat.map = ceramicTexture;
    if (doorTexture) woodenDoorMat.map = doorTexture;

    parquetMat.needsUpdate = true;
    ceramicMat.needsUpdate = true;
    woodenDoorMat.needsUpdate = true;

    const villaGroup = new THREE.Group();
    scene.add(villaGroup);

    const wallBoxes: THREE.Box3[] = [];

    const addBox = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material, isCollidable = true) => {
      const geom = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      villaGroup.add(mesh);

      if (isCollidable) {
        const box = new THREE.Box3().setFromObject(mesh);
        wallBoxes.push(box);
      }
      return mesh;
    };

    const addWallpaperBox = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material, isCollidable = true) => {
      const geom = new THREE.BoxGeometry(w, h, d);
      applyWorldWallpaperUVs(geom, w, h, d, 92);
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      villaGroup.add(mesh);

      if (isCollidable) {
        const box = new THREE.Box3().setFromObject(mesh);
        wallBoxes.push(box);
      }
      return mesh;
    };

    // Slabs & Floors (Luxury Parquet Wood Flooring)
    addBox(-400, -12, 0, 2000, 24, 3050, parquetMat, false);
    addBox(-1550, -12, 0, 300, 22, 900, parquetMat, false);
    addBox(1280, -12, -75, 1360, 22, 3150, parquetMat, false);
    addBox(2380, -16, 0, 840, 20, 3400, lawnMat, false);

    // Ceilings (Structural upper stucco slab - bottom face at y = 365)
    const stuccoMat = new THREE.MeshStandardMaterial({ color: 0xf6f2eb, roughness: 0.76 });
    const stuccoTrimMat = new THREE.MeshStandardMaterial({ color: 0xfbf8f3, roughness: 0.68 });
    const goldLeafMat = new THREE.MeshStandardMaterial({ color: 0xd6b25e, metalness: 0.86, roughness: 0.22 });
    const coveGlowMat = new THREE.MeshStandardMaterial({ color: 0xffebc8, emissive: 0xffb85c, emissiveIntensity: 1.0, roughness: 0.35 });
    addBox(-400, 375, 0, 2020, 20, 3090, stuccoMat, false);

    // Perimeter walls (Collidable)
    addBox(-1770, 180, 0, 40, 360, 3450, slateMat, true);
    addBox(2800, 180, 0, 40, 360, 3450, slateMat, true);
    addBox(500, 180, 1720, 4600, 360, 40, slateMat, true);
    addBox(500, 180, -1770, 4600, 360, 40, slateMat, true);

    // Interior Walls (Embossed Luxury Patterned Damask/Silk Wallpaper & Kitchen Ceramic)
    addWallpaperBox(-1400, 180, 305, 24, 360, 290, imperialDamaskBundle.material, true);
    addWallpaperBox(-1400, 180, -305, 24, 360, 290, imperialDamaskBundle.material, true);
    addWallpaperBox(-400, 180, 1500, 2000, 360, 24, imperialDamaskBundle.material, true);
    addWallpaperBox(-600, 180, -1550, 1600, 360, 24, palaceSilkBundle.material, true);
    addWallpaperBox(-400, 180, 300, 24, 360, 1200, imperialDamaskBundle.material, true);
    // Split z=550 divider so Social Lounge & Living Room get embossed wallpaper while Kitchen keeps polished ceramic
    addWallpaperBox(-906, 180, 550, 988, 360, 24, imperialDamaskBundle.material, true);
    addWallpaperBox(6, 180, 544, 788, 360, 12, imperialDamaskBundle.material, true);
    addBox(6, 180, 556, 788, 360, 12, ceramicMat, true); // Kitchen interior ceramic wall
    // Split z=-550 divider so Living Room gets imperialDamask and Master/Dressing Suites get palaceSilk
    addWallpaperBox(-400, 180, -544, 2000, 360, 12, imperialDamaskBundle.material, true);
    addWallpaperBox(-400, 180, -556, 2000, 360, 12, palaceSilkBundle.material, true);
    addBox(600, 180, 0, 24, 360, 3050, glassMat, true);

    // Swimming Pool Basin (Collidable)
    const poolX = 1425, poolZ = 200;
    addBox(poolX, -75, poolZ, 750, 150, 800, slateMat, true);
    addBox(poolX, -82, poolZ, 710, 140, 760, travertineMat, false);
    addBox(poolX, -16, poolZ, 700, 6, 750, waterMat, false);

    wallBoxesRef.current = wallBoxes;

    // Luxury architectural detailing: layered stucco coffered ceilings with stepped cornices,
    // indirect cove illumination, 24K gold-leaf fillets, sculpted ceiling medallions,
    // walnut wall panels, and stone fireplace.
    const brassTrim = new THREE.MeshStandardMaterial({ color: 0xc5a15b, metalness: 0.82, roughness: 0.22 });
    const darkBronze = new THREE.MeshStandardMaterial({ color: 0x30251e, metalness: 0.62, roughness: 0.34 });
    const linen = new THREE.MeshStandardMaterial({ color: 0xeadfcd, roughness: 0.94 });
    const velvet = new THREE.MeshStandardMaterial({ color: 0xb9a58b, roughness: 0.9 });
    const foliage = new THREE.MeshStandardMaterial({ color: 0x294a32, roughness: 0.92 });
    const foliageLight = new THREE.MeshStandardMaterial({ color: 0x52734b, roughness: 0.9 });
    const warmEmitter = new THREE.MeshStandardMaterial({ color: 0xffd9a1, emissive: 0xffa64d, emissiveIntensity: 1.4, roughness: 0.35 });

    const addDetailBox = (x:number,y:number,z:number,w:number,h:number,d:number,mat:THREE.Material) => addBox(x,y,z,w,h,d,mat,false);

    // Build stepped neoclassical luxury stucco crown moldings, cove LEDs & inner framed coffers per room.
    const addLuxuryCeilingZone = (cx: number, cz: number, width: number, depth: number) => {
      const band = 56;
      const innerRim = 22;
      const inset = 120;
      const frameW = Math.max(width - inset * 2, 240);
      const frameD = Math.max(depth - inset * 2, 240);

      const addPerimeterRect = (rx: number, rz: number, rw: number, rd: number, thickness: number, y: number, h: number, mat: THREE.Material) => {
        addDetailBox(rx, y, rz - rd / 2 + thickness / 2, rw, h, thickness, mat);
        addDetailBox(rx, y, rz + rd / 2 - thickness / 2, rw, h, thickness, mat);
        addDetailBox(rx - rw / 2 + thickness / 2, y, rz, thickness, h, Math.max(rd - thickness * 2, 10), mat);
        addDetailBox(rx + rw / 2 - thickness / 2, y, rz, thickness, h, Math.max(rd - thickness * 2, 10), mat);
      };

      // Step 1: Upper wall-to-ceiling stucco frieze (y = 357..365)
      addPerimeterRect(cx, cz, width, depth, band, 361, 8, stuccoTrimMat);
      // Step 2: Lower stepped cornice soffit overhang (y = 345..354)
      addPerimeterRect(cx, cz, width - 20, depth - 20, band + 16, 349.5, 9, stuccoMat);
      // Step 3: Delicate inner gold-leaf fillet along cornice edge (y = 344.5)
      addPerimeterRect(cx, cz, width - band * 2 - 8, depth - band * 2 - 8, 3, 344.5, 2, goldLeafMat);
      // Step 4: Recessed indirect cove LED strip tucked above the soffit lip (y = 355.5)
      addPerimeterRect(cx, cz, width - band * 2 + 12, depth - band * 2 + 12, 8, 355.5, 3, coveGlowMat);

      // Step 5: Inner neoclassical stucco frame molding & gilded trim (y = 359..365)
      addPerimeterRect(cx, cz, frameW, frameD, innerRim, 362, 6, stuccoTrimMat);
      addPerimeterRect(cx, cz, frameW - innerRim, frameD - innerRim, 8, 359, 4, stuccoMat);
      addPerimeterRect(cx, cz, frameW - innerRim - 10, frameD - innerRim - 10, 2.5, 358, 2, goldLeafMat);

      // Corner stepped stucco rosettes at the 4 corners of the inner frame
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addDetailBox(cx + sx * (frameW / 2 - innerRim / 2), 358.5, cz + sz * (frameD / 2 - innerRim / 2), 34, 7, 34, stuccoTrimMat);
          addDetailBox(cx + sx * (frameW / 2 - innerRim / 2), 354.5, cz + sz * (frameD / 2 - innerRim / 2), 18, 2, 18, goldLeafMat);
        }
      }
    };

    // Sculpted 3D circular stucco ceiling medallion (گُل‌سقف گچبری برجسته) above each chandelier
    const addStuccoMedallion = (cx: number, cz: number, radius = 92) => {
      const group = new THREE.Group();
      group.position.set(cx, 365, cz);

      const outerDisc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.96, 5, 48), stuccoTrimMat);
      outerDisc.position.y = -2.5;
      group.add(outerDisc);

      const outerTorus = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.88, 3.2, 12, 48), stuccoMat);
      outerTorus.rotation.x = Math.PI / 2;
      outerTorus.position.y = -5;
      group.add(outerTorus);

      const goldRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.68, 1.8, 10, 48), goldLeafMat);
      goldRing.rotation.x = Math.PI / 2;
      goldRing.position.y = -6.5;
      group.add(goldRing);

      const innerDisc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.5, 6, 36), stuccoTrimMat);
      innerDisc.position.y = -5.5;
      group.add(innerDisc);

      // 24 radial sculpted plaster acanthus relief ribs
      for (let i = 0; i < 24; i++) {
        const angle = (i / 24) * Math.PI * 2;
        const rib = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.34, 3.5, 4.2), stuccoMat);
        rib.position.set(Math.cos(angle) * (radius * 0.72), -5.2, Math.sin(angle) * (radius * 0.72));
        rib.rotation.y = -angle;
        group.add(rib);
      }

      const centerHub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.18, radius * 0.13, 9, 24), stuccoTrimMat);
      centerHub.position.y = -7.5;
      group.add(centerHub);

      const centerGoldCollar = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.16, 1.5, 10, 24), goldLeafMat);
      centerGoldCollar.rotation.x = Math.PI / 2;
      centerGoldCollar.position.y = -11;
      group.add(centerGoldCollar);

      villaGroup.add(group);
    };

    // Apply luxury stucco ceiling coffers across all 6 interior zones
    addLuxuryCeilingZone(-900, 0, 960, 1060);      // 1. Entrance & Reception
    addLuxuryCeilingZone(100, 0, 960, 1060);       // 2. Main Living Room
    addLuxuryCeilingZone(100, 1025, 960, 910);     // 3. Kitchen & Dining Area
    addLuxuryCeilingZone(-900, 1025, 960, 910);    // 6. Conversation & Social Lounge
    addLuxuryCeilingZone(-900, -1050, 960, 960);   // 5. Master Bedroom Suite
    addLuxuryCeilingZone(100, -1050, 960, 960);    // Dressing & Makeup Suite

    // Sculpted stucco ceiling medallions centered directly above every chandelier & pendant
    addStuccoMedallion(80, -220, 96);     // Main Living Room North Chandelier
    addStuccoMedallion(80, 260, 88);      // Main Living Room South Chandelier
    addStuccoMedallion(-900, 0, 92);      // Entrance & Reception Grand Chandelier
    addStuccoMedallion(-900, 1025, 84);   // Social Lounge Chandelier
    addStuccoMedallion(250, 1260, 62);    // Dining Table Pendant
    addStuccoMedallion(-80, 1020, 60);    // Kitchen Island Pendant
    addStuccoMedallion(-900, -1050, 74);  // Master Bedroom Ceiling Lamp
    addStuccoMedallion(100, -1050, 74);   // Dressing Suite Ceiling Lamp

    // Sculpted 3D wall boiserie relief frames, dado rails, and gilded baseboards over luxury wallpaper
    const addBoiserieBay = (cx: number, wallZ: number, dirZ: 1 | -1, bayW: number) => {
      const zOut = wallZ + dirZ * 1.5;
      const zGold = wallZ + dirZ * 2.4;
      const bar = 6;
      const yMin = 114;
      const yMax = 324;
      const midY = (yMin + yMax) * 0.5;
      const hSpan = yMax - yMin;
      // Outer sculpted stucco relief frame
      addDetailBox(cx, yMax, zOut, bayW, bar, 3, stuccoTrimMat);
      addDetailBox(cx, yMin, zOut, bayW, bar, 3, stuccoTrimMat);
      addDetailBox(cx - bayW / 2 + bar / 2, midY, zOut, bar, hSpan - bar * 2, 3, stuccoTrimMat);
      addDetailBox(cx + bayW / 2 - bar / 2, midY, zOut, bar, hSpan - bar * 2, 3, stuccoTrimMat);
      // Inner 24K gold-leaf fillet trim
      const innerW = bayW - 20;
      const innerH = hSpan - 20;
      addDetailBox(cx, midY + innerH / 2, zGold, innerW, 2.2, 2, goldLeafMat);
      addDetailBox(cx, midY - innerH / 2, zGold, innerW, 2.2, 2, goldLeafMat);
      addDetailBox(cx - innerW / 2 + 1, midY, zGold, 2.2, innerH, 2, goldLeafMat);
      addDetailBox(cx + innerW / 2 - 1, midY, zGold, 2.2, innerH, 2, goldLeafMat);
    };

    const addWallDadoAndSkirting = (cx: number, wallZ: number, dirZ: 1 | -1, spanW: number) => {
      addDetailBox(cx, 7, wallZ + dirZ * 1.8, spanW, 14, 3.6, stuccoMat);
      addDetailBox(cx, 15, wallZ + dirZ * 2.2, spanW, 2.2, 2, goldLeafMat);
      addDetailBox(cx, 94, wallZ + dirZ * 2.0, spanW, 5, 4, stuccoTrimMat);
      addDetailBox(cx, 97, wallZ + dirZ * 2.4, spanW, 1.8, 2, goldLeafMat);
    };

    // Main Living Room North Wall (z=-538, facing +Z)
    addWallDadoAndSkirting(100, -538, 1, 960);
    for (const bx of [-260, -20, 220, 440]) addBoiserieBay(bx, -538, 1, 175);

    // Master Bedroom & Dressing Suite South Wall (z=-562, facing -Z)
    addWallDadoAndSkirting(-400, -562, -1, 1960);
    for (const bx of [-1240, -960, -340, -60, 420]) addBoiserieBay(bx, -562, -1, 175);

    // Master Bedroom North Wall (z=-1538, facing +Z)
    addWallDadoAndSkirting(-600, -1538, 1, 1560);
    for (const bx of [-1220, -900, -580, -260, 40]) addBoiserieBay(bx, -1538, 1, 180);

    // Social Lounge North Wall (z=562, facing +Z) & South Wall (z=1488, facing -Z)
    addWallDadoAndSkirting(-906, 562, 1, 960);
    for (const bx of [-1220, -990, -560]) addBoiserieBay(bx, 562, 1, 165);
    addWallDadoAndSkirting(-400, 1488, -1, 1960);
    for (const bx of [-1220, -920, -600, -220, 100, 420]) addBoiserieBay(bx, 1488, -1, 185);

    // Architectural wall panel rhythm and stone skirting.
    for (const z of [-1280,-920,-560,-200,160,520,880,1240]) {
      addDetailBox(-1750,150,z,12,230,260,walnutMat);
      addDetailBox(-1740,34,z,10,22,280,brassTrim);
    }
    for (const x of [-1450,-1050,-650,-250,150,550]) {
      addDetailBox(x,150,1688,300,230,10,walnutMat);
      addDetailBox(x,34,1680,300,22,8,brassTrim);
    }

    // Stone-clad feature wall and linear electric fireplace in the living salon.
    addDetailBox(520,175,-520,24,300,760,travertineMat);
    addDetailBox(500,42,-520,38,12,680,darkBronze);
    addDetailBox(500,82,-520,18,48,560,new THREE.MeshStandardMaterial({color:0x101316,emissive:0xff6a22,emissiveIntensity:0.28}));
    // Floor inlays and large-format stone tile joints.
    for(let x=-1320;x<=520;x+=460) addDetailBox(x,-0.5,0,2,1,2980,new THREE.MeshStandardMaterial({color:0x9e8d7b,roughness:0.7}));
    for(let z=-1320;z<=1320;z+=460) addDetailBox(-400,-0.4,z,1980,1,2,new THREE.MeshStandardMaterial({color:0x9e8d7b,roughness:0.7}));

    // Furnishings, chandeliers, wall sconces, light switches, and wall outlets are exclusively
    // imported real-world CC0 GLB 3D models. No primitive-geometry furniture fallback is permitted.
    interface FurnitureLoadOptions {
      mountType?: 'floor' | 'ceiling' | 'wall';
      targetY?: number;
      collidable?: boolean;
      category?: string;
      actionMessage?: string;
      lightGroup?: string;
      lightIntensity?: number;
      quiet?: boolean;
    }

    const loadRealFurniture = (
      name: string,
      url: string,
      position: [number, number, number],
      rotationY = 0,
      scale = 100,
      resources: Record<string, string> = {},
      options: FurnitureLoadOptions = {}
    ) => {
      const mountType = options.mountType ?? 'floor';
      const collidable = options.collidable ?? (mountType === 'floor');
      const manager = new THREE.LoadingManager();
      manager.setURLModifier((requestedUrl) => {
        const fileName = decodeURIComponent(requestedUrl.split('/').pop() || requestedUrl);
        return resources[fileName] || requestedUrl;
      });
      const gltfLoader = new GLTFLoader(manager);
      gltfLoader.setCrossOrigin('anonymous');
      gltfLoader.load(
        url,
        (gltf) => {
          const model = gltf.scene;
          model.name = name;
          model.scale.setScalar(scale);
          const baseModelScale = model.scale.clone();
          model.position.set(position[0], position[1], position[2]);
          model.rotation.y = rotationY;
          const emitters: THREE.MeshStandardMaterial[] = [];
          model.traverse((node) => {
            if (node instanceof THREE.Mesh) {
              node.castShadow = mountType === 'floor';
              node.receiveShadow = true;
              node.frustumCulled = true;
              if (options.lightIntensity && node.material instanceof THREE.MeshStandardMaterial) {
                emitters.push(node.material);
              }
            }
          });
          model.updateMatrixWorld(true);
          const bounds = new THREE.Box3().setFromObject(model);
          if (bounds.isEmpty() || bounds.getSize(new THREE.Vector3()).length() < 1) {
            console.warn('[Reality Villa] Invalid GLB furniture bounds:', name);
            return;
          }

          if (mountType === 'ceiling') {
            const ceilingY = options.targetY ?? position[1];
            model.position.y += ceilingY - bounds.max.y;
          } else if (mountType === 'wall') {
            const centerY = (bounds.min.y + bounds.max.y) * 0.5;
            model.position.y += (options.targetY ?? position[1]) - centerY;
            const normRot = Math.atan2(Math.sin(rotationY), Math.cos(rotationY));
            if (Math.abs(normRot) < 0.25) {
              model.position.z += position[2] - bounds.min.z;
            } else if (Math.abs(Math.abs(normRot) - Math.PI) < 0.25) {
              model.position.z += position[2] - bounds.max.z;
            } else if (Math.abs(normRot - Math.PI / 2) < 0.25) {
              model.position.x += position[0] - bounds.min.x;
            } else if (Math.abs(normRot + Math.PI / 2) < 0.25) {
              model.position.x += position[0] - bounds.max.x;
            }
          } else {
            // Normalize imported glTF origin to the villa floor while preserving its authored proportions.
            model.position.y -= bounds.min.y;
          }

          const defaultPos: [number, number, number] = [model.position.x, model.position.y, model.position.z];

          if (mountType === 'floor') {
            try {
              const savedRaw = window.localStorage.getItem(furnitureLayoutStorageKey);
              if (savedRaw) {
                const savedLayout = JSON.parse(savedRaw) as Record<string, { x?: number; y?: number; z?: number; rotationY?: number; scale?: number; supportName?: string | null }>;
                const saved = savedLayout[name];
                if (saved && typeof saved.x === 'number' && Number.isFinite(saved.x) && typeof saved.z === 'number' && Number.isFinite(saved.z) && typeof saved.rotationY === 'number' && Number.isFinite(saved.rotationY)) {
                  model.position.x = saved.x;
                  model.position.z = saved.z;
                  if (typeof saved.y === 'number' && Number.isFinite(saved.y)) model.position.y = saved.y;
                  model.rotation.y = saved.rotationY;
                  if (typeof saved.scale === 'number' && Number.isFinite(saved.scale)) model.scale.multiplyScalar(THREE.MathUtils.clamp(saved.scale, 0.35, 2.5));
                }
              }
            } catch (error) {
              console.warn('[Reality Villa] Saved furniture layout is invalid; using default placement.', error);
            }
          }

          model.updateMatrixWorld(true);
          villaGroup.add(model);
          const worldBounds = new THREE.Box3().setFromObject(model);

          if (options.lightIntensity && options.lightIntensity > 0) {
            const center = worldBounds.getCenter(new THREE.Vector3());
            const pointLight = new THREE.PointLight(0xffdca8, options.lightIntensity, 1250, 0);
            pointLight.position.set(center.x, mountType === 'ceiling' ? worldBounds.min.y - 12 : center.y, center.z);
            scene.add(pointLight);
            fixtureLightsRef.current.push({
              light: pointLight,
              group: options.lightGroup ?? 'all',
              baseIntensity: options.lightIntensity,
              enabled: true,
              emitters
            });
          }

          const savedSupport = (() => { try { const raw = window.localStorage.getItem(furnitureLayoutStorageKey); return raw ? (JSON.parse(raw) as Record<string, { supportName?: string | null }>)[name]?.supportName ?? null : null; } catch { return null; } })();
          propsRef.current.push({
            name,
            category: options.category ?? 'Imported CC0 Furniture',
            pos: [model.position.x, model.position.y, model.position.z],
            box: worldBounds,
            mesh: model,
            isActivated: false,
            actionMessage: options.actionMessage ?? 'Inspected imported furniture asset.',
            initialPos: defaultPos,
            initialRotationY: rotationY,
            initialScale: baseModelScale,
            supportName: savedSupport,
            collidable,
            lightGroup: options.lightGroup,
            mountType
          });
          if (!options.quiet) {
            showFeedback(`3D asset loaded: ${name}`);
          }
        },
        undefined,
        (error) => {
          console.warn(`[Reality Villa] GLB could not be loaded: ${name}`, error);
        }
      );
    };

    // Main living room: verified single-file Mint GLBs (CC0 1.0), with embedded PBR textures.
    // The CDN endpoints were checked for model/gltf-binary, byte-range support and CORS.
    loadRealFurniture(
      'Mid-Century Armchair — Main Living Room · CC0',
      'https://cdn.mint.gg/owned-artifacts/841847e7c55c9317e794197687afa86c17f40d6aa40d994d3bbbc3dee6dede07',
      [250, 0, 10],
      -Math.PI * 0.5,
      55
    );
    loadRealFurniture(
      'Modern Arm Chair 01 — Social Lounge',
      'https://image3d.io/models/files/modern-arm-chair-01/modern-arm-chair-01.glb',
      [-930, 0, 900],
      Math.PI * 0.72
    );
    loadRealFurniture(
      'Wooden Table 02 — Poly Haven',
      'https://image3d.io/models/files/wooden-table-02/wooden-table-02.glb',
      [250, 0, 1320],
      Math.PI * 0.5
    );
    loadRealFurniture(
      'Wooden Display Shelves 01 — Poly Haven',
      'https://image3d.io/models/files/wooden-display-shelves-01/wooden-display-shelves-01.glb',
      [-1550, 0, -1050],
      Math.PI
    );

    // Curated living-room set: beige upholstery, warm walnut-toned timber and pale marble.
    // All four assets are single-file GLB 2.0 with embedded PBR textures and CC0 1.0 terms.
    loadRealFurniture(
      'Beige Three-Seat Sofa — Main Living Room · CC0',
      'https://cdn.mint.gg/owned-artifacts/d1d3217efc8735f9a2af1183b753145da02687d98370f3b348793dca1dc645bc',
      [0, 0, -160],
      Math.PI,
      100
    );
    loadRealFurniture(
      'Marble Coffee Table — Main Living Room · CC0',
      'https://mint.gg/examples/library-imports/round-marble-coffee-table.glb',
      [0, 0, 75],
      0,
      100
    );
    loadRealFurniture(
      'Mid-Century Armchair — Main Living Room · CC0',
      'https://cdn.mint.gg/owned-artifacts/841847e7c55c9317e794197687afa86c17f40d6aa40d994d3bbbc3dee6dede07',
      [-205, 0, 45],
      Math.PI * 0.5,
      55
    );
    loadRealFurniture(
      'TV Stand Cabinet — Main Living Room · CC0',
      'https://cdn.mint.gg/owned-artifacts/04ed946850f026b85875e0471f30c01166f50aba193f84d3711348cf0841391a',
      [410, 0, -520],
      Math.PI * 0.5,
      100
    );
    loadRealFurniture(
      'Sofa 01 — Conversation Lounge',
      'https://image3d.io/models/files/sofa-01/sofa-01.glb',
      [-1080, 0, 1180],
      Math.PI * 0.5
    );
    loadRealFurniture(
      'Modern Arm Chair 01 — Entrance Reception',
      'https://image3d.io/models/files/modern-arm-chair-01/modern-arm-chair-01.glb',
      [-1450, 0, -250],
      Math.PI * 0.5
    );
    loadRealFurniture(
      'Modern Arm Chair 01 — Poolside',
      'https://image3d.io/models/files/modern-arm-chair-01/modern-arm-chair-01.glb',
      [1900, 0, -180],
      -Math.PI * 0.25
    );
    loadRealFurniture(
      'Modern Arm Chair 01 — Outdoor Recreation',
      'https://image3d.io/models/files/modern-arm-chair-01/modern-arm-chair-01.glb',
      [1320, 0, -1250],
      Math.PI * 0.75
    );
    loadRealFurniture(
      'Wooden Table 02 — Garden Side Table',
      'https://image3d.io/models/files/wooden-table-02/wooden-table-02.glb',
      [2220, 0, 420],
      Math.PI * 0.25
    );
    loadRealFurniture(
      'Wooden Display Shelves 01 — Dressing Suite',
      'https://image3d.io/models/files/wooden-display-shelves-01/wooden-display-shelves-01.glb',
      [-1450, 0, -1320],
      Math.PI * 0.5
    );

    // Additional CC0 furniture pass — kitchen, dining, private suite and pool.
    // These are actual downloadable GLB files from individual Mint model pages.
    // Positions are provisional zone placements; final arrangement remains user-controlled.
    loadRealFurniture(
      'Dining Table Set — Kitchen & Dining · CC0',
      'https://mint.gg/free-3d-models/download/dining-table-set',
      [250, 0, 1260],
      Math.PI * 0.5,
      100
    );
    loadRealFurniture(
      'White Top Freezer Refrigerator — Kitchen · CC0',
      'https://mint.gg/free-3d-models/download/white-top-freezer-refrigerator',
      [430, 0, 790],
      Math.PI * 0.5,
      100
    );
    loadRealFurniture(
      'King Size Bed — Master Suite · CC0',
      'https://mint.gg/free-3d-models/download/king-size-bed',
      [-900, 0, -1050],
      0,
      100
    );
    loadRealFurniture(
      'Modern Freestanding Bathtub — Private Suite · CC0',
      'https://mint.gg/free-3d-models/download/modern-freestanding-bathtub',
      [-1430, 0, -1280],
      Math.PI * 0.5,
      100
    );
    loadRealFurniture(
      'Pedestal Bathroom Sink — Private Suite · CC0',
      'https://mint.gg/free-3d-models/download/pedestal-bathroom-sink',
      [-1190, 0, -1450],
      Math.PI,
      100
    );
    loadRealFurniture(
      'Wooden Sun Lounger — Pool Deck · CC0',
      'https://mint.gg/free-3d-models/download/wooden-sun-lounger',
      [1950, 0, -330],
      Math.PI * 0.5,
      100
    );
    loadRealFurniture(
      'Wooden Sun Lounger — Pool Deck 02 · CC0',
      'https://mint.gg/free-3d-models/download/wooden-sun-lounger',
      [1950, 0, 500],
      -Math.PI * 0.5,
      100
    );
    loadRealFurniture(
      'Fiddle Leaf Fig in Pot — Main Living Room · CC0',
      'https://mint.gg/free-3d-models/download/fiddle-leaf-fig-in-pot',
      [430, 0, -350],
      0,
      100
    );
    loadRealFurniture(
      'Areca Palm in White Planter — Social Lounge · CC0',
      'https://mint.gg/free-3d-models/download/areca-palm-in-white-planter',
      [-1450, 0, 1240],
      Math.PI * 0.25,
      100
    );

    // --- Real 3D CC0 GLB Chandeliers, Ceiling Lights, Wall Sconces & Floor Lamps ---
    const CRYSTAL_CHANDELIER_GLB = 'https://cdn.mint.gg/owned-artifacts/881a81c930aa343c6d8dd3c66c54f3216ba062165b058077b322dc630c39c5e2';
    const CRYSTAL_BRASS_CHANDELIER_GLB = 'https://mint.gg/examples/library-imports/crystal-brass-chandelier.glb';
    const BRASS_CHANDELIER_GLB = 'https://mint.gg/examples/library-imports/brass-chandelier.glb';
    const PENDANT_CEILING_LIGHT_GLB = 'https://cdn.mint.gg/owned-artifacts/ef9ef4d9a959c10e653892543a0459400d4ce35f69949835bdaa06e106d22149';
    const GLOBE_CEILING_LAMP_GLB = 'https://mint.gg/examples/library-imports/globe-ceiling-lamp.glb';
    const MODERN_FLOOR_LAMP_GLB = 'https://cdn.mint.gg/owned-artifacts/65c8bb0a8386fbb3398fba39a65fb52b7163667610d7074b5ca606fb1df8128e';
    const BRASS_WALL_SCONCE_GLB = 'https://mint.gg/examples/library-imports/brass-industrial-wall-sconce.glb';
    const LIGHT_SWITCH_GLB = 'https://cdn.mint.gg/owned-artifacts/02f0ec13a1149c9bfb33127cd27cec805587f151bedfeffdce31bab463cbc812';
    const WALL_POWER_OUTLET_GLB = 'https://cdn.mint.gg/owned-artifacts/55861664bdb6a9ff2e0f9b613359806e1de961bbc262cdc355b1c1f5350c4cd3';

    loadRealFurniture(
      'Crystal Chandelier — Main Living Room · CC0',
      CRYSTAL_CHANDELIER_GLB,
      [80, 354, -220],
      0,
      72,
      {},
      { mountType: 'ceiling', targetY: 354, collidable: false, category: 'Chandelier', lightGroup: 'living', lightIntensity: 1.9, actionMessage: 'Toggled Living Room Crystal Chandelier.' }
    );
    loadRealFurniture(
      'Crystal Brass Chandelier — Living Salon South · CC0',
      CRYSTAL_BRASS_CHANDELIER_GLB,
      [80, 354, 260],
      0,
      105,
      {},
      { mountType: 'ceiling', targetY: 354, collidable: false, category: 'Chandelier', lightGroup: 'living', lightIntensity: 1.6, actionMessage: 'Toggled Living Salon Crystal Brass Chandelier.' }
    );
    loadRealFurniture(
      'Brass Chandelier — Entrance Reception · CC0',
      BRASS_CHANDELIER_GLB,
      [-900, 354, 0],
      0,
      115,
      {},
      { mountType: 'ceiling', targetY: 354, collidable: false, category: 'Chandelier', lightGroup: 'entrance', lightIntensity: 1.8, actionMessage: 'Toggled Reception Grand Brass Chandelier.' }
    );
    loadRealFurniture(
      'Crystal Brass Chandelier — Social Lounge · CC0',
      CRYSTAL_BRASS_CHANDELIER_GLB,
      [-900, 354, 1025],
      0,
      100,
      {},
      { mountType: 'ceiling', targetY: 354, collidable: false, category: 'Chandelier', lightGroup: 'lounge', lightIntensity: 1.7, actionMessage: 'Toggled Social Lounge Chandelier.' }
    );
    loadRealFurniture(
      'Pendant Ceiling Light — Dining Table · CC0',
      PENDANT_CEILING_LIGHT_GLB,
      [250, 354, 1260],
      0,
      52,
      {},
      { mountType: 'ceiling', targetY: 354, collidable: false, category: 'Chandelier', lightGroup: 'kitchen', lightIntensity: 1.5, actionMessage: 'Toggled Dining Table Pendant Light.' }
    );
    loadRealFurniture(
      'Pendant Ceiling Light — Kitchen Island · CC0',
      PENDANT_CEILING_LIGHT_GLB,
      [-80, 354, 1020],
      0,
      48,
      {},
      { mountType: 'ceiling', targetY: 354, collidable: false, category: 'Chandelier', lightGroup: 'kitchen', lightIntensity: 1.5, actionMessage: 'Toggled Kitchen Pendant Light.' }
    );
    loadRealFurniture(
      'Globe Ceiling Lamp — Master Bedroom · CC0',
      GLOBE_CEILING_LAMP_GLB,
      [-900, 354, -1050],
      0,
      85,
      {},
      { mountType: 'ceiling', targetY: 354, collidable: false, category: 'Chandelier', lightGroup: 'bedroom', lightIntensity: 1.5, actionMessage: 'Toggled Master Suite Ceiling Lamp.' }
    );
    loadRealFurniture(
      'Globe Ceiling Lamp — Dressing Suite · CC0',
      GLOBE_CEILING_LAMP_GLB,
      [100, 354, -1050],
      0,
      85,
      {},
      { mountType: 'ceiling', targetY: 354, collidable: false, category: 'Chandelier', lightGroup: 'bedroom', lightIntensity: 1.5, actionMessage: 'Toggled Dressing Suite Ceiling Lamp.' }
    );
    loadRealFurniture(
      'Modern Floor Lamp — Living Room · CC0',
      MODERN_FLOOR_LAMP_GLB,
      [-260, 0, -240],
      Math.PI * 0.25,
      92,
      {},
      { mountType: 'floor', collidable: true, category: 'Floor Lamp', lightGroup: 'living', lightIntensity: 1.0, actionMessage: 'Toggled Living Room Floor Lamp.' }
    );
    loadRealFurniture(
      'Modern Floor Lamp — Social Lounge · CC0',
      MODERN_FLOOR_LAMP_GLB,
      [-1280, 0, 1340],
      Math.PI * 0.5,
      92,
      {},
      { mountType: 'floor', collidable: true, category: 'Floor Lamp', lightGroup: 'lounge', lightIntensity: 1.0, actionMessage: 'Toggled Social Lounge Floor Lamp.' }
    );

    // Wall Sconces (3D CC0 GLB)
    const wallSconces: Array<{ name: string; pos: [number, number, number]; rot: number; group: string }> = [
      { name: 'Brass Wall Sconce — Living West North · CC0', pos: [-388, 200, -210], rot: Math.PI / 2, group: 'living' },
      { name: 'Brass Wall Sconce — Living West South · CC0', pos: [-388, 200, 210], rot: Math.PI / 2, group: 'living' },
      { name: 'Brass Wall Sconce — Entrance North · CC0', pos: [-1388, 200, -305], rot: Math.PI / 2, group: 'entrance' },
      { name: 'Brass Wall Sconce — Entrance South · CC0', pos: [-1388, 200, 305], rot: Math.PI / 2, group: 'entrance' },
    ];
    for (const sc of wallSconces) {
      loadRealFurniture(
        sc.name,
        BRASS_WALL_SCONCE_GLB,
        sc.pos,
        sc.rot,
        100,
        {},
        { mountType: 'wall', targetY: sc.pos[1], collidable: false, category: 'Wall Sconce', lightGroup: sc.group, lightIntensity: 0.9, quiet: true, actionMessage: 'Toggled Wall Sconce.' }
      );
    }

    // --- Real 3D CC0 GLB Light Switches (کلیدهای برق سه‌بعدی متصل به لوسترها) ---
    const lightSwitches: Array<{ name: string; pos: [number, number, number]; rot: number; group: string }> = [
      { name: 'Light Switch — Entrance Reception · CC0', pos: [-1388, 128, 220], rot: Math.PI / 2, group: 'entrance' },
      { name: 'Light Switch — Entrance Foyer North · CC0', pos: [-1388, 128, -220], rot: Math.PI / 2, group: 'entrance' },
      { name: 'Light Switch — Entrance to Living · CC0', pos: [-412, 128, -200], rot: -Math.PI / 2, group: 'entrance' },
      { name: 'Light Switch — Main Living Room · CC0', pos: [-388, 128, -200], rot: Math.PI / 2, group: 'living' },
      { name: 'Light Switch — Kitchen Archway · CC0', pos: [340, 128, 562], rot: 0, group: 'kitchen' },
      { name: 'Light Switch — Kitchen West · CC0', pos: [-388, 128, 720], rot: Math.PI / 2, group: 'kitchen' },
      { name: 'Light Switch — Social Lounge · CC0', pos: [-780, 128, 562], rot: 0, group: 'lounge' },
      { name: 'Light Switch — Master Bedroom · CC0', pos: [-620, 128, -562], rot: Math.PI, group: 'bedroom' },
      { name: 'Light Switch — Dressing Suite · CC0', pos: [180, 128, -562], rot: Math.PI, group: 'bedroom' },
    ];
    for (const sw of lightSwitches) {
      loadRealFurniture(
        sw.name,
        LIGHT_SWITCH_GLB,
        sw.pos,
        sw.rot,
        8.5,
        {},
        { mountType: 'wall', targetY: sw.pos[1], collidable: false, category: 'Electrical Switch', lightGroup: sw.group, quiet: true, actionMessage: `Switched ${sw.group} chandelier lighting.` }
      );
    }

    // --- Real 3D CC0 GLB Wall Power Outlets (پریزهای برق دیواری سه‌بعدی) ---
    const powerOutlets: Array<{ name: string; pos: [number, number, number]; rot: number }> = [
      { name: 'Power Outlet — Entrance Reception · CC0', pos: [-1388, 38, 390], rot: Math.PI / 2 },
      { name: 'Power Outlet — Living Room TV Media · CC0', pos: [260, 42, -538], rot: 0 },
      { name: 'Power Outlet — Living Room North Wall · CC0', pos: [-180, 38, -538], rot: 0 },
      { name: 'Power Outlet — Living Room South Wall · CC0', pos: [80, 38, 538], rot: Math.PI },
      { name: 'Power Outlet — Living Room West Wall · CC0', pos: [-388, 38, 210], rot: Math.PI / 2 },
      { name: 'Power Outlet — Kitchen Backsplash East · CC0', pos: [120, 115, 562], rot: 0 },
      { name: 'Power Outlet — Kitchen Backsplash West · CC0', pos: [-180, 115, 562], rot: 0 },
      { name: 'Power Outlet — Kitchen Counter West · CC0', pos: [-388, 110, 820], rot: Math.PI / 2 },
      { name: 'Power Outlet — Dining South Wall · CC0', pos: [420, 38, 1488], rot: Math.PI },
      { name: 'Power Outlet — Social Lounge East · CC0', pos: [-412, 38, 760], rot: -Math.PI / 2 },
      { name: 'Power Outlet — Social Lounge South · CC0', pos: [-920, 38, 1488], rot: Math.PI },
      { name: 'Power Outlet — Master Bedroom South · CC0', pos: [-1080, 38, -562], rot: Math.PI },
      { name: 'Power Outlet — Master Bedroom Bedside · CC0', pos: [-1050, 55, -1538], rot: 0 },
      { name: 'Power Outlet — Dressing Suite Vanity · CC0', pos: [40, 105, -562], rot: Math.PI },
    ];
    for (const out of powerOutlets) {
      loadRealFurniture(
        out.name,
        WALL_POWER_OUTLET_GLB,
        out.pos,
        out.rot,
        8.5,
        {},
        { mountType: 'wall', targetY: out.pos[1], collidable: false, category: 'Electrical Outlet', quiet: true, actionMessage: '220V/16A AC Grounded Wall Power Outlet (Active).' }
      );
    }

    // Doors
    const createDoor = (name: string, px: number, py: number, pz: number, w: number, h: number, d: number, mat: THREE.Material, isOpen: boolean) => {
      const mesh = addBox(px, py, pz, w, h, d, mat, !isOpen);
      const box = new THREE.Box3().setFromObject(mesh);
      doorsRef.current.push({ name, pos: [px, py, pz], isOpen, box, mesh });
    };

    createDoor('Main Living Glass Doors', -388, 130, 0, 16, 260, 260, glassMat, true);
    createDoor('Social Lounge Acoustic Doors', -388, 130, 1010, 16, 260, 260, woodenDoorMat, false);
    createDoor('Pool Terrace Glass Sliders', 588, 130, 0, 16, 260, 440, glassMat, true);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (arrangeModeRef.current && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
        return;
      }
      const k = stateRef.current.keys;
      if (e.code === 'KeyW' || e.code === 'ArrowUp') k.w = true;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') k.s = true;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') k.a = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') k.d = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') k.shift = true;
      if (e.code === 'KeyV') {
        const nextMode = stateRef.current.cameraMode === '1P' ? '3P' : '1P';
        stateRef.current.cameraMode = nextMode;
        setCameraMode(nextMode);
        showFeedback(`Switched to ${nextMode} camera mode`);
      }
      if (e.code === 'KeyL') {
        const nextNight = !stateRef.current.isNight;
        stateRef.current.isNight = nextNight;
        setIsNight(nextNight);
        showFeedback(nextNight ? 'Switched to Night lighting' : 'Switched to Daylight');
      }
      if (e.code === 'KeyH') {
        stateRef.current.pos.set(-1240, 0, 0);
        showFeedback('Returned to Main Entrance & Reception');
      }
      if (e.code === 'KeyE') handleInteract();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = stateRef.current.keys;
      if (e.code === 'KeyW' || e.code === 'ArrowUp') k.w = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') k.s = false;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') k.a = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') k.d = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') k.shift = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    const handlePointerMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== container) return;
      const sensitivity = 0.0028;
      stateRef.current.yaw -= e.movementX * sensitivity;
      stateRef.current.pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, stateRef.current.pitch - e.movementY * sensitivity));
    };

    const handleCanvasClick = () => {
      if (touchCapable || arrangeModeRef.current) return;
      if (document.pointerLockElement !== container) {
        void container.requestPointerLock().catch(() => {
          showFeedback('Mouse capture unavailable. Use click-and-drag to look around.');
        });
      }
    };

    const handlePointerLockChange = () => {
      setIsPointerLocked(document.pointerLockElement === container);
    };

    container.addEventListener('click', handleCanvasClick);
    document.addEventListener('mousemove', handlePointerMove);
    document.addEventListener('pointerlockchange', handlePointerLockChange);

    // Android multi-touch controls. One pointer on the left half moves;
    // one pointer on the right half rotates the camera. Pinch gestures are disabled on this canvas.
    const canvas = renderer.domElement;
    const furnitureRaycaster = new THREE.Raycaster();
    const furnitureDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    let furnitureDrag: { pointerId: number; prop: InteractivePropItem; offset: THREE.Vector3; startPosition: THREE.Vector3; startRotation: number } | null = null;
    const arrangeCamera = arrangeCameraRef.current;
    let arrangeLookPointer: number | null = null;
    let arrangeLookLast = { x: 0, y: 0 };
    const arrangePointers = new Map<number, { x: number; y: number }>();
    let pinchDistance: number | null = null;
    const setFurnitureRay = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      furnitureRaycaster.setFromCamera(new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      ), camera);
    };
    const handleFurniturePointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;

      setFurnitureRay(event);
      const intersections = furnitureRaycaster.intersectObjects([
        ...propsRef.current.map((prop) => prop.mesh),
        ...doorsRef.current.map((door) => door.mesh),
      ], true);
      let hitProp: InteractivePropItem | undefined;
      let hitDoor: (typeof doorsRef.current)[number] | undefined;
      for (const hit of intersections) {
        let node: THREE.Object3D | null = hit.object;
        while (node && !hitProp && !hitDoor) {
          hitProp = propsRef.current.find((prop) => prop.mesh === node);
          hitDoor = doorsRef.current.find((door) => door.mesh === node);
          node = node.parent;
        }
        if (hitProp || hitDoor) break;
      }

      // Imported GLB meshes can have small gaps between child meshes. If the
      // precise triangle ray misses, use the continuously refreshed world AABB
      // as a forgiving touch target and choose the nearest intersected object.
      if (!hitProp && !hitDoor) {
        let nearestDistance = Number.POSITIVE_INFINITY;
        const hitPoint = new THREE.Vector3();
        for (const prop of propsRef.current) {
          const point = furnitureRaycaster.ray.intersectBox(prop.box, hitPoint);
          if (!point) continue;
          const distance = furnitureRaycaster.ray.origin.distanceTo(point);
          if (distance < nearestDistance) {
            nearestDistance = distance;
            hitProp = prop;
          }
        }
      }

      if (!hitProp && !hitDoor) return;
      // Only consume the pointer after a real scene object has been hit. Empty
      // space remains available to the camera-look handler on touch screens.
      event.preventDefault();
      event.stopImmediatePropagation();

      if (hitDoor) {
        selectedPropRef.current = null;
        selectedDoorRef.current = hitDoor;
        setShowObjectActions(true);
        setShowMoveActions(false);
        editSnapshotRef.current = null;
        setSelectedFurnitureName(null);
        setSelectedDoorName(hitDoor.name);
        arrangeModeRef.current = false;
        setIsArrangeMode(false);
        showFeedback(`Selected ${hitDoor.name}`);
        return;
      }
      if (!hitProp) {
        if (arrangeModeRef.current) return;
        selectedPropRef.current = null;
        selectedDoorRef.current = null;
        setShowObjectActions(false);
        setShowMoveActions(false);
        editSnapshotRef.current = null;
        setSelectedFurnitureName(null);
        setSelectedDoorName(null);
        arrangeModeRef.current = false;
        setIsArrangeMode(false);
        return;
      }

      if (selectedPropRef.current !== hitProp && !arrangeModeRef.current) {
        selectedPropRef.current = hitProp;
        selectedDoorRef.current = null;
        setShowObjectActions(true);
        setShowMoveActions(false);
        editSnapshotRef.current = null;
        setSelectedFurnitureName(hitProp.name);
        setSelectedDoorName(null);
        setSelectedFurnitureScale(Math.round((hitProp.mesh.scale.x / (hitProp.initialScale.x || 1)) * 100));
        arrangeModeRef.current = false;
        setIsArrangeMode(false);
        showFeedback(`Selected ${hitProp.name}`);
        return;
      }

      if (!arrangeModeRef.current) {
        setShowObjectActions(true);
        showFeedback(`${hitProp.name} selected.`);
        return;
      }

      // In arrange mode, touching any furniture selects and starts dragging it
      // in the same gesture; it must never toggle arrange mode off.
      selectedPropRef.current = hitProp;
      selectedDoorRef.current = null;
      setSelectedFurnitureName(hitProp.name);
      setSelectedDoorName(null);
      setShowObjectActions(true);
      setShowMoveActions(true);
      const planePoint = new THREE.Vector3();
      furnitureDragPlane.constant = -hitProp.mesh.position.y;
      if (!furnitureRaycaster.ray.intersectPlane(furnitureDragPlane, planePoint)) {
        showFeedback('Could not start moving this object from the current view.');
        return;
      }
      furnitureDrag = {
        pointerId: event.pointerId,
        prop: hitProp,
        offset: new THREE.Vector3(hitProp.mesh.position.x - planePoint.x, 0, hitProp.mesh.position.z - planePoint.z),
        startPosition: hitProp.mesh.position.clone(),
        startRotation: hitProp.mesh.rotation.y
      };
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        showFeedback('Touch capture unavailable. Try dragging with a steady press.');
      }
      showFeedback(`Moving ${hitProp.name} — drag to reposition it.`);
    };
    const handleFurniturePointerMove = (event: PointerEvent) => {
      if (!arrangeModeRef.current) return;
      if (arrangeLookPointer === event.pointerId) {
        event.preventDefault();
        const dx = event.clientX - arrangeLookLast.x;
        const dy = event.clientY - arrangeLookLast.y;
        arrangeLookLast = { x: event.clientX, y: event.clientY };
        arrangeCamera.yaw -= dx * 0.006;
        arrangeCamera.pitch = THREE.MathUtils.clamp(arrangeCamera.pitch + dy * 0.004, 0.18, 1.35);
        return;
      }
      if (!furnitureDrag || furnitureDrag.pointerId !== event.pointerId) return;
      event.preventDefault();
      event.stopPropagation();
      setFurnitureRay(event);
      const planePoint = new THREE.Vector3();
      if (!furnitureRaycaster.ray.intersectPlane(furnitureDragPlane, planePoint)) return;
      const moving = furnitureDrag.prop;
      const previousPosition = moving.mesh.position.clone();
      moving.mesh.position.x = planePoint.x + furnitureDrag.offset.x;
      moving.mesh.position.z = planePoint.z + furnitureDrag.offset.z;
      moving.mesh.updateMatrixWorld(true);
      const movingBounds = new THREE.Box3().setFromObject(moving.mesh);
      const supportHits = furnitureRaycaster.intersectObjects(propsRef.current.filter((item) => item !== moving).map((item) => item.mesh), true);
      let support: InteractivePropItem | null = null;
      let supportTop = 0;
      for (const hit of supportHits) {
        if (!hit.face) continue;
        const worldNormal = hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();
        if (worldNormal.y < 0.65) continue;
        let owner: THREE.Object3D | null = hit.object;
        while (owner && !support) {
          support = propsRef.current.find((item) => item !== moving && item.mesh === owner) || null;
          owner = owner.parent;
        }
        if (!support) continue;
        const top = support.box.max.y;
        const size = movingBounds.getSize(new THREE.Vector3());
        const overlapX = Math.max(0, Math.min(movingBounds.max.x, support.box.max.x) - Math.max(movingBounds.min.x, support.box.min.x));
        const overlapZ = Math.max(0, Math.min(movingBounds.max.z, support.box.max.z) - Math.max(movingBounds.min.z, support.box.min.z));
        const footprintRatio = (overlapX * overlapZ) / Math.max(size.x * size.z, 1);
        if (footprintRatio < 0.3) { support = null; continue; }
        supportTop = hit.point.y;
        break;
      }
      moving.mesh.position.y += (support ? supportTop : 0) - movingBounds.min.y;
      moving.mesh.updateMatrixWorld(true);
      const candidate = new THREE.Box3().setFromObject(moving.mesh);
      if (!isFurniturePlacementValid(moving, candidate, support)) {
        moving.mesh.position.copy(previousPosition);
        moving.mesh.updateMatrixWorld(true);
        return;
      }
      const moveDelta = moving.mesh.position.clone().sub(previousPosition);
      const supportedChildren = propsRef.current.filter((item) => item.supportName === moving.name);
      const childSnapshots = supportedChildren.map((child) => ({ child, position: child.mesh.position.clone() }));
      let childrenValid = true;
      for (const entry of childSnapshots) {
        entry.child.mesh.position.add(moveDelta);
        entry.child.mesh.updateMatrixWorld(true);
        const childCandidate = new THREE.Box3().setFromObject(entry.child.mesh);
        if (!isFurniturePlacementValid(entry.child, childCandidate, moving)) {
          childrenValid = false;
          break;
        }
        entry.child.box.copy(childCandidate);
        entry.child.pos = [entry.child.mesh.position.x, entry.child.mesh.position.y, entry.child.mesh.position.z];
      }
      if (!childrenValid) {
        for (const entry of childSnapshots) {
          entry.child.mesh.position.copy(entry.position);
          entry.child.mesh.updateMatrixWorld(true);
          entry.child.box.setFromObject(entry.child.mesh);
          entry.child.pos = [entry.child.mesh.position.x, entry.child.mesh.position.y, entry.child.mesh.position.z];
        }
        moving.mesh.position.copy(previousPosition);
        moving.mesh.updateMatrixWorld(true);
        return;
      }
      moving.supportName = support?.name ?? null;
      moving.box.copy(candidate);
      moving.pos = [moving.mesh.position.x, moving.mesh.position.y, moving.mesh.position.z];
    };
    const finishFurnitureDrag = (event: PointerEvent) => {
      if (arrangeLookPointer === event.pointerId) {
        arrangeLookPointer = null;
        try { canvas.releasePointerCapture(event.pointerId); } catch { /* Optional pointer capture. */ }
        return;
      }
      if (!furnitureDrag || furnitureDrag.pointerId !== event.pointerId) return;
      const drag = furnitureDrag;
      furnitureDrag = null;
      drag.prop.mesh.updateMatrixWorld(true);
      const candidate = new THREE.Box3().setFromObject(drag.prop.mesh);
      const support = drag.prop.supportName ? propsRef.current.find((item) => item.name === drag.prop.supportName) || null : null;
      if (!isFurniturePlacementValid(drag.prop, candidate, support)) {
        drag.prop.mesh.position.copy(drag.startPosition);
        drag.prop.mesh.rotation.y = drag.startRotation;
        drag.prop.mesh.updateMatrixWorld(true);
        drag.prop.box.setFromObject(drag.prop.mesh);
        showFeedback('Placement blocked: the object would intersect another object or wall.');
      } else {
        drag.prop.box.copy(candidate);
        drag.prop.pos = [drag.prop.mesh.position.x, drag.prop.mesh.position.y, drag.prop.mesh.position.z];
        showFeedback(`Position adjusted for ${drag.prop.name}. Confirm to save.`);
      }
      try { canvas.releasePointerCapture(event.pointerId); } catch { /* Capture may already be released. */ }
    };
    canvas.addEventListener('pointerdown', handleFurniturePointerDown, { passive: false });
    canvas.addEventListener('pointermove', handleFurniturePointerMove, { passive: false });
    canvas.addEventListener('pointerup', finishFurnitureDrag);
    canvas.addEventListener('pointercancel', finishFurnitureDrag);
    const handleArrangeWheel = (event: WheelEvent) => {
      if (!arrangeModeRef.current) return;
      event.preventDefault();
      arrangeCamera.distance = THREE.MathUtils.clamp(arrangeCamera.distance + event.deltaY * 0.8, 420, 2600);
    };
    const trackArrangePointer = (event: PointerEvent) => {
      if (!arrangeModeRef.current || event.pointerType !== 'touch') return;
      arrangePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (arrangePointers.size === 2) {
        const pts = [...arrangePointers.values()];
        pinchDistance = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    };
    const moveArrangePointer = (event: PointerEvent) => {
      if (!arrangeModeRef.current || !arrangePointers.has(event.pointerId) || arrangePointers.size !== 2) return;
      arrangePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const pts = [...arrangePointers.values()];
      const nextDistance = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchDistance !== null) arrangeCamera.distance = THREE.MathUtils.clamp(arrangeCamera.distance * pinchDistance / Math.max(nextDistance, 1), 420, 2600);
      pinchDistance = nextDistance;
      event.preventDefault();
    };
    const endArrangePointer = (event: PointerEvent) => { arrangePointers.delete(event.pointerId); pinchDistance = null; };
    canvas.addEventListener('wheel', handleArrangeWheel, { passive: false });
    canvas.addEventListener('pointerdown', trackArrangePointer);
    canvas.addEventListener('pointermove', moveArrangePointer, { passive: false });
    canvas.addEventListener('pointerup', endArrangePointer);
    canvas.addEventListener('pointercancel', endArrangePointer);
    let lookPointerId: number | null = null;
    let lookLast = { x: 0, y: 0 };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      event.preventDefault();
      setIsTouchDevice(true);
      const rect = canvas.getBoundingClientRect();
      const localX = event.clientX - rect.left;
      // The visible joystick owns all movement. Touching the right side only rotates the view.
      if (localX >= rect.width * 0.42 && lookPointerId === null) {
        lookPointerId = event.pointerId;
        lookLast = { x: event.clientX, y: event.clientY };
      } else {
        return;
      }

      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture may be unavailable in older embedded browsers.
      }
    };

    const handlePointerMoveTouch = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      if (event.pointerId !== lookPointerId) return;
      event.preventDefault();

      if (event.pointerId === lookPointerId) {
        const dx = event.clientX - lookLast.x;
        const dy = event.clientY - lookLast.y;
        lookLast = { x: event.clientX, y: event.clientY };
        stateRef.current.yaw -= dx * 0.004;
        stateRef.current.pitch = Math.max(
          -Math.PI / 2.2,
          Math.min(Math.PI / 2.2, stateRef.current.pitch - dy * 0.004)
        );
      }
    };

    const releaseTouchPointer = (event: PointerEvent) => {
      if (event.pointerId === lookPointerId) {
        lookPointerId = null;
      }
    };

    canvas.addEventListener('pointerdown', handlePointerDown, { passive: false });
    canvas.addEventListener('pointermove', handlePointerMoveTouch, { passive: false });
    canvas.addEventListener('pointerup', releaseTouchPointer);
    canvas.addEventListener('pointercancel', releaseTouchPointer);
    canvas.addEventListener('lostpointercapture', releaseTouchPointer);

    const checkCollision = (targetPos: THREE.Vector3): boolean => {
      const playerRadius = 35.0;
      const playerBox = new THREE.Box3(
        new THREE.Vector3(targetPos.x - playerRadius, -100, targetPos.z - playerRadius),
        new THREE.Vector3(targetPos.x + playerRadius, 300, targetPos.z + playerRadius)
      );

      for (const box of wallBoxesRef.current) {
        if (playerBox.intersectsBox(box)) return true;
      }

      for (const door of doorsRef.current) {
        if (!door.isOpen && playerBox.intersectsBox(door.box)) return true;
      }

      for (const prop of propsRef.current) {
        if (prop.collidable !== false && playerBox.intersectsBox(prop.box)) return true;
      }

      return false;
    };

    let animationFrameId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.elapsedTime;
      const st = stateRef.current;
      villaGroup.traverse((node) => {
        if (node instanceof THREE.Mesh && node.userData.flickerPhase !== undefined) {
          const pulse = 0.82 + Math.sin(elapsed * 7 + node.userData.flickerPhase) * 0.18;
          node.scale.y = pulse;
        }
      });
      for (const prop of propsRef.current) {
        prop.mesh.updateMatrixWorld(true);
        prop.box.setFromObject(prop.mesh);
        prop.pos = [prop.mesh.position.x, prop.mesh.position.y, prop.mesh.position.z];
        if (prop.name.includes('Treadmill') && prop.isActivated) {
          prop.mesh.rotation.y = Math.sin(elapsed * 10) * 0.012;
        }
      }
      const speed = (st.keys.shift ? 650 : 350) * dt;

      const forward = new THREE.Vector3(Math.sin(st.yaw), 0, Math.cos(st.yaw));
      const right = new THREE.Vector3(Math.cos(st.yaw), 0, -Math.sin(st.yaw));

      const moveDir = new THREE.Vector3();
      if (st.keys.w) moveDir.add(forward);
      if (st.keys.s) moveDir.sub(forward);
      if (st.keys.d) moveDir.add(right);
      if (st.keys.a) moveDir.sub(right);

      if (st.touchMoveDir.lengthSq() > 0) {
        // Four-direction virtual joystick: forward/back and left/right only.
        moveDir.addScaledVector(forward, st.touchMoveDir.y);
        moveDir.addScaledVector(right, st.touchMoveDir.x);
      }

      if (moveDir.lengthSq() > 0) {
        moveDir.normalize();
        const proposedPos = st.pos.clone().addScaledVector(moveDir, speed);

        const posXOnly = new THREE.Vector3(proposedPos.x, st.pos.y, st.pos.z);
        if (!checkCollision(posXOnly)) {
          st.pos.x = proposedPos.x;
        }

        const posZOnly = new THREE.Vector3(st.pos.x, st.pos.y, proposedPos.z);
        if (!checkCollision(posZOnly)) {
          st.pos.z = proposedPos.z;
        }
      }

      st.pos.x = Math.max(-1700, Math.min(2750, st.pos.x));
      st.pos.z = Math.max(-1700, Math.min(1600, st.pos.z));
      st.pos.y = 0;

      const x = st.pos.x;
      const z = st.pos.z;
      let roomName = '1. Main Entrance & Reception';
      if (x >= 600) {
        roomName = z < -650 ? '7. Outdoor Recreation Area' : '4. Garden & Swimming Pool';
      } else if (z <= -550) {
        roomName = z < -1100 ? 'Makeup & Dressing Room' : '5. Bedrooms & Private Suites';
      } else if (z >= 550) {
        roomName = x < -400 ? '6. Conversation & Social Lounge' : '3. Kitchen & Dining Area';
      } else if (x < -400) {
        roomName = '1. Main Entrance & Reception';
      } else {
        roomName = '2. Main Living Room';
      }
      setActiveZoneName(roomName);

      if (scene.background instanceof THREE.Color) {
        if (st.isNight) {
          scene.background.setHex(0x060913);
          ambientLight.intensity = 0.28;
          sunLight.intensity = 0.35;
          scene.environmentIntensity = 0.35;
          coveGlowMat.emissiveIntensity = 1.45;
        } else {
          scene.background.setHex(0xc8d1d2);
          ambientLight.intensity = 0.65;
          sunLight.intensity = 2.1;
          scene.environmentIntensity = 0.85;
          coveGlowMat.emissiveIntensity = 0.45;
        }
      }
      const lightMultiplier = st.isNight ? 1.0 : 0.38;
      for (const entry of fixtureLightsRef.current) {
        entry.light.intensity = entry.enabled ? entry.baseIntensity * lightMultiplier : 0;
      }

      const eyePos = st.pos.clone().add(new THREE.Vector3(0, 168, 0));
      if (st.cameraMode === '1P') {
        camera.position.copy(eyePos);
      } else {
        const offset = new THREE.Vector3(
          -Math.sin(st.yaw) * 260,
          220 - Math.sin(st.pitch) * 100,
          -Math.cos(st.yaw) * 260
        );
        camera.position.copy(eyePos).add(offset);
      }

      const lookTarget = eyePos.clone().add(new THREE.Vector3(
        Math.sin(st.yaw) * Math.cos(st.pitch) * 500,
        Math.sin(st.pitch) * 500,
        Math.cos(st.yaw) * Math.cos(st.pitch) * 500
      ));
      camera.lookAt(lookTarget);

      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      document.removeEventListener('mousemove', handlePointerMove);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
      window.removeEventListener('resize', handleResize);
      container.removeEventListener('click', handleCanvasClick);
      canvas.removeEventListener('pointerdown', handleFurniturePointerDown);
      canvas.removeEventListener('pointermove', handleFurniturePointerMove);
      canvas.removeEventListener('pointerup', finishFurnitureDrag);
      canvas.removeEventListener('pointercancel', finishFurnitureDrag);
      canvas.removeEventListener('wheel', handleArrangeWheel);
      canvas.removeEventListener('pointerdown', trackArrangePointer);
      canvas.removeEventListener('pointermove', moveArrangePointer);
      canvas.removeEventListener('pointerup', endArrangePointer);
      canvas.removeEventListener('pointercancel', endArrangePointer);
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handlePointerMoveTouch);
      canvas.removeEventListener('pointerup', releaseTouchPointer);
      canvas.removeEventListener('pointercancel', releaseTouchPointer);
      canvas.removeEventListener('lostpointercapture', releaseTouchPointer);
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      envTexture.dispose();
      for (const tex of [...imperialDamaskBundle.textures, ...palaceSilkBundle.textures]) {
        tex.dispose();
      }
      imperialDamaskBundle.material.dispose();
      palaceSilkBundle.material.dispose();
      parquetTexture?.dispose();
      ceramicTexture?.dispose();
      doorTexture?.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const toggleDoor = (door: (typeof doorsRef.current)[number]) => {
    door.isOpen = !door.isOpen;
    door.mesh.visible = !door.isOpen;
    if (door.isOpen) door.box.makeEmpty();
    else door.box.setFromObject(door.mesh);
    showFeedback(`${door.isOpen ? 'Opened' : 'Closed'} ${door.name}`);
  };

  const toggleSelectedDoor = () => {
    if (selectedDoorRef.current) toggleDoor(selectedDoorRef.current);
  };

  const toggleLightGroup = (group: string) => {
    const matches = fixtureLightsRef.current.filter((entry) => entry.group === group || group === 'all');
    if (matches.length === 0) return null;
    const nextEnabled = !matches.some((entry) => entry.enabled);
    for (const entry of matches) {
      entry.enabled = nextEnabled;
    }
    return nextEnabled;
  };

  const handleInteract = () => {
    const actorPosition = stateRef.current.pos;
    const nearestDoor = doorsRef.current
      .map((door) => ({ door, distance: new THREE.Vector3(door.pos[0], actorPosition.y, door.pos[2]).distanceTo(actorPosition) }))
      .filter((entry) => entry.distance < 450)
      .sort((a, b) => a.distance - b.distance)[0];
    const nearestProp = propsRef.current
      .map((prop) => ({ prop, distance: new THREE.Vector3(prop.pos[0], actorPosition.y, prop.pos[2]).distanceTo(actorPosition) }))
      .filter((entry) => entry.distance < 400 && entry.prop.mountType !== 'ceiling')
      .sort((a, b) => a.distance - b.distance)[0];
    if (nearestDoor && (!nearestProp || nearestDoor.distance <= nearestProp.distance)) {
      toggleDoor(nearestDoor.door);
      return;
    }
    if (nearestProp) {
      const prop = nearestProp.prop;
      prop.isActivated = !prop.isActivated;
      if (prop.category === 'Electrical Switch' && prop.lightGroup) {
        const lightsOn = toggleLightGroup(prop.lightGroup);
        showFeedback(`[${prop.category}] ${prop.name}: ${lightsOn ? 'Lights ON' : 'Lights OFF'}`);
        return;
      }
      prop.mesh.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials) {
          if (!(material instanceof THREE.MeshStandardMaterial)) continue;
          if (prop.name.toLowerCase().includes('television')) {
            material.emissive.setHex(prop.isActivated ? 0x244b78 : 0x050505);
            material.emissiveIntensity = prop.isActivated ? 1.8 : 0.15;
          }
        }
      });
      showFeedback(`[${prop.category}] ${prop.name}: ${prop.isActivated ? 'Activated' : 'Deactivated'} · ${prop.actionMessage}`);
      return;
    }
    showFeedback('Move closer to an object to interact with it.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col text-slate-100 select-none">
      <div className="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 font-bold font-mono">
            RV
          </div>
          <div>
            <div className="text-sm font-bold flex items-center gap-2">
              <span>Reality Villa — Fully Furnished &amp; Usable Amenities</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Kitchen · Gym · Makeup · TV · Outlets
              </span>
            </div>
            <div className="text-xs text-amber-400/90 font-mono flex items-center gap-3">
              <span className="flex items-center gap-1"><Sparkles className="w-3 h-3" /> {activeZoneName}</span>
              <span className="flex items-center gap-1 text-slate-300"><Clock className="w-3 h-3 text-cyan-400" /> {currentTimeStr} ({autoMode ? (isNight ? 'Auto Night' : 'Auto Day') : (isNight ? 'Manual Night' : 'Manual Day')})</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = cameraMode === '1P' ? '3P' : '1P';
              setCameraMode(next);
              stateRef.current.cameraMode = next;
              showFeedback(`Switched to ${next} camera mode`);
            }}
            className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 inline-flex items-center gap-1.5"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Cam: {cameraMode}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (autoMode) {
                setAutoMode(false);
                const nextNight = !isNight;
                setIsNight(nextNight);
                stateRef.current.isNight = nextNight;
                showFeedback(nextNight ? 'Manual Mode: Night Lighting' : 'Manual Mode: Daylight');
              } else {
                setAutoMode(true);
                showFeedback('Switched back to Automatic Time-based Day/Night');
              }
            }}
            title="Click to toggle Auto / Manual Mode"
            className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 inline-flex items-center gap-1.5"
          >
            {isNight ? <Moon className="w-3.5 h-3.5 text-blue-400" /> : <Sun className="w-3.5 h-3.5 text-amber-400" />}
            <span className="font-mono">{currentTimeStr} ({autoMode ? 'Auto' : (isNight ? 'Night' : 'Day')})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowZoneMenu(!showZoneMenu)}
            className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 inline-flex items-center gap-1.5"
          >
            <Navigation className="w-3.5 h-3.5 text-emerald-400" />
            <span>Zones</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stateRef.current.pos.set(-1240, 0, 0);
              showFeedback('Returned to Main Entrance & Reception');
            }}
            className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
            <span>Entrance</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {showZoneMenu && (
        <div className="absolute top-16 right-4 z-50 w-72 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-3 space-y-1.5">
          <div className="text-xs font-bold text-slate-400 px-2 py-1 flex items-center justify-between">
            <span>Teleport to Villa Zone</span>
            <button onClick={() => setShowZoneMenu(false)} className="text-slate-400 hover:text-white">×</button>
          </div>
          {[
            { name: '1. Main Entrance & Reception', pos: [-1240, 0, 0] },
            { name: '2. Main Living Room', pos: [100, 0, 0] },
            { name: '3. Kitchen & Dining Area', pos: [300, 0, 1060] },
            { name: '4. Garden & Swimming Pool', pos: [1425, 0, 200] },
            { name: '5. Bedrooms & Private Suites', pos: [-1080, 0, -1120] },
            { name: 'Makeup & Dressing Room', pos: [-500, 0, -1450] },
            { name: '6. Gym & Fitness Center', pos: [1280, 0, -1400] },
            { name: '7. Outdoor Recreation Area', pos: [1280, 0, -1150] },
          ].map((zone) => (
            <button
              key={zone.name}
              onClick={() => {
                stateRef.current.pos.set(zone.pos[0], zone.pos[1], zone.pos[2]);
                setActiveZoneName(zone.name);
                setShowZoneMenu(false);
                showFeedback(`Teleported to ${zone.name}`);
              }}
              className="w-full text-left px-3 py-2 text-xs font-medium rounded-lg hover:bg-slate-800 text-slate-200 transition-colors"
            >
              {zone.name}
            </button>
          ))}
        </div>
      )}

      <div ref={containerRef} className="flex-1 relative cursor-crosshair touch-none overscroll-contain" style={{ touchAction: 'none' }}>
        {showObjectActions && (selectedFurnitureName || selectedDoorName) && (
          <div className="absolute top-3 left-1/2 z-40 -translate-x-1/2" onPointerDown={(event) => event.stopPropagation()}>
            {!showMoveActions ? (
              <div className="flex items-center gap-2 rounded-full border border-amber-400/45 bg-slate-950/85 p-2 shadow-xl backdrop-blur-md">
                {selectedFurnitureName && <button type="button" aria-label="Move object" title="Move" onClick={() => {
                  const prop = selectedPropRef.current;
                  if (!prop) return;
                  editSnapshotRef.current = { prop, position: prop.mesh.position.clone(), rotationY: prop.mesh.rotation.y, scale: prop.mesh.scale.clone() };
                  setShowMoveActions(true);
                }} className="flex h-11 w-11 items-center justify-center rounded-full border border-amber-300/50 bg-amber-500 text-slate-950 shadow-lg"><Move className="h-5 w-5" /></button>}
                <button type="button" aria-label="Use object" title="Use" onClick={() => {
                  if (selectedDoorRef.current) { toggleSelectedDoor(); return; }
                  const prop = selectedPropRef.current;
                  if (!prop) return;
                  prop.isActivated = !prop.isActivated;
                  if ((prop.category === 'Electrical Switch' || prop.category === 'Chandelier' || prop.category === 'Wall Sconce' || prop.category === 'Floor Lamp') && prop.lightGroup) {
                    const lightsOn = toggleLightGroup(prop.lightGroup);
                    showFeedback(`${prop.name}: ${lightsOn ? 'Lights ON' : 'Lights OFF'}`);
                    return;
                  }
                  prop.mesh.traverse((node) => {
                    if (!(node instanceof THREE.Mesh)) return;
                    const materials = Array.isArray(node.material) ? node.material : [node.material];
                    for (const material of materials) if (material instanceof THREE.MeshStandardMaterial && prop.name.toLowerCase().includes('television')) {
                      material.emissive.setHex(prop.isActivated ? 0x244b78 : 0x050505);
                      material.emissiveIntensity = prop.isActivated ? 1.8 : 0.15;
                    }
                  });
                  showFeedback(`${prop.name}: ${prop.isActivated ? 'Activated' : 'Deactivated'}`);
                }} className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-500 bg-slate-800 text-white shadow-lg"><MousePointerClick className="h-5 w-5" /></button>
                <button type="button" aria-label="Dismiss selection" title="Close" onClick={() => {
                  selectedPropRef.current = null; selectedDoorRef.current = null;
                  setShowObjectActions(false); setShowMoveActions(false);
                  setSelectedFurnitureName(null); setSelectedDoorName(null);
                }} className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-600 bg-slate-900 text-slate-200"><X className="h-5 w-5" /></button>
              </div>
            ) : (
              <div className="flex max-w-[calc(100vw-20px)] flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-amber-400/45 bg-slate-950/90 p-2 shadow-xl backdrop-blur-md">
                <button type="button" title="Pick up / move" aria-label="Pick up object" onClick={() => {
                  const next = !arrangeModeRef.current;
                  arrangeModeRef.current = next;
                              if (next && document.pointerLockElement) document.exitPointerLock();
                  setIsArrangeMode(next);
                  showFeedback(next ? 'Touch and drag the selected object.' : 'Movement paused.');
                }} className={`flex h-10 w-10 items-center justify-center rounded-xl border ${isArrangeMode ? 'border-amber-300 bg-amber-500 text-slate-950' : 'border-slate-700 bg-slate-800 text-white'}`}><Hand className="h-5 w-5" /></button>
                <button type="button" title="Put down" aria-label="Put down object" onClick={() => {
                  arrangeModeRef.current = false; setIsArrangeMode(false);
                  const prop = selectedPropRef.current;
                  if (prop) { prop.mesh.updateMatrixWorld(true); prop.box.setFromObject(prop.mesh); prop.pos = [prop.mesh.position.x, prop.mesh.position.y, prop.mesh.position.z]; }
                }} className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-white"><PackageOpen className="h-5 w-5" /></button>
                <button type="button" title="Rotate left" aria-label="Rotate left" onClick={() => rotateSelectedFurniture(-Math.PI / 12)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-800"><RotateCcw className="h-4 w-4" /></button>
                <button type="button" title="Rotate right" aria-label="Rotate right" onClick={() => rotateSelectedFurniture(Math.PI / 12)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-800"><RotateCw className="h-4 w-4" /></button>
                <button type="button" title="Decrease size" aria-label="Decrease size" onClick={() => resizeSelectedFurniture(0.9)} className="h-10 rounded-xl border border-slate-700 bg-slate-800 px-3 text-lg">−</button>
                <span className="min-w-9 text-center text-[11px] tabular-nums text-amber-200">{selectedFurnitureScale}%</span>
                <button type="button" title="Increase size" aria-label="Increase size" onClick={() => resizeSelectedFurniture(1.1)} className="h-10 rounded-xl border border-slate-700 bg-slate-800 px-3 text-lg">+</button>
                <button type="button" title="Confirm changes" aria-label="Confirm changes" onClick={() => {
                  const prop = selectedPropRef.current;
                  if (prop) { prop.mesh.updateMatrixWorld(true); prop.box.setFromObject(prop.mesh); prop.pos = [prop.mesh.position.x, prop.mesh.position.y, prop.mesh.position.z]; saveFurnitureLayout(); }
                  editSnapshotRef.current = null; arrangeModeRef.current = false;
                  setIsArrangeMode(false); setShowMoveActions(false);
                  showFeedback('Object changes saved on this device.');
                }} className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/60 bg-emerald-600 text-white"><Check className="h-5 w-5" /></button>
                <button type="button" title="Cancel changes" aria-label="Cancel changes" onClick={() => {
                  const snapshot = editSnapshotRef.current;
                  if (snapshot) {
                    snapshot.prop.mesh.position.copy(snapshot.position);
                    snapshot.prop.mesh.rotation.y = snapshot.rotationY;
                    snapshot.prop.mesh.scale.copy(snapshot.scale);
                    snapshot.prop.mesh.updateMatrixWorld(true);
                    snapshot.prop.box.setFromObject(snapshot.prop.mesh);
                    snapshot.prop.pos = [snapshot.prop.mesh.position.x, snapshot.prop.mesh.position.y, snapshot.prop.mesh.position.z];
                    setSelectedFurnitureScale(Math.round((snapshot.prop.mesh.scale.x / (snapshot.prop.initialScale.x || 1)) * 100));
                  }
                  editSnapshotRef.current = null; arrangeModeRef.current = false;
                  setIsArrangeMode(false); setShowMoveActions(false);
                  showFeedback('Changes cancelled.');
                }} className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-400/60 bg-rose-950 text-rose-200"><X className="h-5 w-5" /></button>
              </div>
            )}
          </div>
        )}
        {!isArrangeMode && !isPointerLocked && !isTouchDevice && (
          <div className="absolute inset-0 z-20 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center pointer-events-none">
            <div className="bg-slate-900/90 border border-amber-500/50 text-amber-300 px-6 py-4 rounded-2xl shadow-2xl flex flex-col items-center gap-2 text-center pointer-events-auto cursor-pointer" onClick={() => containerRef.current?.requestPointerLock()}>
              <MousePointer className="w-6 h-6 animate-bounce text-amber-400" />
              <div className="text-sm font-bold text-white">Click anywhere to explore the furnished villa</div>
              <div className="text-xs text-slate-300">Kitchen · TV · Gym · Makeup · Lights · [E] to use appliances</div>
            </div>
          </div>
        )}

        <div className="absolute bottom-7 left-5 z-30 md:hidden select-none" style={{touchAction:'none'}}>
          <div className="mb-2 ml-1 text-[10px] font-semibold tracking-[0.22em] uppercase text-white/75 drop-shadow">Move</div>
          <div
            ref={joystickBaseRef}
            onPointerDown={handleJoystickPointerDown}
            onPointerMove={handleJoystickPointerMove}
            onPointerUp={handleJoystickPointerEnd}
            onPointerCancel={handleJoystickPointerEnd}
            onLostPointerCapture={handleJoystickPointerEnd}
            className="relative w-[142px] h-[142px] rounded-full border border-white/35 bg-slate-950/35 shadow-[inset_0_3px_18px_rgba(0,0,0,.65),0_8px_30px_rgba(0,0,0,.35)] backdrop-blur-md flex items-center justify-center"
            style={{touchAction:'none'}}
            aria-label="Movement joystick"
          >
            <div className="absolute inset-[18px] rounded-full border border-white/15" />
            <div className="absolute top-2 text-white/70 text-[10px]">▲</div>
            <div className="absolute bottom-2 text-white/70 text-[10px]">▼</div>
            <div className="absolute left-2 text-white/70 text-[10px]">◀</div>
            <div className="absolute right-2 text-white/70 text-[10px]">▶</div>
            <div ref={joystickKnobRef} className="w-[54px] h-[54px] rounded-full border border-amber-100/70 bg-gradient-to-br from-amber-300/90 to-amber-700/90 shadow-[0_5px_18px_rgba(0,0,0,.55),inset_0_2px_5px_rgba(255,255,255,.55)] pointer-events-none" />
          </div>
        </div>
        {!isArrangeMode && <div className="absolute bottom-9 right-5 z-20 md:hidden pointer-events-none">
          <div className="rounded-full border border-white/20 bg-slate-950/35 px-3 py-2 text-[10px] text-white/75 backdrop-blur-md">Swipe to look</div>
        </div>}

        {!isArrangeMode && <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-none z-10">
          {feedbackMessage && (
            <div className="bg-emerald-950/90 border border-emerald-500/50 text-emerald-200 px-4 py-2 rounded-xl text-xs font-mono shadow-xl">
              {feedbackMessage}
            </div>
          )}
          <div className="bg-slate-900/80 backdrop-blur-md border border-slate-700/80 text-amber-300 px-4 py-2 rounded-xl text-xs font-medium shadow-xl flex items-center gap-2">
            <Footprints className="w-3.5 h-3.5" />
            <span>{isTouchDevice ? 'Joystick: forward · back · left · right  |  Swipe right side: look  |  USE: interact' : '[E] Interact · WASD Move · Mouse Look · Shift Run · V Camera'}</span>
          </div>
        </div>}

        {!isArrangeMode && <div className="absolute bottom-6 right-6 md:hidden flex flex-col gap-2 z-10">
          <button
            type="button"
            onClick={handleInteract}
            className="w-16 h-16 rounded-full bg-amber-500 hover:bg-amber-600 active:scale-95 text-slate-950 font-bold text-xs shadow-2xl flex items-center justify-center border-2 border-amber-300"
          >
            USE
          </button>
        </div>}
      </div>
    </div>
  );
}
