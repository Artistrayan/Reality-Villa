# Visual Identity & Design System (v1.0.0)

> **White-Label Portability**: The current working name **Reality Villa** is injected at runtime from Core Platform configuration (`/api/v1/core/config/public` and `design/tokens.json`). Brand name, slug, primary accent, and wordmark swap without refactoring components.

## 1. Brand Identity
- **Aesthetic Direction**: Architectural Luxury × Spatial Broadcast. Calm travertine neutrals, deep evening obsidian, crisp glass hairlines, and warm golden-hour amber highlights (`#B45309`).
- **Anti-Generic Restraint**: Zero rainbow gradients, zero decorative pill clutter, zero fake telemetry tickers, zero nested card-in-card boxes.
- **Wordmark**: Single-line `Plus Jakarta Sans` Semibold/Bold wordmark (`tracking-tight`).

## 2. Color System (60-30-10 Budget)
- **60% Canvas**: Light `#F8FAFC` / Dark `#090D16`
- **30% Structural Surfaces**: Light `#FFFFFF` & `#F1F5F9` (`border #E2E8F0`) / Dark `#111827` & `#1E293B` (`border #1F2937`)
- **10% Accent**: Obsidian `#0F172A` (Light CTA) / Crisp White `#F8FAFC` (Dark CTA) + Architectural Bronze `#B45309` for active spatial highlights.
- **Semantic States (Always Paired with Text/Icons)**: Success `#16A34A`, Warning `#D97706`, Error `#DC2626`, Info `#0284C7`.

## 3. Typography & Tabular Discipline
- **Display**: `Plus Jakarta Sans` (Weights 600–700, `text-wrap: balance`)
- **Body**: `DM Sans` (Weights 400–600, 15px–16px, line-height 1.5–1.7)
- **Telemetry / IDs / Timestamps**: `JetBrains Mono` with `font-variant-numeric: tabular-nums`

## 4. Spacing, Grid & Radii
- **4px Spatial Base Grid**: `4, 8, 16, 24, 32, 48, 64`
- **12-Column Desktop Grid** (`1440px` max container, `24px` gutter, `256px` persistent sidebar on Console/Admin routes; `8-col` tablet; `4-col` mobile with `44px` minimum touch targets)
- **Nested Radius Rule**: `r_inner = r_outer - padding` (`14px` outer card -> `8px` inner action control with `6px` inset).

## 5. Iconography & Motion
- **Iconography**: Unified `lucide-react` 1.5px stroke set, strictly functional affordance-only (no line-by-line decorative icons).
- **Motion**: Compositor-only (`transform`, `opacity`), settling in `120ms–200ms` via `cubic-bezier(0.16, 1, 0.3, 1)`, respecting `prefers-reduced-motion`.

## 6. Mandatory Interaction State Matrix (Every View)
1. **Loading**: Geometry-matched skeleton rows/cards (`<= 2px` delta) or inline spinner inside triggered button.
2. **Empty**: Concise explanation of missing dataset + single clear primary CTA.
3. **Error**: Recoverable inline alert banner with explicit cause and Retry action.
4. **Success**: Non-blocking confirmation banner (`role="status"`).
5. **Disabled**: Reduced contrast (`opacity-50`) + tooltip/helper reason.
6. **Offline**: Explicit network banner + cached read-only state without silent write loss.
7. **Permission Denied (403)**: Role requirement explanation without exposing restricted fields.
