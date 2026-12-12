# Design Implementation & Verification Plan

## 1. Generated Visual Assets Inventory (Stage 1 Design Package)
| Asset ID | Aspect | Purpose | License / Source |
|---|---|---|---|
| `villa_hero_sunset` | 16:9 | Hero architectural showcase & golden-hour light reference | Project-owned generated asset |
| `villa_lounge_interior` | 4:3 | Living lounge & dining spatial zoning reference | Project-owned generated asset |
| `villa_pool_deck` | 4:3 | Poolside social firepit & dusk water lighting reference | Project-owned generated asset |
| `villa_entertainment_hall` | 4:3 | Acoustic walnut screening hall PBR material reference | Project-owned generated asset |
| `avatar_participant_studio` | 1:1 | Contestant portrait & studio shader baseline | Project-owned generated asset |
| `villa_aerial_masterplan` | 16:9 | Compound circulation & multi-zone masterplan overview | Project-owned generated asset |

## 2. Code Mapping Status
- **Connected Now (Stage 1)**: `design/tokens.json` -> CSS Custom Properties in `src/index.css` (`light` & `.dark` theme tokens via `@custom-variant dark`), reusable Design System UI components (`src/components/ds/`), and live Core Platform API integration (`src/App.tsx`).
- **Scheduled for Stage 2–10**: UE5 3D scene packaging (`modules/villa-world`), Dedicated Server replication (`modules/multiplayer`), Avatar customization (`modules/avatar`), WebRTC spatial voice (`modules/voice`), Spectator streaming (`modules/spectator`, `modules/camera-streaming`), Season/Voting (`modules/season-management`, `modules/voting`), Full Admin modules & Android client (`modules/administration`, `modules/android-client`).

## 3. Verification Criteria Checklist
- Lighthouse / Core Web Vitals responsive layout check across `375px` mobile and `1440px` desktop.
- WCAG AA contrast verification across both Light and Dark themes.
- Zero broken images (`referrerPolicy="no-referrer"` + styled fallback containers).
- Every UI action wired to a real handler and live `/api/v1/core/*` backend call.


## 4. Unreal Engine 5.9 Production Baseline

- Intended engine baseline: Unreal Engine 5.9; no committed `modules/villa-world/*.uproject` exists yet, so this is a new project baseline rather than an in-place migration.
- Use C++ for authoritative gameplay/networking and stable runtime systems; use Blueprint for reviewed content logic and iteration.
- Unreal MCP and expanded Python editor APIs may automate editor tasks, but all generated changes must be diff-reviewed, validated, and committed through Git.
- Experimental/Beta UE 5.9 features (Unreal MCP toolsets, Unreal Canvas, Gaussian Splats, Dynamic Wind, GaiA/Guided Animation, Unreal Animation Framework, Web target) are optional and must not be required for core gameplay or release builds.
- Required gates before declaring UE 5.9 adopted: compile Game + Server targets, package/start Linux Dedicated Server, package/install Android build on a physical device, run two-client replication tests, and complete a 20-minute Android thermal/performance test.
- The existing React/Vite web application remains the web spectator/admin surface until the experimental UE Web target independently passes browser, payload, memory, mobile GPU, touch, networking, and security gates.
