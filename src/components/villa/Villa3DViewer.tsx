import React, { useRef, useState, useEffect, useCallback } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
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
      THREE.MathUtils.clamp(x / radius, -1, 1),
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
    scene.background = new THREE.Color(0xc8d1d2);
    scene.fog = new THREE.FogExp2(0xc8d1d2, 0.00022);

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

    const travertineTexture = makeSurfaceTexture('#c9b9a5', ['#f1e8dc', '#9d8b76', '#e3d4c0'], 3, 5);
    const walnutTexture = makeSurfaceTexture('#3a2418', ['#9a6840', '#170f0b', '#70482d'], 2, 1);
    const marbleTexture = makeSurfaceTexture('#e8e4de', ['#9b8c7d', '#ffffff', '#b5a99c'], 2, 2);
    if (travertineTexture) travertineMat.map = travertineTexture;
    if (walnutTexture) walnutMat.map = walnutTexture;
    if (marbleTexture) applianceMat.map = marbleTexture;
    travertineMat.needsUpdate = true;
    walnutMat.needsUpdate = true;
    applianceMat.needsUpdate = true;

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

    // Luxury architectural detailing: layered stone floors, walnut wall panels,
    // brass reveals, full-height glazing, coffered ceiling and curated lighting.
    const brassTrim = new THREE.MeshStandardMaterial({ color: 0xc5a15b, metalness: 0.82, roughness: 0.22 });
    const darkBronze = new THREE.MeshStandardMaterial({ color: 0x30251e, metalness: 0.62, roughness: 0.34 });
    const linen = new THREE.MeshStandardMaterial({ color: 0xeadfcd, roughness: 0.94 });
    const velvet = new THREE.MeshStandardMaterial({ color: 0xb9a58b, roughness: 0.9 });
    const foliage = new THREE.MeshStandardMaterial({ color: 0x294a32, roughness: 0.92 });
    const foliageLight = new THREE.MeshStandardMaterial({ color: 0x52734b, roughness: 0.9 });
    const warmEmitter = new THREE.MeshStandardMaterial({ color: 0xffd9a1, emissive: 0xffa64d, emissiveIntensity: 1.4, roughness: 0.35 });

    const addCylinder = (x:number,y:number,z:number,rTop:number,rBottom:number,height:number,mat:THREE.Material,segments=20) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop,rBottom,height,segments),mat);
      mesh.position.set(x,y,z); mesh.castShadow=true; mesh.receiveShadow=true; villaGroup.add(mesh); return mesh;
    };
    const addSphere = (x:number,y:number,z:number,sx:number,sy:number,sz:number,mat:THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1,16,12),mat);
      mesh.position.set(x,y,z); mesh.scale.set(sx,sy,sz); mesh.castShadow=true; mesh.receiveShadow=true; villaGroup.add(mesh); return mesh;
    };
    const addDetailBox = (x:number,y:number,z:number,w:number,h:number,d:number,mat:THREE.Material) => addBox(x,y,z,w,h,d,mat,false);

    // Recessed ceiling coves and continuous brass shadow gaps.
    addDetailBox(-400,348,0,1960,5,3000,brassTrim);
    addDetailBox(-400,356,0,1930,10,2960,plasterMat);
    for (const x of [-1320,-760,-200,360]) {
      addDetailBox(x,334,0,12,18,2920,walnutMat);
    }
    for (const z of [-1420,-720,0,720,1420]) {
      addDetailBox(-400,334,z,1940,18,12,walnutMat);
    }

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
    for(let i=0;i<18;i++){
      const flame=addSphere(492,95+(i%3)*7,-770+i*29,5,12+(i%4)*3,5,new THREE.MeshBasicMaterial({color:i%2?0xff8a36:0xffc36a}));
      flame.userData.flickerPhase=i*0.7;
    }

    // Statement chandelier: brass rings, suspension rods and warm glass globes.
    for(const radius of [92,138]){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(radius,3,8,64),brassTrim);
      ring.rotation.x=Math.PI/2; ring.position.set(80,300,-30); villaGroup.add(ring);
    }
    for(let i=0;i<8;i++){
      const angle=(Math.PI*2*i)/8;
      addCylinder(80+Math.cos(angle)*112,315,-30+Math.sin(angle)*112,1.8,1.8,48,darkBronze,8);
      addSphere(80+Math.cos(angle)*112,276,-30+Math.sin(angle)*112,12,16,12,warmEmitter);
    }
    const chandelierLight = new THREE.PointLight(0xffd3a0, 115, 900, 2);
    chandelierLight.position.set(80,260,-30); villaGroup.add(chandelierLight);

    // Floor inlays and large-format stone tile joints.
    for(let x=-1320;x<=520;x+=460) addDetailBox(x,-0.5,0,2,1,2980,new THREE.MeshStandardMaterial({color:0x9e8d7b,roughness:0.7}));
    for(let z=-1320;z<=1320;z+=460) addDetailBox(-400,-0.4,z,1980,1,2,new THREE.MeshStandardMaterial({color:0x9e8d7b,roughness:0.7}));

    // Layered rugs to soften the lounge and bedroom suites.
    const rugMat = new THREE.MeshStandardMaterial({color:0x8c8175,roughness:1});
    const rugBorderMat = new THREE.MeshStandardMaterial({color:0x4a3b30,roughness:1});
    addDetailBox(90,1,-120,620,3,420,rugBorderMat);
    addDetailBox(90,3,-120,590,2,390,rugMat);
    addDetailBox(-1080,1,-1120,520,3,440,rugBorderMat);
    addDetailBox(-1080,3,-1120,490,2,410,linen);

    // Kitchen island, waterfall stone ends, integrated induction surface and brass pendants.
    addDetailBox(60,48,1120,430,92,150,marbleTexture ? applianceMat : travertineMat);
    addDetailBox(60,96,1120,450,8,170,marbleTexture ? applianceMat : travertineMat);
    addDetailBox(60,103,1120,240,3,72,slateMat);
    for(const x of [-90,60,210]){
      const pendant=new THREE.Mesh(new THREE.ConeGeometry(28,38,24),brassTrim);
      pendant.position.set(x,275,1110); villaGroup.add(pendant);
      addCylinder(x,320,1110,1.5,1.5,75,darkBronze,8);
      const glow=new THREE.PointLight(0xffd6a0,18,260,2); glow.position.set(x,250,1110); villaGroup.add(glow);
    }

    // Exterior luxury landscaping: mature trees, clipped shrubs and warm path bollards.
    const addTree=(x:number,z:number,height:number) => {
      addCylinder(x,height*0.34,z,13,19,height*0.68,walnutMat,10);
      addSphere(x,height*0.76,z,height*0.24,height*0.29,height*0.24,foliage);
      addSphere(x-22,height*0.68,z+18,height*0.16,height*0.18,height*0.16,foliageLight);
      addSphere(x+20,height*0.7,z-16,height*0.17,height*0.2,height*0.17,foliage);
    };
    for(const [x,z,h] of [[2050,-1250,440],[2500,-950,520],[2450,1050,480],[1950,1420,420],[900,-1550,400],[1000,1450,390]] as number[][]) addTree(x,z,h);
    for(let i=0;i<18;i++){
      const x=760+(i%6)*330;
      const z=-1450+Math.floor(i/6)*260;
      addSphere(x,42,z,54,38,54,foliage);
      addSphere(x,65,z,42,38,42,foliageLight);
    }
    for(const [x,z] of [[800,-700],[1100,-700],[1800,-700],[2100,-700],[800,900],[1100,900],[1800,900],[2100,900]] as number[][]){
      addCylinder(x,38,z,9,12,76,darkBronze,12);
      addSphere(x,78,z,12,5,12,warmEmitter);
      const bollardLight=new THREE.PointLight(0xffc77d,7,180,2); bollardLight.position.set(x,82,z); villaGroup.add(bollardLight);
    }

    // Pool coping, deck inlays, sun loungers and a sculptural fire bowl.
    addDetailBox(poolX,-4,poolZ-430,850,18,24,travertineMat);
    addDetailBox(poolX,-4,poolZ+430,850,18,24,travertineMat);
    addDetailBox(poolX-410,-4,poolZ,24,18,840,travertineMat);
    addDetailBox(poolX+410,-4,poolZ,24,18,840,travertineMat);
    const loungerMat = new THREE.MeshStandardMaterial({color:0xd9d0c2,roughness:0.9});
    for(const [x,z] of [[1950,-160],[1950,80],[1950,320]] as number[][]){
      addDetailBox(x,28,z,105,14,220,darkBronze);
      addDetailBox(x,48,z-20,100,16,130,loungerMat);
      addDetailBox(x,78,z+62,100,66,14,loungerMat);
      for(const legX of [x-42,x+42]) for(const legZ of [z-82,z+82]) addCylinder(legX,12,legZ,3,3,24,darkBronze,8);
    }
    addCylinder(2220,22,430,82,92,32,darkBronze,40);
    addCylinder(2220,40,430,62,70,6,slateMat,40);
    const fireCore=addSphere(2220,53,430,30,18,30,new THREE.MeshBasicMaterial({color:0xff762e}));
    const fireGlow=new THREE.PointLight(0xff8a3d,45,380,2); fireGlow.position.set(2220,90,430); villaGroup.add(fireGlow);

    // Pergola over the outdoor recreation lounge.
    for(const x of [760,1510]) for(const z of [-1450,-900]) addCylinder(x,175,z,12,12,350,darkBronze,12);
    for(let z=-1450;z<=-900;z+=70) addDetailBox(1135,350,z,790,12,18,walnutMat);
    addDetailBox(1135,330,-1175,790,8,28,brassTrim);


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

    // Licensed, real-world GLB furniture assets. Procedural furniture remains as a fallback
    // until each remote GLB has loaded successfully. Models are CC0 assets sourced from Poly Haven.
    const gltfLoader = new GLTFLoader();
    gltfLoader.setCrossOrigin('anonymous');
    const loadRealFurniture = (
      name: string,
      url: string,
      position: [number, number, number],
      rotationY = 0,
      scale = 100
    ) => {
      gltfLoader.load(
        url,
        (gltf) => {
          const model = gltf.scene;
          model.name = name;
          model.scale.setScalar(scale);
          model.position.set(position[0], position[1], position[2]);
          model.rotation.y = rotationY;
          model.traverse((node) => {
            if (node instanceof THREE.Mesh) {
              node.castShadow = true;
              node.receiveShadow = true;
              node.frustumCulled = true;
            }
          });
          model.updateMatrixWorld(true);
          const bounds = new THREE.Box3().setFromObject(model);
          if (bounds.isEmpty() || bounds.getSize(new THREE.Vector3()).length() < 1) {
            console.warn('[Reality Villa] Invalid GLB furniture bounds:', name);
            return;
          }
          // Normalize imported glTF origin to the villa floor while preserving its authored proportions.
          model.position.y -= bounds.min.y;
          model.updateMatrixWorld(true);
          villaGroup.add(model);
          const worldBounds = new THREE.Box3().setFromObject(model);
          propsRef.current.push({
            name,
            category: 'Imported CC0 Furniture',
            pos: [position[0], model.position.y, position[2]],
            box: worldBounds,
            mesh: model,
            isActivated: false,
            actionMessage: 'Inspected imported furniture asset.'
          });
          showFeedback(`3D asset loaded: ${name}`);
        },
        undefined,
        (error) => {
          console.warn(`[Reality Villa] GLB could not be loaded: ${name}`, error);
        }
      );
    };

    // Image3D distributes these self-contained Poly Haven models under CC0 1.0.
    // The browser preview uses the same original GLB files with embedded PBR materials.
    loadRealFurniture(
      'Modern Arm Chair 01 — Poly Haven',
      'https://image3d.io/models/files/modern-arm-chair-01/modern-arm-chair-01.glb',
      [260, 0, -330],
      Math.PI * 0.18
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
      'Steel Frame Shelves 01 — Poly Haven',
      'https://image3d.io/models/files/steel-frame-shelves-01/steel-frame-shelves-01.glb',
      [-1540, 0, 900],
      Math.PI * 0.5
    );
    loadRealFurniture(
      'Wooden Display Shelves 01 — Poly Haven',
      'https://image3d.io/models/files/wooden-display-shelves-01/wooden-display-shelves-01.glb',
      [-1550, 0, -1050],
      Math.PI
    );

    // Coordinated furnishing pass: every villa zone receives imported, textured GLB furniture.
    // Sofa 01 is a separately listed CC0 asset; armchairs, tables and shelving retain their
    // original embedded materials and are reused where the room function calls for them.
    loadRealFurniture(
      'Sofa 01 — Main Living Room',
      'https://image3d.io/models/files/sofa-01/sofa-01.glb',
      [80, 0, -250],
      Math.PI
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
            prop.mesh.traverse((node) => {
              if (!(node instanceof THREE.Mesh)) return;
              const materials = Array.isArray(node.material) ? node.material : [node.material];
              for (const material of materials) {
                if (material instanceof THREE.MeshStandardMaterial) {
                  if (prop.name.includes('Television')) {
                    material.emissive.setHex(prop.isActivated ? 0x244b78 : 0x050505);
                    material.emissiveIntensity = prop.isActivated ? 1.8 : 0.15;
                  } else if (prop.category === 'Lighting') {
                    material.emissive.setHex(prop.isActivated ? 0xffbd66 : 0x000000);
                    material.emissiveIntensity = prop.isActivated ? 1.2 : 0;
                  } else {
                    material.emissive.setHex(prop.isActivated ? 0x6d4a20 : 0x000000);
                    material.emissiveIntensity = prop.isActivated ? 0.32 : 0;
                  }
                }
              }
            });
            if (prop.name.includes('Treadmill')) prop.mesh.userData.running = prop.isActivated;
            showFeedback(`[${prop.category}] ${prop.name}: ${prop.isActivated ? 'Activated' : 'Deactivated'} · ${prop.actionMessage}`);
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
        if (playerBox.intersectsBox(prop.box)) return true;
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
      fireGlow.intensity = 38 + Math.sin(elapsed * 5.2) * 8;
      fireCore.scale.y = 0.8 + Math.sin(elapsed * 6.5) * 0.18;
      chandelierLight.intensity = st.isNight ? 145 : 65;
      villaGroup.traverse((node) => {
        if (node instanceof THREE.Mesh && node.userData.flickerPhase !== undefined) {
          const pulse = 0.82 + Math.sin(elapsed * 7 + node.userData.flickerPhase) * 0.18;
          node.scale.y = pulse;
        }
      });
      for (const prop of propsRef.current) {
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
          ambientLight.intensity = 0.25;
          sunLight.intensity = 0.4;
        } else {
          scene.background.setHex(0xc8d1d2);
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
        <div className="absolute bottom-9 right-5 z-20 md:hidden pointer-events-none">
          <div className="rounded-full border border-white/20 bg-slate-950/35 px-3 py-2 text-[10px] text-white/75 backdrop-blur-md">Swipe to look</div>
        </div>

        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-none z-10">
          {feedbackMessage && (
            <div className="bg-emerald-950/90 border border-emerald-500/50 text-emerald-200 px-4 py-2 rounded-xl text-xs font-mono shadow-xl">
              {feedbackMessage}
            </div>
          )}
          <div className="bg-slate-900/80 backdrop-blur-md border border-slate-700/80 text-amber-300 px-4 py-2 rounded-xl text-xs font-medium shadow-xl flex items-center gap-2">
            <Footprints className="w-3.5 h-3.5" />
            <span>{isTouchDevice ? 'Joystick: forward · back · left · right  |  Swipe right side: look  |  USE: interact' : '[E] Interact · WASD Move · Mouse Look · Shift Run · V Camera'}</span>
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
