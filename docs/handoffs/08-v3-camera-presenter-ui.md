# Handoff 08 — V3 Camera Choreography, Presenter Controls & Editorial UI

## Owned Files Updated
- `src/interaction/SpaceCamera.ts`
- `src/interaction/HotspotOverlay.ts`
- `src/ui/PresentationHUD.ts`
- `src/ui/styles.css`

---

## 1. Two-Shot Camera Choreography (`src/interaction/SpaceCamera.ts`)

| Stage / Phase | Camera Shot | Start Pose (`pos` / `lookAt`) | End Pose (`pos` / `lookAt`) | Behavior |
|---|---|---|---|---|
| `flyIn` (`0.0s – 2.2s`) | `1` | `(-4.8, 2.3, 6.8)` / `(-1.6, 1.5, -1.2)` | `(-1.5, 3.6, 5.4)` / `(-0.2, 0.3, -0.1)` | Low-angle kinetic tracking shot alongside the billowing incoming newspaper with subtle sinusoidal arc lift. |
| `closedReady` (Hard Cut at `2.2s`) | `2` | **INSTANT HARD CUT** to `(0.0, 10.8, 5.0)` / `(0.0, 0.0, 0.12)` | Same + subtle gentle breathing (`±0.035..0.04` ramped in over `0.35s`) | Zero slow blend between Shot 1 and Shot 2; aspect-adjusted on narrow screens (`aspect < 1.55`). |
| `opening` (`0.0s – 5.95s`) | `2` | Captured `closedReady` pose -> Sweep End `(0.08, 11.45, 5.65)` / `(0.0, -0.08, 0.18)` | Wide Overview `(0.0, 12.6, 4.1)` / `(0.0, 0.0, 0.14)` | Subtle wider pull-back & orbit during 5-leaf sweep (`sweepProgress`), then graceful `easeInOutQuart` zoom-out (`zoomOutProgress`) into wide spread overview. |
| `openInteractive` | `2` | Overview `(0.0, 12.6, 4.1)` / `(0.0, 0.0, 0.14)` | Free-roam or focused section | Left-drag pan, wheel zoom, right/Shift-drag orbit, double-click reset overview, `focusSection(section)`, `exitFocus()`. |
| `closing` (`closeProgress: 0 -> 1`) | `2` | Captured current overview pose | `CLOSED_SHOT2_POS (0.0, 10.8, 5.0)` / `CLOSED_SHOT2_LOOK (0.0, 0.0, 0.12)` | Clears any active section focus and glides smoothly with `easeInOutQuart(closeProgress)` back to Shot 2 closed cover pose. |

### Section Focus Framing (`focusSection(section)`)
- Vertical margin: `reqHeightV = (worldHeight * 1.24) / (2 * tanHalfV)`
- Horizontal margin: `reqHeightH = (worldWidth * 1.15) / (2 * tanHalfH)`
- Downward look offset: `lookAt.z = worldCenter.z + worldHeight * 0.05` so the bottom pull-quote and floating `.hotspot-next-btn` cleanly clear the bottom HUD bar.
- `getReadabilityFactor()` remains available (`0..1`).

---

## 2. On-Section Next Prompt Button & Red Attract Dots (`src/interaction/HotspotOverlay.ts`)

### Updated API
```ts
export interface HotspotCallbacks {
  onSelect: (section: NewspaperSection) => void;
  onExit: () => void;
  onNext: () => void;
}
```

### Behavior Contract
- **6 Red Corner Attract Dots**: Pop in with staggered `easeOutBack` via `timeline.dotsProgress`. The active section's dot morphs into the Exit (`×`) badge; inactive dots stay softly visible (`opacity: 0.35`) and clickable for direct jumping.
- **Floating `.hotspot-next-btn`**:
  - Visible **only** when `timeline.isInteractive && activeSectionId !== null`.
  - Projected in 3D → 2D from the active section's bottom-right corner:
    - `u = clamp01(section.rect.u + section.rect.w - 0.02)`
    - `v = clamp01(section.rect.v + section.rect.h - 0.015)`
  - Clamped inside the viewport (`marginX = 20px`, `marginTop = 24px`, `bottomHudClearance = 84px`) so it never clips off-screen or collides with the HUD bar.
  - **Sections 1–5**: Displays `Next · 02` (up to `Next · 06`) with inline SVG right-arrow (`aria-hidden="true"`), `aria-label="Move to next section"`, invokes `callbacks.onNext()`.
  - **Section 6 (final)**: Displays `Overview` with inline SVG return icon (`aria-hidden="true"`), `aria-label="Return to full newspaper overview"`, invokes `callbacks.onExit()`.

---

## 3. Presenter Stage Controls & Editorial HUD (`src/ui/PresentationHUD.ts`, `src/ui/styles.css`)

### Updated API
```ts
export interface PresentationHUDCallbacks {
  onOpenNewspaper: () => void;
  onCloseNewspaper: () => void;
  onReplay: () => void;
  onSkipIntro: () => void;
  onResetView: () => void;
  onPrevSection: () => void;
  onNextSection: () => void;
  onSpeedChange: (speed: number) => void;
  onExitFocus?: () => void;
}
```

### Stage Action Button Visibility Rules
- **Left-Side `Open` (`.stage-action-btn.stage-open-btn`)**:
  - Positioned at `left: 28px; top: 50%`, semi-transparent dark-amber frosted glass (`rgba(18, 13, 10, 0.42)`) with warm gold hairline border.
  - Visible **only** when `timeline.canOpen === true` (`closedReady`).
  - Invokes `callbacks.onOpenNewspaper()` on click, or on `Space` / `Enter` keypress when `canOpen` is true.
- **Right-Side `Close` (`.stage-action-btn.stage-close-btn`)**:
  - Positioned at `right: 28px; top: 50%`, matching dark-amber frosted glass.
  - Visible **only** when `timeline.canClose === true && activeSectionOrder === null` (global open overview; hidden whenever zoomed into a section).
  - Invokes `callbacks.onCloseNewspaper()` on click.

### Cinema Overlays & Phase Labels
- `.cinema-cut-flash`: Non-interactive warm-gold shutter gleam driven by `timeline.cutFlash` (`max opacity: 0.22`).
- `.cinema-film-grain`: Non-interactive subtle 35mm archival grain + warm edge vignette (`opacity: 0.04`).
- `PHASE_LABELS`:
  - `flyIn`: `'Shot 1 · Fly-In'`
  - `closedReady`: `'Ready · Click Open'`
  - `opening`: `'Opening Spread'`
  - `openInteractive`: `'Present · Click Red Dots'`
  - `closing`: `'Closing Edition'`
- Interaction hint pill (`bottom: 72px`): `"Click any red dot to reveal & read · Drag to pan · Scroll to zoom"`, shown only in `openInteractive` before the first section is focused.
