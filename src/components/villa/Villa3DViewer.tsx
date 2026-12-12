import React, { useRef, useState, useEffect, useCallback } from 'react';
import * as THREE from 'three';
import { Camera, Moon, Sun, RotateCcw, Footprints, Sparkles, Navigation, X, Box, MousePointer } from 'lucide-react';
import { VillaZoneId } from '../../../shared/types/world.ts';

interface Villa3DViewerProps {
  onClose?: () => void;
  initialZoneId?: VillaZoneId;
}

export function Villa3DViewer({ onClose }: Villa3DViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeZoneName, setActiveZoneName] = useState('1. Main Entrance & Reception');
  const [cameraMode, setCameraMode] = useState<'3P' | '1P'>('3P');
  const [isNight, setIsNight] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [showZoneMenu, setShowZoneMenu] = useState(false);
  const [isPointerLocked, setIsPointerLocked] = useState(false);

  const stateRef = useRef({
    pos: new THREE.Vector3(-1240, 96, 0),
    yaw: 0,
    pitch: 0,
    cameraMode: '3P' as '3P' | '1P',
    isNight: false,
    keys: { w: false, a: false, s: false, d: false, shift: false },
  });

  const doorsRef = useRef<{ name: string; pos: number[]; isOpen: boolean; mesh: THREE.Mesh }[]>([]);
  const feedbackTimerRef = useRef<number | null>(null);

  const showFeedback = useCallback((msg: string) => {
    setFeedbackMessage(msg);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setFeedbackMessage(null), 3500);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    scene.fog = new THREE.FogExp2(0x0f172a, 0.0008);

    const camera = new THREE.PerspectiveCamera(65, container.clientWidth / container.clientHeight, 10, 20000);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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

    const villaGroup = new THREE.Group();
    scene.add(villaGroup);

    const addBox = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material) => {
      const geom = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      villaGroup.add(mesh);
      return mesh;
    };

    // Slabs & Floors
    addBox(-400, -12, 0, 2000, 24, 3050, travertineMat);
    addBox(-1550, -12, 0, 300, 22, 900, travertineMat);
    addBox(1280, -12, -75, 1360, 22, 3150, travertineMat);
    addBox(2380, -16, 0, 840, 20, 3400, lawnMat);

    // Perimeter walls
    addBox(-1770, 70, 0, 40, 160, 3450, slateMat);
    addBox(2800, 70, 0, 40, 160, 3450, slateMat);
    addBox(500, 70, 1720, 4600, 160, 40, slateMat);
    addBox(500, 70, -1770, 4600, 160, 40, slateMat);

    // Ceilings
    addBox(-400, 370, 0, 2020, 30, 3090, plasterMat);

    // Walls
    addBox(-1400, 180, 305, 24, 360, 290, plasterMat);
    addBox(-1400, 180, -305, 24, 360, 290, plasterMat);
    addBox(-400, 180, 1500, 2000, 360, 24, plasterMat);
    addBox(-600, 180, -1550, 1600, 360, 24, plasterMat);
    addBox(-400, 180, 300, 24, 360, 1200, plasterMat);
    addBox(-500, 180, 550, 1800, 360, 24, plasterMat);
    addBox(-400, 180, -550, 2000, 360, 24, plasterMat);
    addBox(600, 180, 0, 24, 360, 3050, glassMat);

    // Swimming Pool
    const poolX = 1425, poolZ = 200;
    addBox(poolX, -75, poolZ, 750, 150, 800, slateMat);
    addBox(poolX, -82, poolZ, 710, 140, 760, travertineMat);
    addBox(poolX, -16, poolZ, 700, 6, 750, waterMat);

    // Furniture
    addBox(100, 30, -40, 320, 50, 95, fabricMat);
    addBox(100, 55, -85, 320, 60, 30, fabricMat);
    addBox(240, 30, -150, 90, 50, 180, fabricMat);
    addBox(100, 22, -40, 120, 35, 160, goldMat);
    addBox(-130, 45, 1080, 105, 90, 290, travertineMat);
    addBox(300, 40, 1060, 120, 75, 260, walnutMat);
    addBox(-1160, 35, -1120, 220, 50, 190, walnutMat);
    addBox(-500, 35, -1240, 210, 50, 170, walnutMat);
    addBox(-900, 30, 1260, 300, 50, 90, fabricMat);
    addBox(-1160, 30, 980, 90, 50, 240, fabricMat);
    addBox(1280, 310, -1150, 800, 24, 520, slateMat);
    addBox(1280, 24, -1150, 150, 75, 270, walnutMat);

    // Cypress trees
    const treePositions = [
      [2160, 1180], [2440, 620], [2380, -40], [2460, -760], [2200, -1380], [-1560, 1120], [-1560, -1120]
    ];
    treePositions.forEach(([tx, tz]) => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 280), walnutMat);
      trunk.position.set(tx, 140, tz);
      villaGroup.add(trunk);
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(90, 8, 8), lawnMat);
      leaves.position.set(tx, 320, tz);
      villaGroup.add(leaves);
    });

    doorsRef.current = [
      { name: 'Main Living Glass Doors', pos: [-388, 0, 0], isOpen: true, mesh: addBox(-388, 130, 0, 16, 260, 260, glassMat) },
      { name: 'Social Lounge Acoustic Doors', pos: [-388, 1010, 0], isOpen: false, mesh: addBox(-388, 130, 1010, 16, 260, 260, walnutMat) },
      { name: 'Pool Terrace Glass Sliders', pos: [588, 0, 0], isOpen: true, mesh: addBox(588, 130, 0, 16, 260, 440, glassMat) },
    ];

    const handleKeyDown = (e: KeyboardEvent) => {
      const k = stateRef.current.keys;
      if (e.code === 'KeyW' || e.code === 'ArrowUp') k.w = true;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') k.s = true;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') k.a = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') k.d = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') k.shift = true;
      if (e.code === 'KeyV') {
        const nextMode = stateRef.current.cameraMode === '3P' ? '1P' : '3P';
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
        stateRef.current.pos.set(-1240, 96, 0);
        showFeedback('Returned to Main Entrance & Reception');
      }
      if (e.code === 'KeyE') {
        doorsRef.current.forEach((door) => {
          const dist = new THREE.Vector3(door.pos[0], stateRef.current.pos.y, door.pos[2]).distanceTo(stateRef.current.pos);
          if (dist < 350) {
            door.isOpen = !door.isOpen;
            door.mesh.visible = !door.isOpen;
            showFeedback(`${door.isOpen ? 'Opened' : 'Closed'} ${door.name}`);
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

    // Pointer Lock & Mouse Look for 360-degree free camera rotation
    const handlePointerMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== container) return;
      const sensitivity = 0.0035;
      stateRef.current.yaw -= e.movementX * sensitivity;
      stateRef.current.pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, stateRef.current.pitch - e.movementY * sensitivity));
    };

    const handleCanvasClick = () => {
      if (document.pointerLockElement !== container) {
        container.requestPointerLock();
      }
    };

    const handlePointerLockChange = () => {
      setIsPointerLocked(document.pointerLockElement === container);
    };

    container.addEventListener('click', handleCanvasClick);
    document.addEventListener('mousemove', handlePointerMove);
    document.addEventListener('pointerlockchange', handlePointerLockChange);

    // Touch look support for mobile
    let touchStartX = 0;
    let touchStartY = 0;
    let isTouchingLook = false;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        const t = e.touches[0];
        if (t.clientX > window.innerWidth * 0.3) {
          touchStartX = t.clientX;
          touchStartY = t.clientY;
          isTouchingLook = true;
        }
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isTouchingLook || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - touchStartX;
      const dy = t.clientY - touchStartY;
      touchStartX = t.clientX;
      touchStartY = t.clientY;

      stateRef.current.yaw -= dx * 0.005;
      stateRef.current.pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, stateRef.current.pitch - dy * 0.005));
    };

    const handleTouchEnd = () => { isTouchingLook = false; };

    container.addEventListener('touchstart', handleTouchStart);
    container.addEventListener('touchmove', handleTouchMove);
    container.addEventListener('touchend', handleTouchEnd);

    let animationFrameId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.1);
      const st = stateRef.current;
      const speed = (st.keys.shift ? 700 : 380) * dt;

      const forward = new THREE.Vector3(Math.sin(st.yaw), 0, Math.cos(st.yaw));
      const right = new THREE.Vector3(Math.cos(st.yaw), 0, -Math.sin(st.yaw));

      const moveDir = new THREE.Vector3();
      if (st.keys.w) moveDir.add(forward);
      if (st.keys.s) moveDir.sub(forward);
      if (st.keys.d) moveDir.add(right);
      if (st.keys.a) moveDir.sub(right);

      if (moveDir.lengthSq() > 0) {
        moveDir.normalize();
        st.pos.addScaledVector(moveDir, speed);
      }

      st.pos.x = Math.max(-1700, Math.min(2750, st.pos.x));
      st.pos.z = Math.max(-1700, Math.min(1600, st.pos.z));

      const x = st.pos.x;
      const z = st.pos.z;
      let roomName = '1. Main Entrance & Reception';
      if (x >= 600) {
        roomName = z < -650 ? '7. Outdoor Recreation Area' : '4. Garden & Swimming Pool';
      } else if (z <= -550) {
        roomName = '5. Bedrooms & Private Suites';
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

      const headPos = st.pos.clone().add(new THREE.Vector3(0, 120, 0));
      if (st.cameraMode === '1P') {
        camera.position.copy(headPos);
      } else {
        const offset = new THREE.Vector3(
          -Math.sin(st.yaw) * 320,
          180 - Math.sin(st.pitch) * 120,
          -Math.cos(st.yaw) * 320
        );
        camera.position.copy(headPos).add(offset);
      }

      const lookTarget = headPos.clone().add(new THREE.Vector3(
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
        showFeedback(`${door.isOpen ? 'Opened' : 'Closed'} ${door.name}`);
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
              <span>Reality Villa — 3D Browser Preview</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                360° Free Camera
              </span>
            </div>
            <div className="text-xs text-amber-400/90 font-mono flex items-center gap-2">
              <Sparkles className="w-3 h-3" />
              <span>{activeZoneName}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = cameraMode === '3P' ? '1P' : '3P';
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
              const nextNight = !isNight;
              setIsNight(nextNight);
              stateRef.current.isNight = nextNight;
              showFeedback(nextNight ? 'Switched to Night lighting' : 'Switched to Daylight');
            }}
            className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 inline-flex items-center gap-1.5"
          >
            {isNight ? <Moon className="w-3.5 h-3.5 text-blue-400" /> : <Sun className="w-3.5 h-3.5 text-amber-400" />}
            <span>{isNight ? 'Night' : 'Day'}</span>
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
              stateRef.current.pos.set(-1240, 96, 0);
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
            { name: '1. Main Entrance & Reception', pos: [-1240, 96, 0] },
            { name: '2. Main Living Room', pos: [100, 96, 0] },
            { name: '3. Kitchen & Dining Area', pos: [300, 96, 1060] },
            { name: '4. Garden & Swimming Pool', pos: [1425, 96, 200] },
            { name: '5. Bedrooms & Private Suites', pos: [-1080, 96, -1120] },
            { name: '6. Conversation & Social Lounge', pos: [-900, 96, 1000] },
            { name: '7. Outdoor Recreation Area', pos: [1280, 96, -1150] },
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

      <div ref={containerRef} className="flex-1 relative cursor-crosshair">
        {!isPointerLocked && (
          <div className="absolute inset-0 z-20 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center pointer-events-none">
            <div className="bg-slate-900/90 border border-amber-500/50 text-amber-300 px-6 py-4 rounded-2xl shadow-2xl flex flex-col items-center gap-2 text-center pointer-events-auto cursor-pointer" onClick={() => containerRef.current?.requestPointerLock()}>
              <MousePointer className="w-6 h-6 animate-bounce text-amber-400" />
              <div className="text-sm font-bold text-white">Click anywhere to enter 360° Free Mouse Look</div>
              <div className="text-xs text-slate-300">Move mouse to look around in all directions · WASD to walk</div>
            </div>
          </div>
        )}

        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-none z-10">
          {feedbackMessage && (
            <div className="bg-emerald-950/90 border border-emerald-500/50 text-emerald-200 px-4 py-2 rounded-xl text-xs font-mono shadow-xl">
              {feedbackMessage}
            </div>
          )}
          <div className="bg-slate-900/80 backdrop-blur-md border border-slate-700/80 text-amber-300 px-4 py-2 rounded-xl text-xs font-medium shadow-xl flex items-center gap-2">
            <Footprints className="w-3.5 h-3.5" />
            <span>WASD Move · Click 360° Mouse Look · [E] Doors · [V] 1P/3P · [L] Day/Night · [H] Entrance</span>
          </div>
        </div>

        <div className="absolute bottom-6 left-6 md:hidden flex flex-col gap-2 bg-slate-900/60 backdrop-blur-sm p-3 rounded-2xl border border-slate-700 z-10">
          <div className="text-[10px] text-slate-400 font-mono text-center">Mobile Movement</div>
          <div className="grid grid-cols-3 gap-1 w-32 h-32">
            <div />
            <button
              onTouchStart={() => { stateRef.current.keys.w = true; }}
              onTouchEnd={() => { stateRef.current.keys.w = false; }}
              onMouseDown={() => { stateRef.current.keys.w = true; }}
              onMouseUp={() => { stateRef.current.keys.w = false; }}
              className="bg-slate-800 active:bg-amber-600 rounded-lg flex items-center justify-center font-bold text-xs"
            >
              ▲
            </button>
            <div />
            <button
              onTouchStart={() => { stateRef.current.keys.a = true; }}
              onTouchEnd={() => { stateRef.current.keys.a = false; }}
              onMouseDown={() => { stateRef.current.keys.a = true; }}
              onMouseUp={() => { stateRef.current.keys.a = false; }}
              className="bg-slate-800 active:bg-amber-600 rounded-lg flex items-center justify-center font-bold text-xs"
            >
              ◀
            </button>
            <button
              onTouchStart={() => { stateRef.current.keys.s = true; }}
              onTouchEnd={() => { stateRef.current.keys.s = false; }}
              onMouseDown={() => { stateRef.current.keys.s = true; }}
              onMouseUp={() => { stateRef.current.keys.s = false; }}
              className="bg-slate-800 active:bg-amber-600 rounded-lg flex items-center justify-center font-bold text-xs"
            >
              ▼
            </button>
            <button
              onTouchStart={() => { stateRef.current.keys.d = true; }}
              onTouchEnd={() => { stateRef.current.keys.d = false; }}
              onMouseDown={() => { stateRef.current.keys.d = true; }}
              onMouseUp={() => { stateRef.current.keys.d = false; }}
              className="bg-slate-800 active:bg-amber-600 rounded-lg flex items-center justify-center font-bold text-xs"
            >
              ▶
            </button>
          </div>
        </div>

        <div className="absolute bottom-6 right-6 md:hidden flex flex-col gap-2 z-10">
          <button
            type="button"
            onClick={handleInteract}
            className="w-16 h-16 rounded-full bg-amber-500 hover:bg-amber-600 active:scale-95 text-slate-950 font-bold text-xs shadow-2xl flex items-center justify-center border-2 border-amber-300"
          >
            INTERACT
          </button>
        </div>
      </div>
    </div>
  );
}
