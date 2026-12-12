import React, { useRef, useState, useEffect, useCallback } from 'react';
import * as THREE from 'three';
import { Camera, Moon, Sun, RotateCcw, Footprints, Sparkles, Navigation, X, MousePointer, Clock } from 'lucide-react';
import { VillaZoneId } from '../../../shared/types/world.ts';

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
  const feedbackTimerRef = useRef<number | null>(null);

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

    const touchCapable = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
    setIsTouchDevice(touchCapable);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    scene.fog = new THREE.FogExp2(0x0f172a, 0.0008);

    const camera = new THREE.PerspectiveCamera(65, container.clientWidth / container.clientHeight, 10, 20000);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.userSelect = 'none';
    renderer.domElement.style.webkitUserSelect = 'none';
    renderer.domElement.style.display = 'block';
    container.style.touchAction = 'none';
    container.style.overscrollBehavior = 'contain';
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xfff5e6, 2.2);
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
    const fabricMat = new THREE.MeshStandardMaterial({ color: 0xb8b0a6, roughness: 0.8 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xc49a45, roughness: 0.3, metalness: 0.8 });
    const applianceMat = new THREE.MeshStandardMaterial({ color: 0xd0d4dc, roughness: 0.2, metalness: 0.9 });
    const tvScreenMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.1, emissive: new THREE.Color(0x112244) });
    const mirrorMat = new THREE.MeshStandardMaterial({ color: 0x90a4ae, roughness: 0.05, metalness: 0.95 });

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

    // Slabs & Floors (Non-collidable)
    addBox(-400, -12, 0, 2000, 24, 3050, travertineMat, false);
    addBox(-1550, -12, 0, 300, 22, 900, travertineMat, false);
    addBox(1280, -12, -75, 1360, 22, 3150, travertineMat, false);
    addBox(2380, -16, 0, 840, 20, 3400, lawnMat, false);

    // Ceilings (Non-collidable)
    addBox(-400, 370, 0, 2020, 30, 3090, plasterMat, false);

    // Perimeter walls (Collidable)
    addBox(-1770, 180, 0, 40, 360, 3450, slateMat, true);
    addBox(2800, 180, 0, 40, 360, 3450, slateMat, true);
    addBox(500, 180, 1720, 4600, 360, 40, slateMat, true);
    addBox(500, 180, -1770, 4600, 360, 40, slateMat, true);

    // Interior Walls (Collidable)
    addBox(-1400, 180, 305, 24, 360, 290, plasterMat, true);
    addBox(-1400, 180, -305, 24, 360, 290, plasterMat, true);
    addBox(-400, 180, 1500, 2000, 360, 24, plasterMat, true);
    addBox(-600, 180, -1550, 1600, 360, 24, plasterMat, true);
    addBox(-400, 180, 300, 24, 360, 1200, plasterMat, true);
    addBox(-500, 180, 550, 1800, 360, 24, plasterMat, true);
    addBox(-400, 180, -550, 2000, 360, 24, plasterMat, true);
    addBox(600, 180, 0, 24, 360, 3050, glassMat, true);

    // Swimming Pool Basin (Collidable)
    const poolX = 1425, poolZ = 200;
    addBox(poolX, -75, poolZ, 750, 150, 800, slateMat, true);
    addBox(poolX, -82, poolZ, 710, 140, 760, travertineMat, false);
    addBox(poolX, -16, poolZ, 700, 6, 750, waterMat, false);

    wallBoxesRef.current = wallBoxes;

    // --- Comprehensive Villa Living Amenities & Interactive Props ---
    const createInteractiveProp = (name: string, category: string, px: number, py: number, pz: number, w: number, h: number, d: number, mat: THREE.Material, actionMessage: string) => {
      // Build recognizable, multi-part furniture instead of tiny single-box placeholders.
      const group = new THREE.Group();
      group.name = name.replace(/[^a-z0-9]+/gi, '_');
      group.position.set(px, py, pz);
      villaGroup.add(group);

      const part = (x: number, y: number, z: number, width: number, height: number, depth: number, material: THREE.Material = mat) => {
        const geometry = new THREE.BoxGeometry(width, height, depth);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        return mesh;
      };
      const cylinder = (x: number, y: number, z: number, radiusTop: number, radiusBottom: number, height: number, material: THREE.Material = mat) => {
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 12), material);
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        return mesh;
      };

      const key = name.toLowerCase();
      const darkWood = walnutMat;
      const lightFabric = fabricMat;
      const metal = applianceMat;
      const accent = goldMat;

      if (key.includes('refrigerator')) {
        part(0, 0, 0, w, h, d, metal);
        part(-w * 0.18, 0, d * 0.51, 3, h * 0.82, 3, slateMat);
        part(w * 0.22, 0, d * 0.51, 3, h * 0.82, 3, slateMat);
        part(0, h * 0.08, d * 0.515, w * 0.76, 3, 2, accent);
      } else if (key.includes('oven') || key.includes('dishwasher')) {
        part(0, -h * 0.08, 0, w, h * 0.84, d, metal);
        part(0, h * 0.08, d * 0.51, w * 0.78, h * 0.38, 3, slateMat);
        part(0, h * 0.34, d * 0.54, w * 0.42, 4, 3, accent);
        if (key.includes('oven')) {
          for (let i = -1; i <= 1; i++) cylinder(i * w * 0.25, h * 0.36, 0, 8, 8, 3, slateMat);
        }
      } else if (key.includes('espresso')) {
        part(0, -h * 0.2, 0, w, h * 0.55, d, slateMat);
        part(0, h * 0.12, -d * 0.08, w * 0.72, h * 0.18, d * 0.72, metal);
        part(0, h * 0.3, d * 0.18, w * 0.48, 5, 3, accent);
        cylinder(0, -h * 0.47, d * 0.2, 5, 5, 4, metal);
      } else if (key.includes('dining table') || key.includes('coffee table')) {
        const topY = h * 0.28;
        part(0, topY, 0, w, Math.max(8, h * 0.18), d, darkWood);
        const legH = Math.max(18, h * 0.65);
        for (const x of [-w * 0.38, w * 0.38]) {
          for (const z of [-d * 0.38, d * 0.38]) part(x, -h * 0.2, z, Math.max(7, w * 0.07), legH, Math.max(7, d * 0.06), accent);
        }
        if (key.includes('dining')) {
          const chairMat = new THREE.MeshStandardMaterial({ color: 0x74604c, roughness: 0.72 });
          for (let i = 0; i < 4; i++) {
            const x = (i - 1.5) * (w * 0.34);
            part(x, -h * 0.05, d * 0.68, w * 0.18, 8, d * 0.18, chairMat);
            part(x, h * 0.25, d * 0.78, w * 0.18, h * 0.45, 7, chairMat);
            part(x, -h * 0.32, d * 0.68, 5, h * 0.55, 5, darkWood);
            part(x, -h * 0.32, d * 0.82, 5, h * 0.55, 5, darkWood);
          }
          for (let i = 0; i < 4; i++) {
            const x = (i - 1.5) * (w * 0.34);
            part(x, -h * 0.05, -d * 0.68, w * 0.18, 8, d * 0.18, chairMat);
            part(x, h * 0.25, -d * 0.78, w * 0.18, h * 0.45, 7, chairMat);
          }
        }
      } else if (key.includes('sofa')) {
        part(0, -h * 0.22, 0, w * 0.92, h * 0.52, d * 0.88, darkWood);
        part(0, h * 0.05, -d * 0.31, w * 0.9, h * 0.68, d * 0.2, lightFabric);
        part(-w * 0.4, h * 0.02, 0, w * 0.16, h * 0.75, d, lightFabric);
        part(w * 0.4, h * 0.02, 0, w * 0.16, h * 0.75, d, lightFabric);
        for (let i = -1; i <= 1; i++) {
          part(i * w * 0.25, h * 0.12, -d * 0.05, w * 0.22, h * 0.12, d * 0.5, plasterMat);
        }
      } else if (key.includes('television')) {
        part(0, 0, 0, Math.max(8, w), h, d, tvScreenMat);
        part(-w * 0.7, -h * 0.42, 0, 4, h * 0.16, d * 0.12, metal);
        part(w * 0.7, -h * 0.42, 0, 4, h * 0.16, d * 0.12, metal);
      } else if (key.includes('bed')) {
        part(0, -h * 0.22, 0, w, h * 0.48, d, darkWood);
        part(0, h * 0.02, 0, w * 0.94, h * 0.2, d * 0.94, lightFabric);
        part(0, h * 0.18, -d * 0.32, w * 0.96, h * 0.55, 8, darkWood);
        part(-w * 0.25, h * 0.18, -d * 0.2, w * 0.22, h * 0.1, d * 0.18, plasterMat);
        part(w * 0.25, h * 0.18, -d * 0.2, w * 0.22, h * 0.1, d * 0.18, plasterMat);
      } else if (key.includes('wardrobe')) {
        part(0, 0, 0, w, h, d, darkWood);
        part(-w * 0.25, 0, d * 0.52, 2, h * 0.9, 2, accent);
        part(w * 0.25, 0, d * 0.52, 2, h * 0.9, 2, accent);
        part(0, 0, d * 0.53, 3, h * 0.94, 2, accent);
      } else if (key.includes('vanity')) {
        part(0, -h * 0.2, 0, w, h * 0.12, d, darkWood);
        part(-w * 0.38, -h * 0.48, 0, 7, h, 7, accent);
        part(w * 0.38, -h * 0.48, 0, 7, h, 7, accent);
        part(0, h * 0.22, -d * 0.25, w * 0.82, h * 0.55, 5, mirrorMat);
        for (let i = -2; i <= 2; i++) cylinder(i * w * 0.16, h * 0.22, -d * 0.2, 3, 3, 5, accent);
      } else if (key.includes('treadmill')) {
        part(0, -h * 0.35, 0, w, 8, d, slateMat);
        part(0, -h * 0.1, -d * 0.38, 6, h * 0.9, 6, metal);
        part(0, h * 0.35, -d * 0.42, w * 0.75, 7, 18, accent);
        part(-w * 0.4, -h * 0.35, 0, 5, 12, 5, metal);
        part(w * 0.4, -h * 0.35, 0, 5, 12, 5, metal);
      } else if (key.includes('dumbbell')) {
        part(0, -h * 0.35, 0, w, 8, d, slateMat);
        for (let i = -1; i <= 1; i++) {
          cylinder(i * w * 0.25, h * 0.05, 0, 8, 8, h * 0.55, metal);
        }
      } else if (key.includes('yoga')) {
        part(0, -h * 0.35, 0, w, 4, d, fabricMat);
        cylinder(w * 0.38, -h * 0.2, 0, 8, 8, 14, accent);
      } else if (category === 'Lighting') {
        part(0, 0, 0, Math.max(14, w * 2.4), Math.max(18, h * 2.2), 5, accent);
        part(0, 0, 5, Math.max(6, w), Math.max(8, h), 4, plasterMat);
      } else {
        part(0, 0, 0, Math.max(w, 30), Math.max(h, 30), Math.max(d, 30), mat);
        part(0, h * 0.62, 0, Math.max(w * 0.55, 18), 5, Math.max(d * 0.55, 18), accent);
      }

      const box = new THREE.Box3().setFromObject(group);
      propsRef.current.push({ name, category, pos: [px, py, pz], box, mesh: group, isActivated: false, actionMessage });
    };

    // 1. Kitchen Appliances & Dining
    createInteractiveProp('Smart Refrigerator', 'Kitchen', -350, 90, 1450, 70, 180, 70, applianceMat, 'Opened Refrigerator · Dispensed chilled sparkling water.');
    createInteractiveProp('Oven & Induction Stove', 'Kitchen', -200, 50, 1450, 80, 100, 70, applianceMat, 'Turned on Induction Stove & Baking Oven.');
    createInteractiveProp('Dishwasher', 'Kitchen', -100, 40, 1450, 60, 80, 65, applianceMat, 'Started Dishwasher cycle (Eco 45°C).');
    createInteractiveProp('Espresso Barista Machine', 'Kitchen', -130, 95, 1080, 45, 55, 45, goldMat, 'Brewing double-shot artisan Espresso Macchiato.');
    createInteractiveProp('8-Seat Banquet Dining Table', 'Dining', 300, 40, 1060, 120, 75, 260, walnutMat, 'Set dining table lighting and placemats.');

    // 2. Living Room & Entertainment
    createInteractiveProp('OLED Smart 4K Television', 'Living Room', 580, 200, 0, 12, 140, 260, tvScreenMat, 'Turned on Smart TV · Streaming Villa Ambient Channel.');
    createInteractiveProp('Sectional Designer Sofa', 'Living Room', 100, 30, -40, 320, 50, 95, fabricMat, 'Adjusted cushions on Sectional Sofa.');
    createInteractiveProp('Travertine Coffee Table', 'Living Room', 100, 22, -245, 150, 35, 110, goldMat, 'Organized magazines on Coffee Table.');

    // 3. Bedrooms & Makeup / Dressing Room
    createInteractiveProp('King Master Bed', 'Bedroom', -1160, 35, -1120, 220, 50, 190, walnutMat, 'Fluffed Master Bed pillows and duvet.');
    createInteractiveProp('Wardrobe Walk-in Closet', 'Bedroom', -1080, 115, -1485, 220, 230, 68, walnutMat, 'Opened Walk-in Wardrobe & selected evening attire.');
    createInteractiveProp('Hollywood Makeup Vanity & Mirror', 'Makeup Room', -500, 100, -1480, 100, 180, 50, mirrorMat, 'Turned on Vanity Hollywood Mirror Lights & Cosmetics Station.');
    createInteractiveProp('Guest Suite Bed', 'Guest Suite', -500, 35, -1240, 210, 50, 170, walnutMat, 'Prepared Guest Suite bed.');

    // 4. Gym / Sports & Fitness Zone
    createInteractiveProp('Professional Treadmill', 'Gym & Fitness', 1280, 50, -1400, 85, 130, 180, slateMat, 'Started Treadmill (Speed: 8.5 km/h, Incline: 3%).');
    createInteractiveProp('Dumbbell & Kettlebell Rack', 'Gym & Fitness', 1650, 70, -1400, 60, 140, 180, applianceMat, 'Selected 18kg Dumbbells for workout.');
    createInteractiveProp('Yoga & Pilates Station', 'Gym & Fitness', 1000, 10, -1400, 200, 5, 200, fabricMat, 'Unrolled Yoga Mat for core stretch session.');

    // 5. Switches & Lighting Controls in each zone
    createInteractiveProp('Master Living Light Switch', 'Lighting', -380, 150, -200, 10, 12, 10, goldMat, 'Toggled Living Room Architectural Lights.');
    createInteractiveProp('Kitchen Appliance Power Hub', 'Lighting', -350, 150, 900, 10, 12, 10, goldMat, 'Toggled Kitchen Power Mains.');
    createInteractiveProp('Poolside Deck Light Switch', 'Lighting', 580, 150, 500, 10, 12, 10, goldMat, 'Toggled Garden & Underwater Pool Lights.');

    // Doors
    const createDoor = (name: string, px: number, py: number, pz: number, w: number, h: number, d: number, mat: THREE.Material, isOpen: boolean) => {
      const mesh = addBox(px, py, pz, w, h, d, mat, !isOpen);
      const box = new THREE.Box3().setFromObject(mesh);
      doorsRef.current.push({ name, pos: [px, py, pz], isOpen, box, mesh });
    };

    createDoor('Main Living Glass Doors', -388, 130, 0, 16, 260, 260, glassMat, true);
    createDoor('Social Lounge Acoustic Doors', -388, 130, 1010, 16, 260, 260, walnutMat, false);
    createDoor('Pool Terrace Glass Sliders', 588, 130, 0, 16, 260, 440, glassMat, true);

    const handleKeyDown = (e: KeyboardEvent) => {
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
      if (e.code === 'KeyE') {
        // Check doors
        doorsRef.current.forEach((door) => {
          const dist = new THREE.Vector3(door.pos[0], stateRef.current.pos.y, door.pos[2]).distanceTo(stateRef.current.pos);
          if (dist < 350) {
            door.isOpen = !door.isOpen;
            door.mesh.visible = !door.isOpen;
            if (door.isOpen) {
              door.box.makeEmpty();
            } else {
              door.box.setFromObject(door.mesh);
            }
            showFeedback(`${door.isOpen ? 'Opened' : 'Closed'} ${door.name}`);
          }
        });

        // Check props/appliances/switches
        propsRef.current.forEach((prop) => {
          const dist = new THREE.Vector3(prop.pos[0], stateRef.current.pos.y, prop.pos[2]).distanceTo(stateRef.current.pos);
          if (dist < 320) {
            prop.isActivated = !prop.isActivated;
            showFeedback(`[${prop.category}] ${prop.name}: ${prop.actionMessage}`);
          }
        });
      }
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
      if (touchCapable) return;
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
    let movePointerId: number | null = null;
    let lookPointerId: number | null = null;
    let moveOrigin = { x: 0, y: 0 };
    let lookLast = { x: 0, y: 0 };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      event.preventDefault();
      setIsTouchDevice(true);
      const rect = canvas.getBoundingClientRect();
      const localX = event.clientX - rect.left;

      if (localX < rect.width * 0.5 && movePointerId === null) {
        movePointerId = event.pointerId;
        moveOrigin = { x: event.clientX, y: event.clientY };
      } else if (localX >= rect.width * 0.5 && lookPointerId === null) {
        lookPointerId = event.pointerId;
        lookLast = { x: event.clientX, y: event.clientY };
      } else {
        // Additional fingers are deliberately ignored; they must not trigger browser pinch zoom.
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
      if (event.pointerId !== movePointerId && event.pointerId !== lookPointerId) return;
      event.preventDefault();

      if (event.pointerId === movePointerId) {
        const dx = event.clientX - moveOrigin.x;
        const dy = event.clientY - moveOrigin.y;
        const maxRadius = 64;
        const length = Math.hypot(dx, dy);
        const factor = length > maxRadius ? maxRadius / length : 1;
        stateRef.current.touchMoveDir.set(
          THREE.MathUtils.clamp((dx * factor) / maxRadius, -1, 1),
          THREE.MathUtils.clamp((-dy * factor) / maxRadius, -1, 1)
        );
      } else if (event.pointerId === lookPointerId) {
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
      if (event.pointerId === movePointerId) {
        movePointerId = null;
        stateRef.current.touchMoveDir.set(0, 0);
      }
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
        if (playerBox.intersectsBox(prop.box)) return true;
      }

      return false;
    };

    let animationFrameId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.1);
      const st = stateRef.current;
      const speed = (st.keys.shift ? 650 : 350) * dt;

      const forward = new THREE.Vector3(Math.sin(st.yaw), 0, Math.cos(st.yaw));
      const right = new THREE.Vector3(Math.cos(st.yaw), 0, -Math.sin(st.yaw));

      const moveDir = new THREE.Vector3();
      if (st.keys.w) moveDir.add(forward);
      if (st.keys.s) moveDir.sub(forward);
      if (st.keys.d) moveDir.add(right);
      if (st.keys.a) moveDir.sub(right);

      if (st.touchMoveDir.lengthSq() > 0) {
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
          ambientLight.intensity = 0.25;
          sunLight.intensity = 0.4;
        } else {
          scene.background.setHex(0x0f172a);
          ambientLight.intensity = 0.6;
          sunLight.intensity = 2.2;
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
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handlePointerMoveTouch);
      canvas.removeEventListener('pointerup', releaseTouchPointer);
      canvas.removeEventListener('pointercancel', releaseTouchPointer);
      canvas.removeEventListener('lostpointercapture', releaseTouchPointer);
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleInteract = () => {
    doorsRef.current.forEach((door) => {
      const dist = new THREE.Vector3(door.pos[0], stateRef.current.pos.y, door.pos[2]).distanceTo(stateRef.current.pos);
      if (dist < 450) {
        door.isOpen = !door.isOpen;
        door.mesh.visible = !door.isOpen;
        if (door.isOpen) {
          door.box.makeEmpty();
        } else {
          door.box.setFromObject(door.mesh);
        }
        showFeedback(`${door.isOpen ? 'Opened' : 'Closed'} ${door.name}`);
      }
    });

    propsRef.current.forEach((prop) => {
      const dist = new THREE.Vector3(prop.pos[0], stateRef.current.pos.y, prop.pos[2]).distanceTo(stateRef.current.pos);
      if (dist < 400) {
        prop.isActivated = !prop.isActivated;
        showFeedback(`[${prop.category}] ${prop.name}: ${prop.actionMessage}`);
      }
    });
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
        {!isPointerLocked && !isTouchDevice && (
          <div className="absolute inset-0 z-20 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center pointer-events-none">
            <div className="bg-slate-900/90 border border-amber-500/50 text-amber-300 px-6 py-4 rounded-2xl shadow-2xl flex flex-col items-center gap-2 text-center pointer-events-auto cursor-pointer" onClick={() => containerRef.current?.requestPointerLock()}>
              <MousePointer className="w-6 h-6 animate-bounce text-amber-400" />
              <div className="text-sm font-bold text-white">Click anywhere to explore the furnished villa</div>
              <div className="text-xs text-slate-300">Kitchen · TV · Gym · Makeup · Lights · [E] to use appliances</div>
            </div>
          </div>
        )}

        <div className="absolute inset-0 pointer-events-none md:hidden flex justify-between z-5 opacity-25">
          <div className="w-1/2 border-r border-dashed border-white/40 flex items-center justify-center text-xs text-white font-mono">
            [Left Touch Pad: Move]
          </div>
          <div className="w-1/2 flex items-center justify-center text-xs text-white font-mono">
            [Right Touch: Look Around]
          </div>
        </div>

        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-none z-10">
          {feedbackMessage && (
            <div className="bg-emerald-950/90 border border-emerald-500/50 text-emerald-200 px-4 py-2 rounded-xl text-xs font-mono shadow-xl">
              {feedbackMessage}
            </div>
          )}
          <div className="bg-slate-900/80 backdrop-blur-md border border-slate-700/80 text-amber-300 px-4 py-2 rounded-xl text-xs font-medium shadow-xl flex items-center gap-2">
            <Footprints className="w-3.5 h-3.5" />
            <span>{isTouchDevice ? 'Left touch: move · Right touch: look · Pinch zoom disabled' : '[E] Use Appliance/TV/Gym/Makeup · WASD Move · 360° Mouse Look'}</span>
          </div>
        </div>

        <div className="absolute bottom-6 right-6 md:hidden flex flex-col gap-2 z-10">
          <button
            type="button"
            onClick={handleInteract}
            className="w-16 h-16 rounded-full bg-amber-500 hover:bg-amber-600 active:scale-95 text-slate-950 font-bold text-xs shadow-2xl flex items-center justify-center border-2 border-amber-300"
          >
            USE
          </button>
        </div>
      </div>
    </div>
  );
}
