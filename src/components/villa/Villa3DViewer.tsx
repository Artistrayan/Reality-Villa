import React, { useRef, useState, useEffect, useCallback } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Camera, Moon, Sun, RotateCcw, RotateCw, Move, Hand, Check, PackageOpen, MousePointerClick, Footprints, Sparkles, Navigation, X, MousePointer, Clock } from 'lucide-react';
import { VillaZoneId } from '../../../shared/types/world.ts';
import { createLuxuryWallpaperMaterial } from './luxuryWallpaper.ts';
import { buildRealSwimmingPool, POOL_BOUNDS } from './villaPoolAndGarden.ts';
import {
  buildDuplexVillaArchitecture,
  createIranianSquatToilet,
  getVillaFloorElevation,
  getVillaZoneName,
  DoorOpeningRecord,
} from './villaDuplexArchitecture.ts';
import {
  buildAllVillaPlacements,
  IRANIAN_TOILET_PLACEMENTS,
  VERIFIED_CC0_GLBS,
  VillaPlacementSpec,
} from './villaFurnishingsCatalog.ts';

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
  propName?: string;
  light: THREE.PointLight | null;
  group: string;
  baseIntensity: number;
  enabled: boolean;
  emitters: THREE.MeshStandardMaterial[];
}

interface DoorRuntimeEntry {
  name: string;
  pos: [number, number, number];
  isOpen: boolean;
  box: THREE.Box3;
  mesh: THREE.Object3D;
  hingePivot: THREE.Group;
  doorType: 'hinged' | 'sliding';
  openAmount: number;
  closedPos: THREE.Vector3;
  slideAxis: 'x' | 'z';
  slideDelta: number;
  baseRotY: number;
  openDelta: number;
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
  const selectedDoorRef = useRef<DoorRuntimeEntry | null>(null);
  const arrangeCameraRef = useRef({ yaw: 0, pitch: 0.62, distance: 1150 });
  const joystickBaseRef = useRef<HTMLDivElement>(null);
  const joystickKnobRef = useRef<HTMLDivElement>(null);
  const joystickPointerRef = useRef<number | null>(null);
  const cameraJoystickBaseRef = useRef<HTMLDivElement>(null);
  const cameraJoystickKnobRef = useRef<HTMLDivElement>(null);
  const cameraJoystickPointerRef = useRef<number | null>(null);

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

  const updateCameraJoystick = useCallback((clientX: number, clientY: number) => {
    const base = cameraJoystickBaseRef.current;
    const knob = cameraJoystickKnobRef.current;
    if (!base || !knob) return;
    const rect = base.getBoundingClientRect();
    const radius = Math.min(rect.width, rect.height) * 0.32;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(dx, dy);
    const scale = length > radius ? radius / length : 1;
    const x = dx * scale;
    const y = dy * scale;
    stateRef.current.touchLookDir.set(
      THREE.MathUtils.clamp(x / radius, -1, 1),
      THREE.MathUtils.clamp(-y / radius, -1, 1)
    );
    knob.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }, []);

  const resetCameraJoystick = useCallback(() => {
    cameraJoystickPointerRef.current = null;
    stateRef.current.touchLookDir.set(0, 0);
    if (cameraJoystickKnobRef.current) cameraJoystickKnobRef.current.style.transform = 'translate3d(0, 0, 0)';
  }, []);

  const handleCameraJoystickPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (cameraJoystickPointerRef.current !== null) return;
    cameraJoystickPointerRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateCameraJoystick(event.clientX, event.clientY);
  }, [updateCameraJoystick]);

  const handleCameraJoystickPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (cameraJoystickPointerRef.current !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    updateCameraJoystick(event.clientX, event.clientY);
  }, [updateCameraJoystick]);

  const handleCameraJoystickPointerEnd = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (cameraJoystickPointerRef.current !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    resetCameraJoystick();
  }, [resetCameraJoystick]);

  const stateRef = useRef({
    pos: new THREE.Vector3(-1200, 0, 90),
    yaw: Math.PI * 0.42,
    pitch: 0,
    cameraMode: '1P' as '1P' | '3P',
    isNight: false,
    keys: { w: false, a: false, s: false, d: false, shift: false },
    touchMoveDir: new THREE.Vector2(0, 0),
    touchLookDir: new THREE.Vector2(0, 0),
  });

  const doorsRef = useRef<DoorRuntimeEntry[]>([]);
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
    const renderer = new THREE.WebGLRenderer({
      // Mobile GPUs are sensitive to MSAA framebuffer memory.
      antialias: !touchCapable,
      powerPreference: 'high-performance',
    });
    const mobilePixelRatio = Math.min(window.devicePixelRatio || 1, 1.15);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(touchCapable ? mobilePixelRatio : Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.userSelect = 'none';
    renderer.domElement.style.webkitUserSelect = 'none';
    renderer.domElement.style.display = 'block';
    container.style.touchAction = 'none';
    container.style.overscrollBehavior = 'contain';
    // Dynamic shadow maps multiply render-target memory on mobile.
    renderer.shadowMap.enabled = !touchCapable;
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
    sunLight.castShadow = !touchCapable;
    if (!touchCapable) {
      sunLight.shadow.mapSize.width = 1024;
      sunLight.shadow.mapSize.height = 1024;
    }
    scene.add(sunLight);

    const travertineMat = new THREE.MeshStandardMaterial({ color: 0xd8ccc0, roughness: 0.55 });
    const walnutMat = new THREE.MeshStandardMaterial({ color: 0x3d2516, roughness: 0.4 });
    const slateMat = new THREE.MeshStandardMaterial({ color: 0x282c34, roughness: 0.6 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x5a88a0, roughness: 0.1, transparent: true, opacity: 0.4, side: THREE.DoubleSide });
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x285c24, roughness: 0.9 });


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

    const parquetTexture = makeSurfaceTexture('#cdad82', ['#b89772', '#decca8', '#9e7a55'], 4, 6);
    const ceramicTexture = makeSurfaceTexture('#eae6e0', ['#ffffff', '#d5d0c8', '#f0ede8'], 4, 4);

    if (parquetTexture) parquetMat.map = parquetTexture;
    if (ceramicTexture) ceramicMat.map = ceramicTexture;

    parquetMat.needsUpdate = true;
    ceramicMat.needsUpdate = true;

    const villaGroup = new THREE.Group();
    scene.add(villaGroup);

    const wallBoxes: THREE.Box3[] = [];
    const stuccoMat = new THREE.MeshStandardMaterial({ color: 0xf6f2eb, roughness: 0.76 });
    const stuccoTrimMat = new THREE.MeshStandardMaterial({ color: 0xfbf8f3, roughness: 0.68 });
    const goldLeafMat = new THREE.MeshStandardMaterial({ color: 0xd6b25e, metalness: 0.86, roughness: 0.22 });
    const coveGlowMat = new THREE.MeshStandardMaterial({ color: 0xffebc8, emissive: 0xffb85c, emissiveIntensity: 1.0, roughness: 0.35 });

    // 1. Build Watertight 2-Story Duplex Architecture (Ground + Upper 4 Suites & 4 En-Suite Baths + Staircase)
    const doorOpenings = buildDuplexVillaArchitecture({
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
      darkBronzeMat: slateMat,
      glassMat,
      imperialDamaskMat: imperialDamaskBundle.material,
      palaceSilkMat: palaceSilkBundle.material,
    });

    // 2. Build Real Deep Mosaic Swimming Pool with Open Deck Cutout, Steps, Ladder & Rippling Water
    const poolSystem = buildRealSwimmingPool(villaGroup, scene, travertineMat, maxAnisotropy);
    wallBoxes.push(...poolSystem.poolCopingBoxes);
    wallBoxesRef.current = wallBoxes;

    // 3. Sculpted Multi-Part Porcelain Iranian Squat Toilets (توالت ایرانی در هر ۵ سرویس)
    for (const itSpec of IRANIAN_TOILET_PLACEMENTS) {
      const iranianToilet = createIranianSquatToilet(itSpec.name, itSpec.pos, itSpec.rotY);
      villaGroup.add(iranianToilet);
      iranianToilet.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(iranianToilet);
      propsRef.current.push({
        name: itSpec.name,
        category: 'Iranian Toilet',
        pos: [...itSpec.pos],
        box,
        mesh: iranianToilet,
        isActivated: false,
        actionMessage: 'Flushed Iranian porcelain squat toilet.',
        initialPos: [...itSpec.pos],
        initialRotationY: itSpec.rotY,
        initialScale: new THREE.Vector3(1, 1, 1),
        supportName: null,
        collidable: false,
        mountType: 'floor',
      });
    }

    // 4. GPU-aware GLB loader: KTX2/Basis textures and Meshopt geometry are decoded by official Three.js decoders.
    const ktx2Loader = new KTX2Loader()
      .setTranscoderPath(`${import.meta.env.BASE_URL}basis/`)
      .detectSupport(renderer);
    const gltfLoader = new GLTFLoader();
    gltfLoader.setCrossOrigin('anonymous');
    gltfLoader.setKTX2Loader(ktx2Loader);
    gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    type FurnitureLod = 'high' | 'medium' | 'low';
    const glbTemplateCache = new Map<string, Promise<THREE.Group>>();
    const furnitureTemplateUseCount = new Map<string, number>();
    const furnitureAssetUrlByName = new Map<string, string>();
    const furnitureTemplateKeyByName = new Map<string, string>();
    const furnitureLodByName = new Map<string, FurnitureLod>();
    const furnitureLodSwitchInFlight = new Set<string>();
    const furnitureInstanceMaterialsByName = new Map<string, THREE.Material[]>();

    const disposeObjectResources = (root: THREE.Object3D) => {
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      const textures = new Set<THREE.Texture>();
      root.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        geometries.add(node.geometry);
        const meshMaterials = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of meshMaterials) {
          materials.add(material);
          for (const value of Object.values(material)) {
            if (value instanceof THREE.Texture) textures.add(value);
          }
        }
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
    };

    type OptimizedVillaLodAsset = {
      path: string;
      compression: 'gzip' | 'none';
      geometryCompression?: 'meshopt' | 'none';
      textureCompression?: 'ktx2-basis' | 'source';
    };
    type OptimizedVillaAsset = OptimizedVillaLodAsset & {
      lods?: Record<FurnitureLod, OptimizedVillaLodAsset>;
    };
    let optimizedAssetManifestPromise: Promise<Record<string, OptimizedVillaAsset>> | null = null;

    const loadGlbFromOriginalUrl = (url: string): Promise<THREE.Group> =>
      new Promise<THREE.Group>((resolve, reject) => {
        gltfLoader.load(
          url,
          (gltf) => resolve(gltf.scene),
          undefined,
          (err) => reject(err)
        );
      });

    const loadGlbFromOptimizedAsset = async (url: string, lod: FurnitureLod): Promise<THREE.Group> => {
      if (!optimizedAssetManifestPromise) {
        optimizedAssetManifestPromise = fetch(`${import.meta.env.BASE_URL}optimized-glbs/manifest.json`)
          .then(async (response) => {
            if (!response.ok) return {};
            const manifest = await response.json() as { assets?: Record<string, OptimizedVillaAsset> };
            return manifest.assets ?? {};
          })
          .catch(() => ({}));
      }

      const manifest = await optimizedAssetManifestPromise;
      const asset = manifest[url];
      const selectedAsset = asset?.lods?.[lod] ?? asset?.lods?.high ?? asset;
      if (selectedAsset) {
        try {
          const response = await fetch(`${import.meta.env.BASE_URL}${selectedAsset.path}`, { cache: 'force-cache' });
          if (!response.ok) throw new Error(`Optimized GLB request failed: HTTP ${response.status}`);
          let binary = await response.arrayBuffer();

          if (selectedAsset.compression === 'gzip') {
            if (typeof DecompressionStream === 'undefined') {
              throw new Error('This browser does not support native gzip decompression.');
            }
            const decompressed = new Blob([binary]).stream().pipeThrough(new DecompressionStream('gzip'));
            binary = await new Response(decompressed).arrayBuffer();
          }

          return await new Promise<THREE.Group>((resolve, reject) => {
            gltfLoader.parse(binary, '', (gltf) => {
              const parsedScene = gltf.scene;
              parsedScene.updateMatrixWorld(true);
              const parsedBounds = new THREE.Box3().setFromObject(parsedScene);
              if (parsedBounds.isEmpty() || parsedBounds.getSize(new THREE.Vector3()).length() < 1) {
                reject(new Error('Optimized GLB contains no visible 3D geometry.'));
                return;
              }
              resolve(parsedScene);
            }, reject);
          });
        } catch (error) {
          console.warn('[Reality Villa] Lossless local GLB unavailable; falling back to original asset:', error);
        }
      }

      return loadGlbFromOriginalUrl(url);
    };

    const getFurnitureTemplateKey = (url: string, lod: FurnitureLod) => `${url}::${lod}`;

    const loadGlbClone = (url: string, lod: FurnitureLod, trackUse = true): Promise<THREE.Group> => {
      const key = getFurnitureTemplateKey(url, lod);
      let cached = glbTemplateCache.get(key);
      if (!cached) {
        cached = loadGlbFromOptimizedAsset(url, lod);
        glbTemplateCache.set(key, cached);
      }
      if (trackUse) furnitureTemplateUseCount.set(key, (furnitureTemplateUseCount.get(key) ?? 0) + 1);
      return cached.then((tpl) => tpl.clone(true)).catch((error) => {
        // A rejected promise must never remain in the shared GLB cache. Otherwise
        // every later retry reuses the same rejection and the asset stays absent.
        if (glbTemplateCache.get(key) === cached) glbTemplateCache.delete(key);
        if (trackUse) releaseFurnitureTemplate(key);
        throw error;
      });
    };

    const releaseFurnitureTemplate = (key: string) => {
      const remaining = Math.max(0, (furnitureTemplateUseCount.get(key) ?? 1) - 1);
      if (remaining > 0) {
        furnitureTemplateUseCount.set(key, remaining);
        return;
      }
      furnitureTemplateUseCount.delete(key);
      const templatePromise = glbTemplateCache.get(key);
      glbTemplateCache.delete(key);
      if (templatePromise) {
        void templatePromise.then((template) => disposeObjectResources(template)).catch(() => undefined);
      }
    };

    const chooseFurnitureLod = (distance: number, selected: boolean): FurnitureLod => {
      if (selected || distance < 280) return 'high';
      if (distance < 680) return 'medium';
      return 'low';
    };

    const chooseFurnitureLodWithHysteresis = (current: FurnitureLod, distance: number, selected: boolean): FurnitureLod => {
      if (selected) return 'high';
      if (current === 'high') {
        if (distance > 780) return 'low';
        if (distance > 360) return 'medium';
        return 'high';
      }
      if (current === 'medium') {
        if (distance < 220) return 'high';
        if (distance > 780) return 'low';
        return 'medium';
      }
      if (distance < 220) return 'high';
      if (distance < 560) return 'medium';
      return 'low';
    };

    const switchFurnitureLod = (name: string, root: THREE.Group, targetLod: FurnitureLod): void => {
      const currentLod = furnitureLodByName.get(name);
      if (!currentLod || currentLod === targetLod || furnitureLodSwitchInFlight.has(name)) return;
      const spec = furnitureSpecByName.get(name);
      if (!spec) return;
      const prop = propsRef.current.find((entry) => entry.name === name);
      if (targetLod !== 'high' && (selectedPropRef.current === prop || editSnapshotRef.current?.prop === prop)) return;

      furnitureLodSwitchInFlight.add(name);
      const nextTemplateKey = getFurnitureTemplateKey(spec.url, targetLod);
      void loadGlbClone(spec.url, targetLod).then((replacement) => {
        if (streamedFurniture.get(name) !== root) {
          releaseFurnitureTemplate(nextTemplateKey);
          return;
        }
        if (targetLod !== 'high' && (selectedPropRef.current === prop || editSnapshotRef.current?.prop === prop)) {
          releaseFurnitureTemplate(nextTemplateKey);
          return;
        }

        replacement.position.set(0, 0, 0);
        replacement.rotation.set(0, 0, 0);
        replacement.scale.set(1, 1, 1);
        const emitters: THREE.MeshStandardMaterial[] = [];
        const instanceMaterials: THREE.Material[] = [];
        const needsUniqueMat = Boolean(spec.lightIntensity || spec.category === 'Television');
        replacement.traverse((node) => {
          if (!(node instanceof THREE.Mesh)) return;
          node.castShadow = (spec.mountType ?? 'floor') === 'floor';
          node.receiveShadow = true;
          node.frustumCulled = true;
          if (!needsUniqueMat) return;
          const sourceMaterials = Array.isArray(node.material) ? node.material : [node.material];
          const clonedMaterials = sourceMaterials.map((material) => {
            const cloned = material.clone();
            instanceMaterials.push(cloned);
            if (cloned instanceof THREE.MeshStandardMaterial) emitters.push(cloned);
            return cloned;
          });
          node.material = Array.isArray(node.material) ? clonedMaterials : clonedMaterials[0];
        });

        const oldTemplateKey = furnitureTemplateKeyByName.get(name);
        const oldInstanceMaterials = furnitureInstanceMaterialsByName.get(name) ?? [];
        root.clear();
        root.add(replacement);
        root.updateMatrixWorld(true);
        const nextBounds = new THREE.Box3().setFromObject(root);
        if (prop && !nextBounds.isEmpty()) {
          prop.box.copy(nextBounds);
          prop.pos = [root.position.x, root.position.y, root.position.z];
        }
        furnitureInstanceMaterialsByName.set(name, instanceMaterials);
        for (const entry of fixtureLightsRef.current) {
          if (entry.propName === name) entry.emitters = emitters;
        }
        furnitureTemplateKeyByName.set(name, nextTemplateKey);
        furnitureLodByName.set(name, targetLod);
        oldInstanceMaterials.forEach((material) => material.dispose());
        if (oldTemplateKey) releaseFurnitureTemplate(oldTemplateKey);
      }).catch((error) => {
        console.warn(`[Reality Villa] LOD switch failed (${name} -> ${targetLod}):`, error);
      }).finally(() => {
        furnitureLodSwitchInFlight.delete(name);
      });
    };

    // Keep simultaneous Three.js PointLights <= 14 for rock-solid WebGL shader compilation across mobile GPUs
    let activePointLightCount = 0;
    const MAX_REAL_POINT_LIGHTS = 10;

    const streamedFurniture = new Map<string, THREE.Group>();
    const scheduledFurniture = new Set<string>();
    const pendingFurniture: VillaPlacementSpec[] = [];
    const furnitureSpecByName = new Map<string, VillaPlacementSpec>();
    const furnitureRetryAfter = new Map<string, number>();
    let furnitureLoadsInFlight = 0;
    let lastFurnitureStreamingAt = 0;
    const FURNITURE_LOAD_RADIUS = touchCapable ? 850 : 1050;
    const FURNITURE_VISIBLE_RADIUS = touchCapable ? 1150 : 1320;
    // Keep every asset intersecting the camera frustum, but release off-screen
    // assets much sooner so adding more rooms does not grow the mobile GPU heap.
    const FURNITURE_UNLOAD_RADIUS = touchCapable ? 1450 : 1900;

    const loadRealFurniture = (spec: VillaPlacementSpec): Promise<void> => {
      const mountType = spec.mountType ?? 'floor';
      const collidable = spec.collidable ?? (mountType === 'floor');

      const initialDistance = Math.hypot(
        spec.pos[0] - stateRef.current.pos.x,
        spec.pos[2] - stateRef.current.pos.z,
      );
      const initialLod = chooseFurnitureLod(initialDistance, false);
      const templateKey = getFurnitureTemplateKey(spec.url, initialLod);
      return loadGlbClone(spec.url, initialLod)
        .then((model) => {
          model.name = spec.name;
          model.scale.setScalar(spec.scale);
          const baseModelScale = model.scale.clone();
          model.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
          model.rotation.y = spec.rotY;

          const emitters: THREE.MeshStandardMaterial[] = [];
          const instanceMaterials: THREE.Material[] = [];
          const needsUniqueMat = Boolean(spec.lightIntensity || spec.category === 'Television');
          model.traverse((node) => {
            if (node instanceof THREE.Mesh) {
              node.castShadow = mountType === 'floor';
              node.receiveShadow = true;
              node.frustumCulled = true;
              if (needsUniqueMat) {
                const sourceMaterials = Array.isArray(node.material) ? node.material : [node.material];
                const clonedMaterials = sourceMaterials.map((material) => {
                  const cloned = material.clone();
                  instanceMaterials.push(cloned);
                  if (cloned instanceof THREE.MeshStandardMaterial) emitters.push(cloned);
                  return cloned;
                });
                node.material = Array.isArray(node.material) ? clonedMaterials : clonedMaterials[0];
              }
            }
          });

          model.updateMatrixWorld(true);
          const bounds = new THREE.Box3().setFromObject(model);
          if (bounds.isEmpty() || bounds.getSize(new THREE.Vector3()).length() < 1) {
            // Do not silently mark an empty/broken GLB as loaded. Evict its cached
            // template so the retry can fetch the original source instead.
            glbTemplateCache.delete(templateKey);
            releaseFurnitureTemplate(templateKey);
            throw new Error('GLB loaded without usable 3D geometry.');
          }

          if (mountType === 'ceiling') {
            const ceilingY = spec.targetY ?? spec.pos[1];
            model.position.y += ceilingY - bounds.max.y;
          } else if (mountType === 'wall') {
            const centerY = (bounds.min.y + bounds.max.y) * 0.5;
            model.position.y += (spec.targetY ?? spec.pos[1]) - centerY;
            const normRot = Math.atan2(Math.sin(spec.rotY), Math.cos(spec.rotY));
            if (Math.abs(normRot) < 0.25) {
              model.position.z += spec.pos[2] - bounds.min.z;
            } else if (Math.abs(Math.abs(normRot) - Math.PI) < 0.25) {
              model.position.z += spec.pos[2] - bounds.max.z;
            } else if (Math.abs(normRot - Math.PI / 2) < 0.25) {
              model.position.x += spec.pos[0] - bounds.min.x;
            } else if (Math.abs(normRot + Math.PI / 2) < 0.25) {
              model.position.x += spec.pos[0] - bounds.max.x;
            }
          } else {
            const targetFloorY = spec.floorY ?? spec.pos[1];
            model.position.y += targetFloorY - bounds.min.y;
          }

          const defaultPos: [number, number, number] = [model.position.x, model.position.y, model.position.z];

          if (mountType === 'floor' && spec.category !== 'Tree' && spec.category !== 'Decoration') {
            try {
              const savedRaw = window.localStorage.getItem(furnitureLayoutStorageKey);
              if (savedRaw) {
                const savedLayout = JSON.parse(savedRaw) as Record<string, { x?: number; y?: number; z?: number; rotationY?: number; scale?: number }>;
                const saved = savedLayout[spec.name];
                if (saved && typeof saved.x === 'number' && Number.isFinite(saved.x) && typeof saved.z === 'number' && Number.isFinite(saved.z) && typeof saved.rotationY === 'number' && Number.isFinite(saved.rotationY)) {
                  model.position.x = saved.x;
                  model.position.z = saved.z;
                  if (typeof saved.y === 'number' && Number.isFinite(saved.y)) model.position.y = saved.y;
                  model.rotation.y = saved.rotationY;
                  if (typeof saved.scale === 'number' && Number.isFinite(saved.scale)) model.scale.multiplyScalar(THREE.MathUtils.clamp(saved.scale, 0.35, 2.5));
                }
              }
            } catch {
              // Ignore corrupted local layout cache
            }
          }

          model.updateMatrixWorld(true);
          villaGroup.add(model);
          streamedFurniture.set(spec.name, model);
          furnitureAssetUrlByName.set(spec.name, spec.url);
          furnitureTemplateKeyByName.set(spec.name, templateKey);
          furnitureLodByName.set(spec.name, initialLod);
          furnitureInstanceMaterialsByName.set(spec.name, instanceMaterials);
          model.visible = stateRef.current.pos.distanceTo(new THREE.Vector3(spec.pos[0], stateRef.current.pos.y, spec.pos[2])) <= FURNITURE_VISIBLE_RADIUS;
          const worldBounds = new THREE.Box3().setFromObject(model);

          if (spec.lightIntensity && spec.lightIntensity > 0) {
            let pointLight: THREE.PointLight | null = null;
            if ((spec.category === 'Chandelier' || spec.category === 'Garden Light') && activePointLightCount < MAX_REAL_POINT_LIGHTS) {
              activePointLightCount++;
              const center = worldBounds.getCenter(new THREE.Vector3());
              pointLight = new THREE.PointLight(spec.lightColor ?? 0xffdca8, spec.lightIntensity, 1450, 0);
              pointLight.position.set(center.x, mountType === 'ceiling' ? worldBounds.min.y - 16 : center.y + 35, center.z);
              scene.add(pointLight);
            }
            fixtureLightsRef.current.push({
              propName: spec.name,
              light: pointLight,
              group: spec.lightGroup ?? 'all',
              baseIntensity: spec.lightIntensity,
              enabled: true,
              emitters,
            });
          }

          propsRef.current.push({
            name: spec.name,
            category: spec.category ?? 'Imported CC0 Furniture',
            pos: [model.position.x, model.position.y, model.position.z],
            box: worldBounds,
            mesh: model,
            isActivated: false,
            actionMessage: spec.actionMessage ?? 'Inspected 3D furnishing.',
            initialPos: defaultPos,
            initialRotationY: spec.rotY,
            initialScale: baseModelScale,
            supportName: null,
            collidable,
            lightGroup: spec.lightGroup,
            mountType,
          });
        })
        .catch((err) => {
          console.warn(`[Reality Villa] GLB load failed (${spec.name}):`, err);
          // A failed request must not remain permanently marked as scheduled.
          // Retry with backoff instead of either losing the asset or spinning.
          scheduledFurniture.delete(spec.name);
          furnitureRetryAfter.set(spec.name, performance.now() + 10000);
          if (!pendingFurniture.some((entry) => entry.name === spec.name)) {
            pendingFurniture.push(spec);
          }
        });
    };

    const allFurniturePlacements = buildAllVillaPlacements();
    for (const spec of allFurniturePlacements) furnitureSpecByName.set(spec.name, spec);
    pendingFurniture.push(...allFurniturePlacements);

    const unloadFurniture = (name: string, model: THREE.Group) => {
      const prop = propsRef.current.find((entry) => entry.name === name);
      if (prop && (selectedPropRef.current === prop || editSnapshotRef.current?.prop === prop)) return;

      streamedFurniture.delete(name);
      scheduledFurniture.delete(name);
      // Requeue unloaded placements so returning to a region reloads its assets.
      const placement = furnitureSpecByName.get(name);
      if (placement && !pendingFurniture.some((entry) => entry.name === name)) {
        pendingFurniture.push(placement);
      }
      villaGroup.remove(model);
      if (prop) {
        propsRef.current = propsRef.current.filter((entry) => entry !== prop);
        fixtureLightsRef.current = fixtureLightsRef.current.filter((entry) => {
          if (entry.propName !== name) return true;
          if (entry.light) {
            scene.remove(entry.light);
            activePointLightCount = Math.max(0, activePointLightCount - 1);
          }
          return false;
        });
      }

      const url = furnitureAssetUrlByName.get(name);
      furnitureAssetUrlByName.delete(name);
      if (url) {
        const templateKey = furnitureTemplateKeyByName.get(name) ?? getFurnitureTemplateKey(url, furnitureLodByName.get(name) ?? 'high');
        furnitureTemplateKeyByName.delete(name);
        furnitureLodByName.delete(name);
        releaseFurnitureTemplate(templateKey);
        furnitureInstanceMaterialsByName.get(name)?.forEach((material) => material.dispose());
        furnitureInstanceMaterialsByName.delete(name);
      }
    };

    const updateFurnitureStreaming = (playerPosition: THREE.Vector3, camera: THREE.PerspectiveCamera, elapsed: number) => {
      // Visibility and queue work at 4 Hz on touch devices, not every rendered frame.
      if (elapsed - lastFurnitureStreamingAt < (touchCapable ? 0.25 : 0.12)) return;
      lastFurnitureStreamingAt = elapsed;
      camera.updateMatrixWorld(true);
      const viewProjection = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const cameraFrustum = new THREE.Frustum().setFromProjectionMatrix(viewProjection);
      const placementInView = (position: THREE.Vector3, radius = 260) =>
        cameraFrustum.intersectsSphere(new THREE.Sphere(position, radius));

      for (const [name, model] of [...streamedFurniture]) {
        const prop = propsRef.current.find((entry) => entry.name === name);
        const position = prop?.mesh.position ?? model.position;
        const distance = Math.hypot(position.x - playerPosition.x, position.z - playerPosition.z);
        model.updateMatrixWorld(true);
        const modelBounds = new THREE.Box3().setFromObject(model);
        const inCameraView = !modelBounds.isEmpty() && cameraFrustum.intersectsBox(modelBounds);
        const isSelected = selectedPropRef.current === prop || editSnapshotRef.current?.prop === prop;
        if (!isSelected && !inCameraView && distance > FURNITURE_UNLOAD_RADIUS) {
          unloadFurniture(name, model);
          continue;
        }
        model.visible = distance <= FURNITURE_VISIBLE_RADIUS || inCameraView || isSelected;
        const currentLod = furnitureLodByName.get(name);
        if (currentLod) {
          const targetLod = chooseFurnitureLodWithHysteresis(currentLod, distance, isSelected);
          if (targetLod !== currentLod) switchFurnitureLod(name, model, targetLod);
        }
      }

      pendingFurniture.sort((a, b) => {
        const da = Math.hypot(a.pos[0] - playerPosition.x, a.pos[2] - playerPosition.z);
        const db = Math.hypot(b.pos[0] - playerPosition.x, b.pos[2] - playerPosition.z);
        return da - db;
      });

      while (furnitureLoadsInFlight < 2 && pendingFurniture.length > 0) {
        const now = performance.now();
        const eligibleIndex = pendingFurniture.findIndex((spec) => {
          if (scheduledFurniture.has(spec.name)) return false;
          if ((furnitureRetryAfter.get(spec.name) ?? 0) > now) return false;
          const distance = Math.hypot(spec.pos[0] - playerPosition.x, spec.pos[2] - playerPosition.z);
          return distance <= FURNITURE_LOAD_RADIUS ||
            placementInView(new THREE.Vector3(spec.pos[0], spec.pos[1] + 100, spec.pos[2]));
        });
        if (eligibleIndex < 0) break;
        const [next] = pendingFurniture.splice(eligibleIndex, 1);
        if (scheduledFurniture.has(next.name)) continue;
        scheduledFurniture.add(next.name);
        furnitureLoadsInFlight++;
        void loadRealFurniture(next).finally(() => {
          furnitureLoadsInFlight = Math.max(0, furnitureLoadsInFlight - 1);
        });
      }
    };

    // 5. Real Animated 3D GLB Doors Fitted Into Wall Cutouts & Carved Frames
    const createAnimatedGlbDoor = (rec: DoorOpeningRecord, startOpen: boolean) => {
      const doorUrl =
        rec.doorStyle === 'slidingGlass'
          ? VERIFIED_CC0_GLBS.slidingGlassDoor
          : rec.doorStyle === 'woodenDouble'
            ? VERIFIED_CC0_GLBS.woodenDoubleDoor
            : VERIFIED_CC0_GLBS.woodenSingleDoor;

      const hingePivot = new THREE.Group();
      hingePivot.name = `DoorPivot_${rec.id}`;
      const baseRotY = rec.axis === 'z' ? -Math.PI / 2 : 0;
      const closedPos =
        rec.axis === 'x'
          ? new THREE.Vector3(rec.center - rec.width * 0.5, rec.yBase, rec.fixedCoord)
          : new THREE.Vector3(rec.fixedCoord, rec.yBase, rec.center - rec.width * 0.5);

      hingePivot.position.copy(closedPos);
      hingePivot.rotation.y = baseRotY;
      villaGroup.add(hingePivot);

      const entry: DoorRuntimeEntry = {
        name: rec.name,
        pos: [
          rec.axis === 'x' ? rec.center : rec.fixedCoord,
          rec.yBase,
          rec.axis === 'z' ? rec.center : rec.fixedCoord,
        ],
        isOpen: startOpen,
        box: new THREE.Box3(),
        mesh: hingePivot,
        hingePivot,
        doorType: rec.doorStyle === 'slidingGlass' ? 'sliding' : 'hinged',
        openAmount: startOpen ? 1 : 0,
        closedPos: closedPos.clone(),
        slideAxis: rec.axis,
        slideDelta: rec.width * 0.88,
        baseRotY,
        openDelta: Math.PI * 0.48,
      };
      doorsRef.current.push(entry);

      loadGlbClone(doorUrl, 'high', false)
        .then((doorModel) => {
          doorModel.updateMatrixWorld(true);
          const rawBox = new THREE.Box3().setFromObject(doorModel);
          const rawSize = rawBox.getSize(new THREE.Vector3());
          if (rawSize.x <= 0.01 || rawSize.y <= 0.01) return;

          doorModel.scale.set(
            rec.width / rawSize.x,
            rec.height / rawSize.y,
            12 / Math.max(rawSize.z, 0.05)
          );
          doorModel.updateMatrixWorld(true);
          const scaledBox = new THREE.Box3().setFromObject(doorModel);
          const centerZ = (scaledBox.min.z + scaledBox.max.z) * 0.5;
          doorModel.position.x -= scaledBox.min.x;
          doorModel.position.y -= scaledBox.min.y;
          doorModel.position.z -= centerZ;

          doorModel.traverse((node) => {
            if (node instanceof THREE.Mesh) {
              node.castShadow = true;
              node.receiveShadow = true;
            }
          });
          hingePivot.add(doorModel);

          if (!entry.isOpen) {
            hingePivot.updateMatrixWorld(true);
            entry.box.setFromObject(hingePivot);
          }
        })
        .catch((err) => {
          console.warn(`[Reality Villa] Door GLB load failed (${rec.name}):`, err);
        });
    };

    for (const op of doorOpenings) {
      const startOpen = op.id === 'g_living' || op.id === 'g_pool_slider';
      createAnimatedGlbDoor(op, startOpen);
    }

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
        stateRef.current.pos.set(-1200, 0, 90);
        showFeedback('Returned to Grand Entrance & Duplex Staircase');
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
      // The left touch control is reserved for locomotion, not object picking.
      if (event.pointerType === 'touch' && event.clientX < canvas.getBoundingClientRect().left + canvas.getBoundingClientRect().width * 0.28) return;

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

      // Selection is based only on an actual mesh ray hit. Broad AABB
      // fallback is intentionally disabled because it selected nearby props
      // while the player was moving or rotating the camera.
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
      const floorElevation = moving.initialPos[1] >= 190 ? 380 : 0;
      moving.mesh.position.y += (support ? supportTop : floorElevation) - movingBounds.min.y;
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
    // Touch camera rotation is handled only by its dedicated overlay joystick.

    const checkCollision = (targetPos: THREE.Vector3): boolean => {
      const playerRadius = 35.0;
      const playerBox = new THREE.Box3(
        new THREE.Vector3(targetPos.x - playerRadius, targetPos.y + 34, targetPos.z - playerRadius),
        new THREE.Vector3(targetPos.x + playerRadius, targetPos.y + 172, targetPos.z + playerRadius)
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
    let lastDiagnosticsAt = 0;
    const handleWebGLContextLost = (event: Event) => {
      event.preventDefault();
      console.error('[Reality Villa] WebGL context lost. Current resident assets:', streamedFurniture.size);
      showFeedback('فشار گرافیکی زیاد شد؛ مرورگر در حال بازیابی گرافیک است.');
    };
    const handleWebGLContextRestored = () => {
      console.info('[Reality Villa] WebGL context restored.');
      showFeedback('گرافیک بازیابی شد. اگر تصویر کامل نیست، صفحه را دوباره بارگذاری کنید.');
    };
    renderer.domElement.addEventListener('webglcontextlost', handleWebGLContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', handleWebGLContextRestored, false);

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.elapsedTime;
      const st = stateRef.current;

      for (const door of doorsRef.current) {
        const targetAmount = door.isOpen ? 1 : 0;
        door.openAmount = THREE.MathUtils.damp(door.openAmount, targetAmount, 8, dt);
        if (door.doorType === 'hinged') {
          door.hingePivot.rotation.y = door.baseRotY + door.openAmount * door.openDelta;
        } else {
          door.hingePivot.position.copy(door.closedPos);
          if (door.slideAxis === 'x') {
            door.hingePivot.position.x += door.openAmount * door.slideDelta;
          } else {
            door.hingePivot.position.z += door.openAmount * door.slideDelta;
          }
        }
        if (door.openAmount > 0.35) {
          door.box.makeEmpty();
        } else if (door.hingePivot.children.length > 0) {
          door.hingePivot.updateMatrixWorld(true);
          door.box.setFromObject(door.hingePivot);
        }
      }

      for (const prop of propsRef.current) {
        // Static transforms and collision bounds do not need per-frame recomputation.
        if (prop.name.includes('Treadmill') && prop.isActivated) {
          prop.mesh.rotation.y = Math.sin(elapsed * 10) * 0.012;
          prop.mesh.updateMatrixWorld(true);
          prop.box.setFromObject(prop.mesh);
          prop.pos = [prop.mesh.position.x, prop.mesh.position.y, prop.mesh.position.z];
        }
      }
      // Independent camera-look input; releasing the right joystick stops rotation.
      if (st.touchLookDir.lengthSq() > 0) {
        st.yaw -= st.touchLookDir.x * 1.9 * dt;
        st.pitch = THREE.MathUtils.clamp(st.pitch + st.touchLookDir.y * 1.35 * dt, -Math.PI / 2.2, Math.PI / 2.2);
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

        const posXOnly = new THREE.Vector3(proposedPos.x, getVillaFloorElevation(proposedPos.x, st.pos.z, st.pos.y), st.pos.z);
        if (!checkCollision(posXOnly)) {
          st.pos.x = proposedPos.x;
        }

        const posZOnly = new THREE.Vector3(st.pos.x, getVillaFloorElevation(st.pos.x, proposedPos.z, st.pos.y), proposedPos.z);
        if (!checkCollision(posZOnly)) {
          st.pos.z = proposedPos.z;
        }
      }

      st.pos.x = Math.max(-1700, Math.min(2750, st.pos.x));
      st.pos.z = Math.max(-1700, Math.min(1600, st.pos.z));
      st.pos.y = getVillaFloorElevation(st.pos.x, st.pos.z, st.pos.y);

      setActiveZoneName(getVillaZoneName(st.pos.x, st.pos.y, st.pos.z));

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
      poolSystem.updateWater(elapsed, st.isNight);
      const lightMultiplier = st.isNight ? 1.0 : 0.38;
      for (const entry of fixtureLightsRef.current) {
        if (entry.light) {
          entry.light.intensity = entry.enabled ? entry.baseIntensity * lightMultiplier : 0;
        }
        for (const emitter of entry.emitters) {
          emitter.emissiveIntensity = entry.enabled ? (st.isNight ? 1.25 : 0.45) : 0.05;
        }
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
      updateFurnitureStreaming(st.pos, camera, elapsed);

      // Sample actual renderer residency/render pressure for field diagnostics without allocating per-frame objects.
      if (elapsed - lastDiagnosticsAt >= 8) {
        lastDiagnosticsAt = elapsed;
        console.info('[Reality Villa] WebGL residency', {
          furniture: streamedFurniture.size,
          queued: pendingFurniture.length,
          loading: furnitureLoadsInFlight,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
          drawCalls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
        });
      }

      // Stop submitting GPU work while the page is backgrounded.
      if (document.visibilityState === 'visible') {
        renderer.render(scene, camera);
      }
    };

    animate();

    const handleResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(touchCapable
        ? Math.min(window.devicePixelRatio || 1, 1.15)
        : Math.min(window.devicePixelRatio || 1, 1.5));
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
      // Camera joystick owns touch rotation; no canvas-wide look listeners.
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      renderer.domElement.removeEventListener('webglcontextlost', handleWebGLContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleWebGLContextRestored);
      ktx2Loader.dispose();
      poolSystem.dispose();
      envTexture.dispose();
      for (const tex of [...imperialDamaskBundle.textures, ...palaceSilkBundle.textures]) {
        tex.dispose();
      }
      imperialDamaskBundle.material.dispose();
      palaceSilkBundle.material.dispose();
      parquetTexture?.dispose();
      ceramicTexture?.dispose();
      parquetMat.dispose();
      ceramicMat.dispose();
      travertineMat.dispose();
      walnutMat.dispose();
      slateMat.dispose();
      glassMat.dispose();
      lawnMat.dispose();
      stuccoMat.dispose();
      stuccoTrimMat.dispose();
      goldLeafMat.dispose();
      coveGlowMat.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const toggleDoor = (door: DoorRuntimeEntry) => {
    door.isOpen = !door.isOpen;
    if (door.isOpen) door.box.makeEmpty();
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
      .filter((door) => Math.abs(door.pos[1] - actorPosition.y) < 230)
      .map((door) => ({ door, distance: new THREE.Vector3(door.pos[0], actorPosition.y, door.pos[2]).distanceTo(actorPosition) }))
      .filter((entry) => entry.distance < 450)
      .sort((a, b) => a.distance - b.distance)[0];
    const nearestProp = propsRef.current
      .filter((prop) => prop.mountType !== 'ceiling' && Math.abs(prop.pos[1] - actorPosition.y) < 230)
      .map((prop) => ({ prop, distance: new THREE.Vector3(prop.pos[0], actorPosition.y, prop.pos[2]).distanceTo(actorPosition) }))
      .filter((entry) => entry.distance < 400)
      .sort((a, b) => a.distance - b.distance)[0];
    if (nearestDoor && (!nearestProp || nearestDoor.distance <= nearestProp.distance)) {
      toggleDoor(nearestDoor.door);
      return;
    }
    if (nearestProp) {
      const prop = nearestProp.prop;
      prop.isActivated = !prop.isActivated;
      if ((prop.category === 'Electrical Switch' || prop.category === 'Chandelier' || prop.category === 'Wall Sconce' || prop.category === 'Floor Lamp' || prop.category === 'Garden Light') && prop.lightGroup) {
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
              <span>Reality Villa — Duplex Luxury Residence</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Duplex · 4 En-Suite Baths · Pool · Garden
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
              stateRef.current.pos.set(-1200, 0, 90);
              showFeedback('Returned to Grand Entrance & Duplex Staircase');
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
        <div className="absolute top-16 right-4 z-50 w-80 max-h-[75vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-3 space-y-1">
          <div className="text-xs font-bold text-slate-400 px-2 py-1 flex items-center justify-between">
            <span>Teleport to Duplex Zone</span>
            <button onClick={() => setShowZoneMenu(false)} className="text-slate-400 hover:text-white">×</button>
          </div>
          {[
            { name: '1. Grand Entrance & Duplex Staircase', pos: [-1200, 0, 90] },
            { name: '2. Main Luxury Living Salon', pos: [60, 0, -40] },
            { name: '3. Open Kitchen & Formal Dining', pos: [150, 0, 1020] },
            { name: '4. Social Lounge & Ground Guest Bath', pos: [-900, 0, 1020] },
            { name: '5. Home Gym & Fitness Center', pos: [-920, 0, -1040] },
            { name: '6. Real Swimming Pool & Garden', pos: [940, 0, 120] },
            { name: '7. Upper Floor Gallery Hallway', pos: [-420, 380, -330] },
            { name: '8. Upper Master Suite 1 & Bath', pos: [-980, 380, -960] },
            { name: '9. Upper West Suite 2 & Bath', pos: [-980, 380, 960] },
            { name: '10. Upper Suite 3 & Bath (Pool View)', pos: [140, 380, -940] },
            { name: '11. Upper Suite 4 & Bath (Garden View)', pos: [140, 380, 940] },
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
        {!isArrangeMode && <div className="absolute bottom-7 right-5 z-30 md:hidden select-none" style={{touchAction:'none'}}>
          <div className="mb-2 mr-1 text-right text-[10px] font-semibold tracking-[0.22em] uppercase text-white/75 drop-shadow">Camera</div>
          <div
            ref={cameraJoystickBaseRef}
            onPointerDown={handleCameraJoystickPointerDown}
            onPointerMove={handleCameraJoystickPointerMove}
            onPointerUp={handleCameraJoystickPointerEnd}
            onPointerCancel={handleCameraJoystickPointerEnd}
            onLostPointerCapture={handleCameraJoystickPointerEnd}
            className="relative flex h-[122px] w-[122px] items-center justify-center rounded-full border border-cyan-200/35 bg-slate-950/45 shadow-[inset_0_3px_18px_rgba(0,0,0,.65),0_8px_30px_rgba(0,0,0,.35)] backdrop-blur-md"
            style={{touchAction:'none'}}
            aria-label="Camera rotation joystick"
          >
            <div className="absolute inset-[16px] rounded-full border border-cyan-100/20" />
            <div className="absolute top-1.5 text-cyan-100/70 text-[9px]">UP</div>
            <div className="absolute bottom-1.5 text-cyan-100/70 text-[9px]">DOWN</div>
            <div className="absolute left-1.5 text-cyan-100/70 text-[9px]">◀</div>
            <div className="absolute right-1.5 text-cyan-100/70 text-[9px]">▶</div>
            <div ref={cameraJoystickKnobRef} className="pointer-events-none h-[48px] w-[48px] rounded-full border border-cyan-100/75 bg-gradient-to-br from-cyan-200/95 to-blue-700/95 shadow-[0_5px_18px_rgba(0,0,0,.55),inset_0_2px_5px_rgba(255,255,255,.55)]" />
          </div>
        </div>}

        {!isArrangeMode && <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-none z-10">
          {feedbackMessage && (
            <div className="bg-emerald-950/90 border border-emerald-500/50 text-emerald-200 px-4 py-2 rounded-xl text-xs font-mono shadow-xl">
              {feedbackMessage}
            </div>
          )}
          <div className="bg-slate-900/80 backdrop-blur-md border border-slate-700/80 text-amber-300 px-4 py-2 rounded-xl text-xs font-medium shadow-xl flex items-center gap-2">
            <Footprints className="w-3.5 h-3.5" />
            <span>{isTouchDevice ? 'Left joystick: move  |  Right joystick: camera  |  USE: interact' : '[E] Interact · WASD Move · Mouse Look · Shift Run · V Camera'}</span>
          </div>
        </div>}

        {!isArrangeMode && <div className="absolute bottom-[165px] right-8 md:hidden flex flex-col gap-2 z-10">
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
