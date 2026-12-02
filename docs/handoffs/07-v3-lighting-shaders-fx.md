# Handoff 07 — v3 Lighting, GLSL Shaders & Creative FX

Owner: `lighting-fx-worker`  
Modified / Created Files:
- `src/shaders/pageCurl.glsl.ts`
- `src/scene/SceneManager.ts`
- `src/scene/NewspaperRig.ts`
- `src/scene/Atmosphere.ts`
- `src/scene/FloatingHistoryText.ts`

---

## 1. Twin-Lamp High-Contrast Lighting (`CINEMATIC_LIGHTING` & `SceneManager`)

Flat directional sunlight and global bright washes have been removed. All PBR meshes and custom GLSL shaders are now driven by **two saturated overhead shadow-casting `THREE.PointLight`s** over a low moody warm fill:

| Constant (`CINEMATIC_LIGHTING`) | Value | Role |
|---|---|---|
| `backgroundHex` | `0x07060a` | Museum-dark backdrop |
| `fogHex` / `fogDensity` | `0x0a080c` / `0.017` | Exponential dark archival fog |
| `ambientHex` / `ambientIntensity` | `0x261d17` / `0.14` | Deep warm ambient floor |
| `hemiSkyHex` / `hemiGroundHex` / `hemiIntensity` | `0x3b2c20` / `0x160f0a` / `0.20` | Low moody warm hemisphere fill |
| `lamp1ColorHex` / `lamp1Intensity` / `lamp1Position` | `0xd96e1c` / `115` / `(-5.4, 7.8, 3.6)` | Top-Left-Front saturated warm brown-amber lamp (`2048×2048` PCFSoft shadows, `bias=-0.0005`, `normalBias=0.02`) |
| `lamp2ColorHex` / `lamp2Intensity` / `lamp2Position` | `0xf5b824` / `105` / `(5.6, 7.4, -2.4)` | Top-Right-Back saturated golden-yellow lamp (`1024×1024` PCFSoft shadows, `bias=-0.0005`, `normalBias=0.02`) |
| `lampParallaxRange` | `0.45` | Pointer parallax travel in world units |
| `toneMappingExposure` | `0.96` | Richer, less bright ACES Filmic exposure |

### `SceneManager` API (`src/scene/SceneManager.ts`)
- Constructor: `new SceneManager({ canvas, width?, height? })`
- `lights: SceneLights` (`{ ambientLight, hemiLight, brownLamp, yellowLamp }`)
- `setLampParallax(nx: number, ny: number): void`  
  Clamps `nx, ny ∈ [-1, 1]` and gently shifts `brownLamp` and `yellowLamp` by up to `±0.45` world units (with subtle opposing vertical rock), creating living specular sheen & micro-shadow drift across the sculpted paper crease.
- `getLampPositions(): LiveLampPositions` (`{ lamp1: THREE.Vector3; lamp2: THREE.Vector3 }`)  
  Returns live references to both point lights' `.position` vectors for zero-allocation frame sync into `NewspaperRig.update(...)` and `Atmosphere.update(...)`.
- `add(...objects)`, `resize(width, height)`, `render(camera)`, `dispose()`.

---

## 2. GLSL Shaders (`src/shaders/pageCurl.glsl.ts`)

### Shared Twin-Lamp Uniforms & Cinematic Color Grade
Both `TURNING_PAGE_FRAGMENT_SHADER` and `SPREAD_PAGE_FRAGMENT_SHADER` include:
- `uLamp1Pos` (`vec3`), `uLamp1Color` (`vec3`)
- `uLamp2Pos` (`vec3`), `uLamp2Color` (`vec3`)
- `uHemiSkyColor` (`vec3`), `uHemiGroundColor` (`vec3`)
- Per-fragment physical point-light vectors `L1 = normalize(uLamp1Pos - vWorldPos)` and `L2 = normalize(uLamp2Pos - vWorldPos)` with smooth distance attenuation `1.0 / (1.0 + 0.016 * d * d)`, curved-paper normal wrap shading, and warm fiber specular highlights.
- `applyCinematicGrade(vec3 col)` applied before `<tonemapping_fragment>`:
  - Boosts saturation `1.28×` around Rec.709 luminance so the brown-amber & golden-yellow pools richly tint crisp white newsprint.
  - Applies a smooth filmic S-curve contrast (`pow(col, vec3(1.12))` + smooth toe/shoulder) preserving HDR highlights and velvety carbon ink blacks.

### `createTurningPageMaterial(options)`
- Supports `sharedLamps?: { lamp1Pos?: THREE.Vector3; lamp2Pos?: THREE.Vector3 }` and `transparent?: boolean`.
- Adds `uSheenTime` (`float`, `-1.0` idle, `0..1` active) for a delicate warm golden sheen sweep across the front cover right after the Shot 1 → Shot 2 hard cut.

### `createSpreadPageMaterial(options)` — Target-Directed Per-Section Clarity
Replaces the old global `uReadability` uniform with strictly per-section controls:
- `uSectionClarity` (`float[3]`) — `0.0` frosted/blurred → `1.0` razor sharp per section on that page.
- `uSectionFocusWave` (`float[3]`) — `0.0 → 1.0` animated top-to-bottom focus-crystallize reveal wave with subtle warm-amber frontier gleam.
- `uActiveSectionIdx` (`float`) — `-1.0` if no active section on this page, else `0.0 | 1.0 | 2.0`.
- `uSheenTime` (`float`) — `0..1` triggers a delicate golden light sheen sweep across headlines/illustrations when settled or when a section is focused.
- **9-Tap Frosted Gaussian Blur**: For any section with clarity `0.0` (including adjacent sections beside the currently active section), pixels with `bodyMask > 0.25` receive a true 9-tap aspect-corrected Gaussian blur (`~0.0055` UV radius) blended `52%` toward the crisp white newsprint base. Headlines, rules, and illustrations stay sharp layout anchors.
- **Theatrical Focus Pool & Corner Brackets**: When `uHasAnyActiveSection > 0.5`, all unselected sections and the opposite page dim smoothly to `0.58`, while ONLY the active section shines at `1.05` framed by animated warm-gold hairline corner brackets around `uActiveRect`.

---

## 3. `NewspaperRig` 5-Stage Lifecycle (`src/scene/NewspaperRig.ts`)

- Constructor: `new NewspaperRig({ edition, paperTextures, printAssets })`
- Update signature:
  ```ts
  newspaperRig.update(
    timeline: TimelineState,
    sectionClarities: number[],              // length 6, ordered by edition.sections index (0..2 left, 3..5 right)
    activeSectionRect?: ActiveSectionHighlight | null,
    lampPositions?: { lamp1: THREE.Vector3; lamp2: THREE.Vector3 },
  ): void
  ```
- **Per-Section Clarity Contract**:
  - `sectionClarities[0..2]` map to the 3 sections on the left page (`edition.sections` order).
  - `sectionClarities[3..5]` map to the 3 sections on the right page.
  - Only the active/focused section should ramp `0 -> 1`; all other indices stay `0` (or ease back `1 -> 0` when deselected).
  - `NewspaperRig` internally tracks per-section `uSectionFocusWave` (`0.68s` top-to-bottom crystallize wave on activation) and `uSheenTime` (`0.95s` golden sweep on active section switch).
- **Stage Behavior**:
  1. `flyIn` (Shot 1): Kinetic glider arc across the twin lamp beams with banking, billowing flex, and 2 fanned trailing leaves.
  2. `closedReady` (Shot 2): Centered closed front cover (`"The Daily News"`), gentle breathing float `sin(stageTime * 1.8) * 0.035`, subtle micro-tilt, and a one-shot golden lamp shimmer right after the hard cut (`stageTime ∈ [0.10, 1.20]`).
  3. `opening` (`0.0s -> 5.95s`): Cover lifts (`0.0s -> 0.85s`) while re-centering to `X = 0`; 5 curved page turns scheduled directly on `timeline.stageTime` (`startOffsets = [0.22, 0.72, 1.26, 1.88, 2.55]`, `durations = [0.85, 0.82, 0.86, 0.98, 1.22]`, final leaf settles at `3.77s` right before `TIMING.revealStart = 3.8s`); sequential ink-soak reveal (`3.8s -> 5.55s`) with body text starting blurred (`clarity = 0`); settled sheen (`5.15s -> 5.95s`).
  4. `openInteractive`: Sculpted open spread with micro-breathing float (`0.018`), per-section `sectionClarities`, focus-crystallize waves, corner-bracket spotlight, and golden sheen.
  5. `closing` (`closeProgress: 0 -> 1`): Smooth reverse fold — cover leaf smoothly fades in on the left (`closeProgress ∈ [0, 0.12]`) and folds right-over-left (`uTurnProgress: 1 -> 0`) while `rigPivot.x` glides smoothly back to `-PAGE_WIDTH / 2`, ending seamlessly on the closed front cover.

---

## 4. `Atmosphere` & `FloatingHistoryText` Micro-FX

### `Atmosphere` (`src/scene/Atmosphere.ts`)
- Constructor: `new Atmosphere(moteCount = 160)`
- Update signature:
  ```ts
  atmosphere.update(
    elapsedTime: number,
    timeline?: TimelineState,
    lampPositions?: { lamp1: THREE.Vector3; lamp2: THREE.Vector3 },
  ): void
  ```
- Features:
  - Deep charcoal-umber dome (`#060509` / `#130f0d` / `#08060a`) with subtle twin-lamp radial overhead halos.
  - 2 ultra-subtle feathered volumetric lamp cones (`#d96e1c` opacity `0.055`, `#f5b824` opacity `0.050`) with Fresnel edge fade and table-plane guard so text contrast is never reduced; cones track live `lampPositions`.
  - ~160 ultra-fine slow warm amber dust motes concentrated softly through both light shafts.

### `FloatingHistoryText` (`src/scene/FloatingHistoryText.ts`)
- Constructor: `new FloatingHistoryText({ phrases, aroundCount = 22, underCount = 14 })`
- Update signature: `floatingText.update(timeline: TimelineState): void`
- Synced strictly to `timeline.phase === 'opening'` using `timeline.stageTime`: fades in during sweep (`0.15s -> 0.80s`), dissolves cleanly by `TIMING.revealStart + 0.7` (`4.5s`), completely hidden in `flyIn`, `closedReady`, `openInteractive`, and `closing`. Refined smaller scale and warm brown-amber archival tinting.

---

## 5. Integration Snippet for `src/main.ts`

```ts
// On pointermove (normalized nx, ny in [-1, 1]):
sceneManager.setLampParallax(nx, ny);

// Per frame inside renderStep:
const lampPositions = sceneManager.getLampPositions();
newspaperRig.update(
  latestTimeline,
  sectionClarities, // number[6]
  activeSection ? { page: activeSection.page, rect: activeSection.rect } : null,
  lampPositions,
);
floatingText.update(latestTimeline);
atmosphere.update(elapsedRealTime, latestTimeline, lampPositions);
sceneManager.render(spaceCamera.camera);
```
