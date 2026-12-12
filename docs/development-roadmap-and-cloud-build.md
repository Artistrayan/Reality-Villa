# Revised Development Roadmap & Cloud Build Plan — Reality Villa

> **Scope & Authority Rule:** Core Platform architecture (`shared/`, `contracts/v1/`, `core/`, `server.ts`, `firestore.rules`) and existing Web/Android client modules remain **unchanged** by this plan. **Unreal Engine **5.9** is the selected target baseline 3D/Multiplayer engine for `modules/villa-world/`.

---

## 1. Execution Environment Split (Revised After Empirical Audit)

Empirical runtime verification confirmed that the current AI Studio Linux container runs on `gVisor (4.19.0-gvisor)` with **4.0 GiB RAM (`0B Swap`)**, **2 vCPUs**, **no GPU / Vulkan**, and **no UE5 / .NET / Android SDK toolchain**, while having full Node.js/TypeScript, `g++ 12.2`, `git`, and Express runtime capabilities.

Therefore, responsibilities are strictly divided across two environments:

| Workload | Execution Environment | Rationale |
|---|---|---|
| TypeScript contracts, Express Core Backend, Firestore rules & unit/integration tests | **Current Container** | Empirically verified (`32/32` Vitest tests, `tsc --noEmit`, `vite build`, live HTTP server on port `3000`). |
| Web Client development & GitHub Pages static build | **Current Container + GitHub Actions (`deploy-pages.yml`)** | Lightweight Vite SPA build; CI publishes to GitHub Pages. |
| Stage 2 Source Preparation (`modules/villa-world/` C++ source headers/classes, `.uproject` JSON, replication/API JSON schemas, design & protocol specs) | **Current Container (Code Authoring Only)** | Editable text/source files can be authored cleanly here, **but must NOT be reported as compiled or engine-verified** until built on Cloud Runner. |
| Native Android APK / AAB compilation & signing | **GitHub Actions (`build-android.yml` on `ubuntu-latest`)** | Standard free/hosted runner provides JDK 17, Android SDK, and Gradle `8.10.2` without risking OOM in the 4 GiB sandbox. |
| Unreal Engine 5.9 compilation (`UnrealBuildTool`), shader cooking, Dedicated Linux Server & UE5 Android/Win64 packaging | **External UE5 Cloud Build Runner (`build-ue5-cloud.yml`)** | Requires high RAM/CPU/Disk, Epic container license access, and (for client shader/visual checks) Vulkan GPU. |

---

## 2. Independent Cloud Build Plan for Unreal Engine 5

The workflow blueprint at `.github/workflows/build-ue5-cloud.yml` (`workflow_dispatch` only — never triggered automatically) executes UE5 builds cleanly outside the sandbox:

1. **Source Integration**:
   - Stage 2 engine module lives strictly under `modules/villa-world/` (`.uproject`, `Config/`, `Source/RealityVilla/`, `Content/`).
   - Dedicated Linux Server builds connect directly to Core Platform REST endpoints (`/api/v1/core/*`) over HTTPS/TLS using verified service credentials.
2. **Containerized UE5 Build Pipeline**:
   - Pulls Epic's UE 5.9 container image `ghcr.io/epicgames/unreal-engine:dev-5.9` (only after the tag is confirmed available to the linked Epic/GitHub account) using GitHub Secrets (`GHCR_EPIC_USER`, `GHCR_EPIC_TOKEN`).
   - Executes `RunUAT.sh BuildCookRun` for `LinuxServer` (Headless Dedicated Server), `Linux` (desktop client), or `Android` (UE5 mobile client APK/AAB with ASTC); `Win64` packages require a Windows Server Cloud Runner.
   - Uses a shared **Derived Data Cache (DDC)** directory/bucket (`UE5_SHARED_DDC_DIR`) so incremental cooks take minutes instead of hours.
3. **Build Artifact Storage (Never Committed to Git)**:
   - Compiled binaries, `.pak` files, APKs, AABs, and Linux Server tarballs are uploaded to **GitHub Actions Artifacts** (`retention-days: 14`), **GitHub Releases**, or **Object Storage (GCS/S3)** — never pushed into standard Git history.
4. **Honest Build Reporting Rule**:
   - No C++/UE5 or Android APK/AAB build may be reported as "succeeded" or "verified" unless its actual CI/Cloud Build run has executed and exited with status `0`.

---

## 3. Unreal Engine 5 Cloud Runner Requirements & Cost Governance

> **Strict Cost Approval Policy:** **NO paid Cloud VM, GPU instance, Cloud Build worker, or managed container registry quota will be provisioned or activated without explicitly presenting estimated costs and receiving written user approval.**

| Requirement | Linux Dedicated Server & C++ Build Runner (Headless) | Full Client Cook, Shader Test & Visual Validation Runner (GPU) |
|---|---|---|
| **Operating System** | Ubuntu 22.04 LTS or Ubuntu 24.04 LTS (`x86_64`) with Docker + Git LFS | Ubuntu 22.04 LTS / Windows Server 2022 (`x86_64`) + NVIDIA Vulkan 1.3 Driver |
| **RAM** | Minimum **32 GiB** (Recommended **64 GiB** for parallel UBT C++ linking) | Minimum **32 GiB** (Recommended **64 GiB**) |
| **CPU** | **8–16 vCPUs** (e.g., GCP `n2-standard-16` or AWS `c6i.4xlarge`) | **8–16 vCPUs** (e.g., GCP `g2-standard-8` / `g2-standard-16` or AWS `g5.2xlarge`) |
| **GPU** | Not required for headless `LinuxServer` C++ compile & server cook | **Required** for client rendering/PSO validation (NVIDIA L4 / A10G / T4, >= 16–24 GB VRAM, Vulkan 1.1+) |
| **Storage (NVMe SSD)** | **250–350 GB** fast NVMe SSD (UE5 image ~60–90 GB + repo + DDC + staging) | **350–500 GB** fast NVMe SSD |
| **Epic Games License** | GitHub account linked to **Epic Games Organization** (accept Epic EULA) + GitHub Classic/Fine-grained PAT (`read:packages`) to pull `ghcr.io/epicgames/unreal-engine` | Same Epic Games Organization + GHCR access |
| **Indicative On-Demand Cost (Spot/Preemptible reduces ~60–70%)** | ~$0.35–$0.75 / hr on-demand (stopped/terminated between runs; near $0 idle except disk snapshot) | ~$0.80–$1.40 / hr on-demand (used only during visual/client packaging windows) |

---

## 4. Android CI/CD Workflow & Secrets Management

The real workflow `.github/workflows/build-android.yml` builds and optionally signs `modules/android-client/`:
- **Runner:** Standard GitHub-hosted `ubuntu-latest` (no paid self-hosted VM needed; free within GitHub Actions public repo limits / included monthly minutes).
- **Toolchain:** JDK 17 (`Temurin`), Android SDK (`compileSdk 35`), Gradle `8.10.2`.
- **Verification Steps:** Runs `gradle testDebugUnitTest assembleDebug` on every Android PR/push, plus `assembleRelease bundleRelease` on `main` or manual dispatch, uploading artifacts (`if-no-files-found: error` on debug APK).
- **Secrets Policy (Zero Hardcoded Credentials):**
  - `GOOGLE_SERVICES_JSON_BASE64`: Base64-encoded Firebase `google-services.json` (materialized only during CI job, deleted in `if: always()` cleanup).
  - `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`: Release `.apk` (`apksigner`) and `.aab` (`jarsigner`) signing credentials stored exclusively in GitHub Repository/Environment Secrets.
  - `vars.BACKEND_API_URL`: Non-secret repository variable targeting the live Core Platform backend URL.

---

## 5. Git Exclusion & Large File Rules

The following must **never** enter standard Git commits:
- Unreal Engine installation/source (`Engine/`)
- UE5 generated/cache directories (`modules/villa-world/Binaries/`, `Intermediate/`, `Saved/`, `DerivedDataCache/`, `Build/`, `.vs/`, `.idea/`)
- Build outputs (`*.apk`, `*.aab`, `*.ipa`, `*.pak`, `*.ucas`, `*.utoc`, `*.exe`, `*.so`, `*.debug`)
- Signing keystores and Firebase mobile credentials (`*.jks`, `*.keystore`, `google-services.json`)
- Heavy binary Unreal assets (`.uasset`, `.umap`, textures, audio, FBX/GLB) **must use Git LFS** inside `modules/villa-world/.gitattributes` once binary assets are authored externally.

---

## 6. Stage 2 Status & Actionable Task Breakdown

**Stage 2 Status:** *In Preparation / Code-Authoring Only — NOT Complete until UE5 & Android Cloud Builds execute and pass.*

### A. Tasks Executable Right Now in the Current Environment
1. **Backend Core Contracts & Stage 2 Domain APIs (TypeScript / Express / Firestore)**:
   - Design and implement server-side modules & `/api/v1/world/*` or `/api/v1/seasons/*` API contracts (seasons, rooms/instances, participant state, score ledger, anti-tamper rules, Firestore security rules, and full Vitest integration tests).
2. **Authoring Pure Text / Code Artifacts for `modules/villa-world/` (Uncompiled Prep)**:
   - Author `.uproject` manifest, `DefaultEngine.ini` / `DefaultGame.ini`, module-scoped `.gitignore` + `.gitattributes` (Git LFS rules), C++ Source module definitions (`RealityVilla.Build.cs`), Core API HTTP client classes in Unreal C++, and server/client replication protocol contracts. *(Explicitly flagged as written source code pending remote UBT compilation.)*
3. **Web Client & Admin Console Enhancements**:
   - Extend the React/Vite Web Client for Stage 2 spectator/admin/season dashboards backed by real backend APIs and verify with `tsc --noEmit`, `vite build`, and Vitest.
4. **Repository & Documentation Hygiene**:
   - Stage changes cleanly for GitHub commits (with user-supplied remote push credentials when pushing) and keep OpenAPI / database schemas updated.

### B. Tasks Strictly Waiting on Cloud Build / Cloud Runner / External Devices
1. **Native Android CI Build & Physical Verification**:
   - Setting GitHub Secrets (`GOOGLE_SERVICES_JSON_BASE64`, keystore secrets) and running `.github/workflows/build-android.yml` on GitHub Actions to produce signed APKs/AABs, followed by physical/emulator `adb install` verification.
2. **Provisioning & Approving UE5 Cloud Runner**:
   - User cost approval & setup of a GitHub Self-Hosted Runner (`32–64 GiB RAM`, Ubuntu x64, Docker, Epic GHCR link) and `GHCR_EPIC_USER` / `GHCR_EPIC_TOKEN` secrets.
3. **Unreal Engine 5 Compilation & Packaging**:
   - First execution of `.github/workflows/build-ue5-cloud.yml` (`UnrealBuildTool`, `RunUAT.sh BuildCookRun`) for `LinuxServer`, `Linux`, and `Android` (plus a Windows Runner if `Win64` packaging is requested).
4. **Live GPU / Rendering / Multiplayer Runtime Verification**:
   - Baking maps/lighting, PSO/Shader compilation, 3D Villa asset validation in Unreal Editor, and multi-player network load testing against the Linux Dedicated Server.


---

## 7. UE 5.9 Adoption Decision (2026-12-12)

**Selected engine baseline: Unreal Engine 5.9.** Epic announced UE 5.9 as available on December 10, 2026. The release is particularly relevant to Reality Villa because it expands Python editor automation and Unreal MCP, adds Unreal Assistant integration for external agents, improves animation authoring, adds experimental Gaussian Splats and Dynamic Wind, and introduces an experimental WebAssembly/WebGPU web target. Official release notes: https://dev.epicgames.com/documentation/unreal-engine/unreal-engine-5-9-release-notes

### 7.1 Production policy

- Use UE 5.9 as the intended project version for all newly authored Unreal project files and C++ modules.
- Do not silently upgrade existing project assets or engine-generated files. There is currently no committed `modules/villa-world/*.uproject`; therefore there is no existing UE project to migrate.
- Keep production gameplay, multiplayer authority, persistence, authentication, and spatial voice on stable APIs and separately testable services.
- Treat Unreal MCP, Unreal Assistant agent workflows, Unreal Canvas, Gaussian Splats, Dynamic Wind, GaiA/Guided Animation, Unreal Animation Framework, and the Web platform as Experimental/Beta where Epic labels them so. They must be optional authoring or presentation capabilities, not hard runtime dependencies.
- Do not assume a feature is supported on Android just because it exists in the desktop editor. Validate Android packaging, device GPU support, memory, thermals, and sustained frame-time on physical target devices.
- Do not use the experimental Web target as a replacement for the existing React/Vite spectator and administration site until browser compatibility, payload size, memory, touch input, networking, and mobile performance pass acceptance tests.

### 7.2 AI-assisted Unreal production workflow

Use Unreal MCP + Python editor scripting as an opt-in authoring toolchain:
1. Agent reads the approved design/spec and proposes a bounded change.
2. Python/MCP applies the change in an isolated worktree or feature branch.
3. Agent captures editor state, runs available validation and performance profiling, and reports exact changed assets/classes.
4. Human review approves the change; Git diff and asset validation are required before merge.
5. CI builds the affected target on the UE 5.9 runner.

Never give an agent unrestricted production credentials, secrets, payment controls, participant personal data, or permission to publish a release. MCP is a development interface, not a production game backend.

### 7.3 UE 5.9 acceptance gates

Before the engine baseline is considered verified, a real UE 5.9 installation or source build must pass:
- Open and validate the committed `.uproject` with UE 5.9; verify all required plugins and module descriptors.
- Compile the Game and Server targets with UnrealBuildTool.
- Package a Linux Dedicated Server and start it; verify authoritative join/leave and replication with at least two real clients.
- Package an Android Development build using the exact UE 5.9-supported Android SDK/NDK/JDK toolchain; install and launch it on a physical Android device.
- Run a 20-minute thermal/performance session on a mid-range Android target and capture Unreal Insights/GPU metrics.
- Validate reconnect, server loss, API timeout, expired authentication, and graceful shutdown.
- Record engine commit/build identifier, host OS, SDK/NDK/JDK versions, runner image digest, build logs, test reports, and artifact checksums.

### 7.4 Container and runner caveat

The manual workflow now defaults to the candidate tag `dev-5.9`, but the existence/accessibility of that exact GHCR tag and the internal RunUAT path have **not** been verified by a successful pull/build. The workflow must remain manual. If the image or tag is unavailable, do not fall back silently to 5.4 or another version; use an authorized UE 5.9 source-built runner or update the workflow only after validating the official image and its layout.

No paid runner, GPU, cloud VM, registry plan, or storage is provisioned by this change. Cost approval remains mandatory.
