# Cross-Platform Deployment & Verification Guide (Web + Native Android)

Reality Villa supports two independent production clients communicating exclusively with the shared versioned Core Platform Backend (`/api/v1/core/*`).

## 1. Shared Security & Authority Boundaries
1. **Single Authoritative Backend**: All identity token verification (`verifyIdToken`), 6-role RBAC enforcement, global platform configuration, SSRF-guarded service registry, and immutable audit logging run strictly on the Express Core Platform backend (`server.ts` / `core/src/`).
2. **Zero Critical Frontend Logic**: Neither the Web client nor the Native Android client grants roles, bypasses account suspension, mutates scores/season state locally, or skips server-side authorization checks.
3. **CORS Isolation (Web vs. Native Android)**:
   - `createCorsMiddleware` in `core/src/middleware/security.ts` treats `req.headers.origin` strictly as a browser security boundary:
     - **Web Browsers**: Must match either same-origin or an explicit HTTP/HTTPS origin listed in `CORS_ALLOWED_ORIGINS` / `GITHUB_PAGES_ORIGIN` / `APP_URL`. Wildcard `*` entries, empty `Origin: ""`, `"null"`, and unlisted origins are rejected with `HTTP 403`. Preflight `OPTIONS` exposes `X-Client-Platform` in `Access-Control-Allow-Headers`.
     - **Native Android Clients**: Native `OkHttp` requests do not emit a browser `Origin` header (`origin === undefined`). The backend allows them through CORS without emitting browser `Access-Control-Allow-Origin` headers, while all protected routes continue to enforce `Authorization: Bearer <Firebase ID Token>` and RBAC checks.

---

## 2. Web Client (GitHub Pages Subpath Deployment)
- **Vite Base Path (`VITE_BASE_PATH`)**: `vite.config.ts` normalizes `VITE_BASE_PATH` (defaulting to `/`). For GitHub Pages project sites (`https://<owner>.github.io/<repo>/`), set `VITE_BASE_PATH="/<repo>/"`.
- **Static Image Bundling**: `src/components/ds/ProductShowcase.tsx` imports architectural renders via ES module imports so Vite hashes and prefixes asset URLs cleanly for project subpaths.
- **Independent Backend Endpoint (`VITE_API_BASE_URL`)**: `src/lib/core-api-client.ts` reads `VITE_API_BASE_URL` (for example `https://api.yourdomain.com`). When omitted, requests default to same-origin (`""`) for local development and Cloud Run preview.
- **Automated CI/CD**: `.github/workflows/deploy-pages.yml` runs `npm ci`, `npm run lint`, `npm test`, and `npm run build` with:
  - `VITE_BASE_PATH="/${{ github.event.repository.name }}/"`
  - `VITE_API_BASE_URL="${{ vars.BACKEND_API_URL }}"`
  It also copies `dist/index.html` to `dist/404.html` for GitHub Pages SPA routing fallback.
- **Backend CORS Configuration for GitHub Pages**:
  Set on your Backend host:
  ```env
  CORS_ALLOWED_ORIGINS="https://<github-username-or-org>.github.io"
  ```

---

## 3. Native Android Client (`modules/android-client/`)
- **Stack**: Kotlin, Jetpack Compose Material 3, Firebase Auth Android SDK (`firebase-auth`), OkHttp (`4.12.0`), Gradle Kotlin DSL.
- **Backend Targeting**: Configured via `ANDROID_API_BASE_URL` env var, `-PAPI_BASE_URL=...`, or `modules/android-client/local.properties` (`api.base.url=...`). Exposed as `BuildConfig.API_BASE_URL`.
- **Client Header & Auth**: `CoreApiClient.kt` sends `X-Client-Platform: android` and `Authorization: Bearer <token>`, never attaches browser `Origin` headers, and connects strictly to `/api/v1/core/*`.
- **Network Security**: `network_security_config.xml` enforces HTTPS (`cleartextTrafficPermitted="false"`) in release builds, while allowing emulator `10.0.2.2` / `localhost` only in debug overrides.

---

## 4. Acceptance Criteria & Environment Limitations
To certify full production readiness on an external CI runner or local workstation with JDK 17 + Android SDK (`adb`):
1. Run `gradle test` in `modules/android-client/`.
2. Build real debug & release APKs (`gradle assembleDebug`, `gradle assembleRelease`).
3. Install onto a physical device or emulator (`adb install -r app/build/outputs/apk/debug/app-debug.apk`).
4. Verify live end-to-end connectivity from Android against the deployed Backend (`GET /api/v1/core/config/public`, Firebase login + `GET /api/v1/core/identity/me`, and audited `PATCH /api/v1/core/identity/me`).
5. **Current Sandbox Note**: The AI Studio preview Linux container lacks JDK 17, Android SDK, `gradle`, and `adb`; therefore, Android Gradle APK compilation and physical device installation must be executed outside this container using the checklist in `modules/android-client/README.md`.
