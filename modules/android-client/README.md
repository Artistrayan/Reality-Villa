# @reality-villa/android-client — Native Android Client (Stage 1 Core Integration)

Native Kotlin + Jetpack Compose Android client connecting directly to the shared versioned Core Platform Backend (`/api/v1/core/*`) and Firebase Authentication.

## Architecture Guarantees
1. **Shared Versioned Backend**: Communicates exclusively with `/api/v1/core/*` via `CoreApiClient`.
2. **Authoritative Backend Auth & RBAC**: Retrieves fresh Firebase ID Tokens via `FirebaseAuthRepository` and sends `Authorization: Bearer <token>`; never derives or elevates roles/permissions locally.
3. **Native Non-Browser Transport**: Sends `X-Client-Platform: android` and **omits browser `Origin` headers**, matching Core Backend's CORS separation for Web vs Native clients.
4. **HTTPS Enforced**: `network_security_config.xml` enforces TLS in release builds while permitting `10.0.2.2` / `localhost` only for debug emulator testing.

## Configuration Before Building
1. Place your real `google-services.json` (downloaded from Firebase Console for project `robotic-maker-99v0l` and applicationId `com.realityvilla.client`) inside `modules/android-client/app/google-services.json`.
2. Set the Backend URL via **one** of:
   - Environment variable: `export ANDROID_API_BASE_URL="https://<your-backend-host>"`
   - Gradle property: `-PAPI_BASE_URL=https://<your-backend-host>`
   - `modules/android-client/local.properties`: `api.base.url=https://<your-backend-host>`

## Build, Test, Install & Device Acceptance Gate
Run from `modules/android-client/` on a workstation or CI runner with JDK 17 + Android SDK:

```bash
# 1. Run unit tests (MockWebServer contract verification)
gradle test

# 2. Build real debug & release APKs
gradle assembleDebug
gradle assembleRelease

# 3. Install APK onto connected Android device or emulator
adb install -r app/build/outputs/apk/debug/app-debug.apk

# 4. Launch app and verify live connection to shared Backend
adb shell am start -n com.realityvilla.client.debug/com.realityvilla.client.MainActivity
```

### Physical / Emulator Acceptance Checklist
- [ ] App launches cleanly and fetches `GET /api/v1/core/config/public` + `GET /api/v1/core/health` from configured `BuildConfig.API_BASE_URL`.
- [ ] Sign-in via Firebase Auth acquires a valid ID token and resolves role/permissions from `GET /api/v1/core/identity/me` (`HTTP 200`).
- [ ] Display name mutation (`PATCH /api/v1/core/identity/me`) persists in Firestore and records an `audit_events` entry.
- [ ] Requests without `Origin` header succeed on Android, while unauthorized actions return `401`/`403` from Backend.
