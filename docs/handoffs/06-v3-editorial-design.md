# Handoff 06 — V3 Editorial Print, White Newsprint Stock & Typography Overhaul

**Owner:** `editorial-design-worker`
**Owned Files Updated/Created:**
- `src/textures/paperTexture.ts`
- `src/textures/newspaperCanvas.ts`
- `docs/handoffs/06-v3-editorial-design.md`

---

## 1. Crisp Archival White Newsprint Stock (`src/textures/paperTexture.ts`)

Replaced the painted brown/tan newsprint texture with clean, tactile archival white / bright ivory stock so the twin overhead warm brown & golden-yellow 3D point lights physically sculpt the antique patina and shadows in PBR.

- **Texture Resolution:** Updated from `1024 × 1380` to **`1024 × 1672`** to match the `4.4 × 7.2` broadsheet aspect ratio without vertical stretching (`leftBaseMap`, `rightBaseMap`, `bumpMap`, `roughnessMap`).
- **Paper Albedo Gradient:** `#f7f6f1` (`PAPER_COLORS.base`) → `#f4f3ed` → `#efeee8` (bright archival newsprint, zero brown blotches or sepia foxing).
- **Physical Paper Micro-Detail:**
  - Delicate sheet formation clouding (`rgba(255, 255, 252, 0.05..0.11)` & `rgba(218, 215, 206, 0.035..0.08)`).
  - Faint rotary-press horizontal web tooth striations (`3px` pitch).
  - Micro wood-pulp fibers (`3,800` scaled) and warm-grey/ivory newsprint flecks (`2,200` scaled).
  - Gentle cool-ivory perimeter margin toning (`rgba(186, 182, 173, 0.24 -> 0)`).
  - Subtle broadsheet horizontal mid-fold crease at `y = 0.5 * height`.
  - **Center Spine Crease Valley Shading (`spineEdge`):** Neutral charcoal-stone valley shading (`rgba(30, 29, 27, 0.52)` at the gutter fold with an arched paper catchlight `rgba(255, 255, 253, 0.16)` at `~18–22%` from the gutter) along the right edge of `leftBaseMap` / `leftPrintMap` and left edge of `rightBaseMap` / `rightPrintMap` / `frontCoverMap`.
- **PBR Surface Maps:**
  - `bumpMap`: Organic paper cockle waves, rotary web tooth, `7,200` micro-fibers, and horizontal mid-fold crease trough.
  - `roughnessMap`: Dry matte archival newsprint centered at `0.91` (`rgb(232)`, range `0.87..0.95`).

---

## 2. Iconic `"The Daily News"` Masthead & Front Cover (`src/textures/newspaperCanvas.ts`)

### Ink & Halftone Palette
- Primary carbon ink: `#111110` (`PAPER_COLORS.inkPrimary`)
- Body copy charcoal ink: `#181715`
- Muted editorial metadata ink: `#46433d`
- Reversed white ink / photo inner mat: `#f7f6f1` (`PAPER_COLORS.base`)
- Archival halftone plate stock: `#f2f1ec` with contrast-boosted 45° dot screen, `4–5px` heavy outer black frame, `7–11px` crisp white inner mat, and `1.6px` inner photo hairline.

### Engraved `"The Daily News"` Masthead Architecture (Front Cover & Open Left Page)
- **Heraldic Press Crest Bar:** Centered `ESTABLISHED 1919 · SPECIAL HISTORICAL BROADSHEET` flanked by eight-point press stars, diamonds, and double tapered rules.
- **Engraved Multi-Pass Nameplate (`drawEngravedMasthead`):** `"The Daily News"` in `UnifrakturMaguntia` (`186px` max on Front Cover, `166px` max on Open Left Page, `68px` mini-masthead on Right Page & Back Cover) rendered with `+2.5px` engraved drop-shadow echo, `+1.2px` crisp white relief separation, multi-pass carbon black bolding, fine stroke weight boost, and flanking eight-point stars.
- **Ornamental Double-Bordered Ear Boxes (`drawEarBox`):** Heavy `3.6px` outer border, `1.4px` inner frame, corner diamond pips:
  - Left Ear Box: `FINAL EDITION` / `FINAL · 50¢` / `BERLIN · LONDON`
  - Right Ear Box: `EST. 1919` / `VOL. CXIV` / `NO. 314 · ARCHIVE`
- **Heavy Thick-Thin-Thick Triple Editorial Rule (`drawTripleRule`):** `8px + 2px + 3px` (`4px` gaps).
- **Reverse-Black Dateline Ribbon (`drawDatelineRibbon`):** Solid `#111110` bar (`58px` cover / `52px` open left page) with inset white hairline threads and crisp white lettering (`VOL. CXIV · NO. 314` | `FRIDAY, NOVEMBER 10, 1989 · SPECIAL HISTORICAL BROADSHEET` | `EXTRA EDITION` / `PAGE 1 · FINAL`).

### Front Cover Composition (`frontCoverMap`, `2048 × 3344`)
- **Top 18% (`y = 44..425`):** Heraldic crest bar, monumental engraved `"The Daily News"` masthead with flanking Ear Boxes, thick-thin-thick triple rule, reverse-black dateline ribbon, and double rule.
- **Front Banner Zone (`y = 430..880`):** Giant extra-bold `Oswald 700` banner **`THE WALL FALLS`** (fitted up to `220px`, extra press stroke weight) + heavy `6px` rule + reverse-black `Playfair Display 900` subhead bar (`BERLIN BREACHES THE IRON CURTAIN AT MIDNIGHT`, `46px`) + italic `Playfair Display 700` deck (`35px`).
- **Centerpiece Photograph (`y = 880..1925`):** `1856 × 928px` double-framed archival halftone of Brandenburg Gate & Berliners atop the Wall (`5px` outer black rule + `11px` white inner mat), followed by a bold tinted caption bar (`66px`) with `6px` left accent bar and triple divider rule.
- **Lower Broadsheet Composition (`y = 1949..3210` — zero empty vertical gaps):**
  - **Left 62.5% (`1160px`):** Bold 2-column front-page lead story (`GATES SWING OPEN AT BORNHOLMER STRASSE`, `60px` `Playfair Display 900`, `26px` inverted kicker, `28px` italic byline, `35px` `Newsreader` 2-column body with 3-line drop cap and bottom pull-quote box).
  - **Right 35.5% (`660px`):** Heavy double-bordered **`INSIDE TODAY'S EDITION`** Index & Highlights column listing all 6 numbered stories (`01`–`06` black number badges, kickers, `27px` `Playfair Display 900` headlines, `22px` summary teasers) plus a framed archival pull-quote box at the bottom.
- **Bottom Folio Rule (`y = 3230..3280`):** Heavy double rule + full-width edition folio.

---

## 3. Classroom-Readable Open Spread Typography (`2048 × 3344`)

### Open Page Headers
- **Left Page (`v < 0.23`, `y = 46..744`):** Full `"The Daily News"` engraved masthead + Ear Boxes + triple rule + reverse-black dateline ribbon + `Oswald 700` spread banner (`112px` max) + `38px` italic deck + mono story locator strip + closing triple rule at `y = 722`.
- **Right Page (`v < 0.15`, `y = 52..475`):** Engraved `"The Daily News"` mini-masthead (`68px`) + centered `SPECIAL REPORT · NOVEMBER 10, 1989` + reverse-black `PAGE 2` badge + triple rule + `Oswald 700` right-page banner (`VOICES FROM THE BREACH · A CONTINENT REDRAWN`, `94px` max) + `35px` italic deck + right-page dispatch locator strip + closing triple rule at `y = 456`.

### Section Typography Scale & Anti-Overflow Auto-Fit Engine
Every section clips strictly to `section.rect` and uses an auto-fit multi-column flow solver (`layoutBodyColumns` / `drawBodyColumns`) that guarantees **100% of body text renders without clipping** while preserving both **top-right dot clearance (`120px` at `2048px`)** and **bottom-right Next-button clearance (`92px` at `2048px`)**:

| Element | Font & Weight | Size (`2048 × 3344`) | Body Mask (`1024 × 1672`) |
|---|---|---|---|
| Kicker Badge | `Oswald 700` (white on `#111110`) | `26–29px` | `#000000` (unblurred) |
| Section Headline | `Playfair Display 900` (`#111110`) | `62–76px` (`1.05` leading) | `#000000` (unblurred) |
| Section Byline | `Newsreader italic 400` (`#46433d`) | `26–27px` | `#ffffff` (blurred until focused) |
| Halftone Illustration | 45° dot screen + `4.5px` rule + `8px` white mat | Aspect-tailored | `#000000` (unblurred) |
| Photo Caption | `Newsreader italic 400` (`#46433d`) | `23–24px` | `#ffffff` (blurred until focused) |
| Drop Cap | `Playfair Display 900` (3-line span) | `~3.15 × lineH` | `#ffffff` (blurred until focused) |
| Body Copy (Lead `600` / Body `400`) | `Newsreader` (`#181715`, `1.34` leading) | `35–39px` target (auto-fit floor `30px`) | `#ffffff` (blurred until focused) |
| Pull-Quote Box | `Playfair Display italic 700` (`#111110`, ruled box) | `32–36px` | `#ffffff` (text lines masked) |

### Section Layout Map
1. **Section 01 (`night-at-bornholmer`, Left, `1147 × 1471`):** Top halftone plate (`wall-silhouettes`), 2 balanced columns (`36px` target), 3-line drop cap, pull-quote box above `92px` bottom-right Next-button clearance.
2. **Section 02 (`schabowski-slip`, Left narrow, `676 × 1471`):** Top halftone plate (`press-camera`), 1 generous column (`36px` target), 3-line drop cap, pull-quote box above `92px` bottom-right clearance.
3. **Section 03 (`twenty-eight-years`, Left wide strip, `1884 × 836`):** Wide chronology strip (`timeline-strip`), 2 generous columns (`38px` target), 3-line drop cap, `92px` bottom-right clearance.
4. **Section 04 (`voices-on-the-wall`, Right wide hero, `1884 × 1070`):** Split layout — Left 45% halftone (`crowd-celebration`) + caption + framed pull-quote box (`35px`); Right 55% 2 balanced columns (`39px` target) + `92px` bottom-right clearance.
5. **Section 05 (`europe-redrawn`, Right bottom-left, `901 × 1505`):** Top halftone map (`europe-map`), 2 balanced columns (`35px` target), 3-line drop cap, pull-quote box above `92px` bottom-right clearance.
6. **Section 06 (`legacy-in-ink`, Right bottom-right, `922 × 1505`):** Top halftone sector map (`checkpoint-map`), 2 balanced columns (`35px` target), 3-line drop cap, pull-quote box above `92px` bottom-right clearance.

---

## 4. Sweep Pages & Back Cover Consistency
- **4 Sweep Pages (`sweepPageMaps`, `1024 × 1672`):** Painted on the new crisp archival white newsprint stock with engraved `"The Daily News"` running headers, reverse-black folio tags, triple editorial rules, bold `Oswald 700` headlines, double-framed halftone plates, and 2-column body copy.
- **Back Cover (`backCoverMap`, `2048 × 3344`):** Updated from legacy `"The Chronicle Archive"` to **`The Daily News`** on crisp white newsprint stock with engraved folio header, triple rules, edition directory, Europe reference map, and 4 archival wire bulletins.

---

## 5. Body-Mask Alignment Contract (`leftBodyMaskMap` & `rightBodyMaskMap`)
- **Resolution & ColorSpace:** `1024 × 1672` (`0.5×` print scale), `THREE.LinearSRGBColorSpace`, linear mipmap filtering.
- **Strict Mask Separation:**
  - `#000000` (sharp in overview): Masthead, ear boxes, dateline ribbon, page banners, section borders, inverted kicker badges, section headlines, horizontal/vertical rules, and halftone plates.
  - `#ffffff` (blurred until targeted section is selected): All bylines, photo captions, 3-line drop caps, lead & body paragraphs, and pull-quote text lines, with `3px` mask padding (`6px` at print scale) plus vertical ascender/descender margin (`y - 2, h + 4`) so no glyph edges leak outside the blur mask.
- **Exported API Compatibility:** `PaperTextureSet`, `createPaperTextures`, `paintAgedNewsprintBackground`, `NewspaperPrintAssets`, and `createNewspaperPrintAssets` remain 100% signature-compatible.
