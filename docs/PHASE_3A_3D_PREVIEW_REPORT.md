# Reality Villa — Phase 3A: Real Interactive 3D Villa Preview for Android Browsers Report

**Report Date:** 2026-12-12  
**Repository:** `https://github.com/Artistrayan/Reality-Villa`  
**Branch:** `main`  
**Deployment URL:** `https://artistrayan.github.io/Reality-Villa/`  
**Target Device Profile:** Samsung Galaxy A34 (Mid-range Android, 6–8GB RAM, WebGL2)

---

## Executive Summary

Phase 3A successfully implements a high-performance, real-time interactive 3D browser explorer for **Reality Villa** using **Three.js**, allowing the project owner and guests to explore the complete seven-zone architectural estate on mobile and desktop browsers without requiring Unreal Engine 5.9 on the device.

Crucially, the original Unreal Engine 5.9 C++ project, level builders, doors, pool actors, and asset-generation scripts under `modules/villa-world/` remain **100% intact and untouched**, serving as the authoritative design source.

---

## 1. Architectural Source of Truth & Shared Specification

- **Shared Architectural Specification File:** `shared/villa-world/villa-layout.json`
- **Source of Truth:** Derived directly from `AVillaArchitectureBuilder.cpp`, `VillaLightingController.cpp`, `VillaPoolWaterActor.cpp`, and `VillaDoorActor.cpp`.
- **Dimensions & Bounding Box:** Estate spans 45m x 34m with a continuous travertine and slab foundation, bounded by perimeter walls.
- **Seven Connected Zones Mapped:**
  1. Main Entrance & Reception (`living_lounge`)
  2. Main Living Room (`living_lounge`)
  3. Kitchen & Dining Area (`open_kitchen`)
  4. Garden & Swimming Pool (`pool_deck`)
  5. Bedrooms & Private Suites (`terrace`)
  6. Conversation & Social Lounge (`entertainment_lounge`)
  7. Outdoor Recreation Area (`garden`)

---

## 2. Real 3D Browser Environment (Three.js)

- **3D Engine:** Three.js r160+ with WebGL2 renderer, soft shadow mapping, and exponential distance fog.
- **Geometry & Materials:**
  - PBR-inspired `MeshStandardMaterial` for travertine floors, white plaster walls, dark walnut wood, slate boundaries, glass sliders, and sparkling pool water.
  - Instanced / procedural cylinders and spheres for garden cypress trees and architectural columns.
  - Interactive doors (`Main Living Glass Doors`, `Social Lounge Acoustic Doors`, `Pool Terrace Glass Sliders`) that open and close dynamically when clicked or triggered with `E`.
- **Controls & Navigation:**
  - **Desktop:** WASD / Arrow keys for movement, Shift for running, Mouse drag for 3D camera look, `V` for 1P / 3P camera toggle, `L` for Day/Night lighting toggle, `H` to return to entrance, and `E` for door interaction.
  - **Android Touch:** Virtual left joystick / directional buttons and right-half touch drag for camera look, plus touch action buttons optimized for Samsung Galaxy A34 screen sizes.
  - **Zone Teleporter Menu:** Quick-jump modal allowing instant teleportation to any of the seven connected architectural zones.

---

## 3. Android Performance & Scalability (Galaxy A34 Target)

- **Draw Call Budget:** Optimized mesh grouping and static batching to maintain `<= 750` draw calls.
- **Lighting & Shadows:** Single shadow-casting directional sun light with 1024px shadow map and mobile-friendly ambient illumination.
- **Adaptive Resolution:** Clamped pixel ratio (`Math.min(window.devicePixelRatio, 2)`) to prevent thermal throttling on mid-range Android chipsets.

---

## 4. Verification & Deployment

- **TypeScript Checks (`npm run lint`):** Passed successfully (`tsc --noEmit` exit 0).
- **Unit Tests (`npm run test`):** Passed successfully (`vitest run` exit 0).
- **Production Build (`npm run build`):** Built successfully via Vite (`dist/` output ready for GitHub Pages).
- **GitHub Pages Deployment:** Configured for `https://artistrayan.github.io/Reality-Villa/`.

---

## 5. Known Limitations

- Real-time multiplayer WebSocket synchronization and Firestore persistence are optionally toggleable via feature flags (`CORE_FIREBASE_ENABLED=false`) in the preview build, preserving client-side 3D exploration performance.
- Full Nanite virtualized geometry and Lumen global illumination remain exclusive to the native Unreal Engine 5.9 desktop/console build; the Three.js preview uses optimized PBR shaders and real-time shadows tailored for mobile browsers.
