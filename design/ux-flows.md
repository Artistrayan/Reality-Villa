# Complete Sitemap, UX Flows & State Specifications

## Status Legend
- **Implemented & Live (Stage 1)**: Connected to `/api/v1/core/*`, Firebase Auth, and Cloud Firestore.
- **Designed Blueprint (Stages 2–10)**: Full UX flow, component contract, and error/offline state specification ready for sequential module implementation.

---

## Pillar 1: User Application (`User App`)
| Screen | Implementation Status | Entry Point | Primary Action | Loading / Empty / Error / Offline Behavior |
|---|---|---|---|---|
| **Landing & Showcase** | **Live (Stage 1)** | `/` | View brand, zones, sign in | Fetches `/config/public` & `/health`; offline banner if unreachable |
| **Sign-In / Registration** | **Live (Stage 1)** | Top bar CTA | Google OAuth popup (`signInWithPopup`) | Disables CTA while pending; shows inline error if popup closed |
| **User Profile & Bio** | **Live (displayName) / Blueprint (bio)** | Sidebar -> Profile | Update display name (`PATCH /identity/me`) | Inline spinner, validation error on 1–80 chars, 403 if suspended |
| **Presence Goal & Season Application** | **Blueprint (Stage 8)** | Seasons -> Apply | Submit presence goal + season slot request | Form validation, duplicate-application guard, back-navigation preserved |
| **Review & Acceptance Status** | **Blueprint (Stage 8)** | Applications -> Status | Track Pending / Approved / Waitlisted / Rejected | Pull-to-refresh + real-time Firestore listener |
| **Seasons & Villas Directory** | **Blueprint (Stage 8)** | Navigation -> Villas | Filter open/active seasons and villa capacities | Skeleton grid -> empty state -> retry on failure |
| **Notifications** | **Blueprint (Stage 6/8)** | Header Drawer | Mark read / jump to target event | Bounded 50-item feed, offline fallback notice |
| **Account & Security Settings** | **Live (Stage 1)** | Console -> Overview / Audit | View verified UID, role, own audit trail | `401` redirects to sign-in; `403` displays role block |

## Pillar 2: Contestant 3D Experience (`Modules 2–5: Blueprint`)
- **Flow**: Authenticated `contestant` selects assigned Villa -> pre-flight WebGL/Android hardware tier check -> connects to Dedicated Server + WebRTC Signaling -> spawns Avatar in Living Lounge.
- **Controls**: Virtual dual-thumbstick (Android) / WASD + Mouse (Desktop), Sprint/Walk/Sit/Interact contextual prompt, Mic mute/push-to-talk HUD, Spatial Voice proximity indicator, Active Roster drawer, Live Event banner, Clean Exit + Auto-Rejoin token on transient disconnect.
- **Edge States**: Network drop triggers non-blocking `"Reconnecting to Villa Server..."` overlay with countdown and manual `"Return to Lobby"` exit.

## Pillar 3: Spectator Experience (`Modules 6–9: Blueprint`)
- **Flow**: Verified `spectator` selects active Villa -> chooses live stream quality (`360p / 720p / 1080p`) -> enters read-only Spectator HUD (zero avatar movement authority).
- **Capabilities**: Zone switcher (`Pool`, `Garden`, `Kitchen`, `Living Lounge`, `Dining`, `Entertainment Hall`), Static vs Bounded Free Camera switcher (wall-collision & private-zone occlusion enforced server-side), Participant roster, Zone audio channel toggle, Live Voting ballot modal (one ballot per account, double-submit locked), Authorized Results view, Clean Exit to Directory.

## Pillar 4: Administration Panel
| Module | Implementation Status | Core / Future Route |
|---|---|---|
| **Overview Dashboard & Health** | **Live (Stage 1)** | `/api/v1/core/health` |
| **User & RBAC Management** | **Live (Stage 1)** | `/api/v1/core/identity/users`, `PATCH /role` |
| **Global Brand & Config** | **Live (Stage 1)** | `/api/v1/core/config` |
| **Service Registry & Probes** | **Live (Stage 1)** | `/api/v1/core/services`, `POST /probe` |
| **Immutable Audit Log** | **Live (Stage 1)** | `/api/v1/core/audit` |
| **Seasons / Villas / Admissions / Capacity** | **Blueprint (Stage 8)** | Reserved `season-management` contracts |
| **Events / Voting / Violations / CMS / Analytics** | **Blueprint (Stages 9–10)** | Reserved `voting` & `administration` contracts |
