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
