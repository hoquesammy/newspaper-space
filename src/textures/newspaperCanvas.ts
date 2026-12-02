import * as THREE from 'three';
import { PAPER_COLORS } from '../config/theme';
import type {
  IllustrationType,
  NewspaperEdition,
  NewspaperSection,
} from '../types';
import { paintAgedNewsprintBackground, type SpineEdge } from './paperTexture';

export interface NewspaperPrintAssets {
  frontCoverMap: THREE.CanvasTexture;
  backCoverMap: THREE.CanvasTexture;
  sweepPageMaps: THREE.CanvasTexture[];
  leftPrintMap: THREE.CanvasTexture;
  rightPrintMap: THREE.CanvasTexture;
  leftBodyMaskMap: THREE.CanvasTexture;
  rightBodyMaskMap: THREE.CanvasTexture;
  dispose(): void;
}

const PRINT_W = 2048;
const PRINT_H = 3344;
const MASK_W = 1024;
const MASK_H = 1672;
const SWEEP_W = 1024;
const SWEEP_H = 1672;

// High-contrast carbon press ink on crisp archival white newsprint stock
const INK_DARK = PAPER_COLORS.inkPrimary; // #111110
const INK_BODY = '#181715';
const INK_MUTED = '#46433d';
const PAPER_WHITE = PAPER_COLORS.base; // #f7f6f1
const PLATE_BG = '#f2f1ec';

const FONT_MASTHEAD = '"UnifrakturMaguntia", Georgia, serif';
const FONT_HEADLINE = '"Playfair Display", Georgia, serif';
const FONT_CONDENSED = '"Oswald", "Arial Narrow", sans-serif';
const FONT_BODY = '"Newsreader", Georgia, "Times New Roman", serif';
const FONT_MONO = '"IBM Plex Mono", "Courier New", monospace';

interface MaskRecorder {
  mark(x: number, y: number, w: number, h: number): void;
}

function makeCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D canvas context for newspaper print assets');
  }
  return { canvas, ctx };
}

async function waitForFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return;
  }
  const fontSpecs = [
    '400 160px "UnifrakturMaguntia"',
    '900 78px "Playfair Display"',
    '700 48px "Playfair Display"',
    'italic 700 36px "Playfair Display"',
    '700 180px "Oswald"',
    '700 64px "Oswald"',
    '500 30px "Oswald"',
    '400 38px "Newsreader"',
    '600 38px "Newsreader"',
    '700 38px "Newsreader"',
    'italic 400 28px "Newsreader"',
    '600 24px "IBM Plex Mono"',
  ];
  const loads = fontSpecs.map((spec) => document.fonts.load(spec).catch(() => []));
  const timeout = new Promise<void>((resolve) => {
    window.setTimeout(resolve, 2600);
  });
  await Promise.race([
    Promise.allSettled([...loads, document.fonts.ready]).then(() => undefined),
    timeout,
  ]);
}

function createMaskRecorder(
  maskCtx: CanvasRenderingContext2D,
  scale: number,
): MaskRecorder {
  maskCtx.fillStyle = '#000000';
  maskCtx.fillRect(0, 0, maskCtx.canvas.width, maskCtx.canvas.height);

  return {
    mark(x: number, y: number, w: number, h: number) {
      if (w <= 0 || h <= 0) return;
      const pad = 3;
      const mx = Math.max(0, Math.floor(x * scale) - pad);
      const my = Math.max(0, Math.floor((y - 2) * scale) - pad);
      const mw = Math.min(maskCtx.canvas.width - mx, Math.ceil(w * scale) + pad * 2);
      const mh = Math.min(maskCtx.canvas.height - my, Math.ceil((h + 4) * scale) + pad * 2);
      maskCtx.fillStyle = '#ffffff';
      maskCtx.fillRect(mx, my, mw, mh);
    },
  };
}

// ============================================================================
// CLASSIC BROADSHEET RULES, ORNAMENTS & ENGRAVED MASTHEAD PRIMITIVES
// ============================================================================

function drawDoubleRule(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  thick = 5,
  thin = 2,
  gap = 5,
): number {
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(x, y, w, thick);
  ctx.fillRect(x, y + thick + gap, w, thin);
  return thick + gap + thin;
}

/** Heavy classic broadsheet thick-thin-thick triple editorial rule (8px + 2px + 3px) */
function drawTripleRule(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  top = 8,
  mid = 2,
  bot = 3,
  gap = 4,
): number {
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(x, y, w, top);
  ctx.fillRect(x, y + top + gap, w, mid);
  ctx.fillRect(x, y + top + gap + mid + gap, w, bot);
  return top + gap + mid + gap + bot;
}

function drawHairline(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width = 1.6,
  color = 'rgba(26, 25, 23, 0.52)',
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color = INK_DARK,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawEightPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color = INK_DARK,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  const points = 8;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Centered heraldic press ornament strip above the masthead */
function drawHeraldicCrestBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  label: string,
  scale = 1,
): void {
  const cx = x + w * 0.5;
  const cy = y + 12 * scale;

  ctx.save();
  ctx.font = `600 ${Math.round(18 * scale)}px ${FONT_MONO}`;
  const labelW = ctx.measureText(label).width;
  const sideGap = 36 * scale;
  const leftEnd = cx - labelW * 0.5 - sideGap;
  const rightStart = cx + labelW * 0.5 + sideGap;

  // Flanking tapered ornamental rules
  if (leftEnd > x + 40 * scale) {
    ctx.fillStyle = INK_DARK;
    ctx.fillRect(x, cy - 1.5 * scale, leftEnd - x, 2.2 * scale);
    ctx.fillRect(x + 28 * scale, cy + 3.2 * scale, leftEnd - x - 40 * scale, 1 * scale);
    drawDiamond(ctx, leftEnd + 10 * scale, cy, 6.5 * scale, 4.5 * scale);
    drawEightPointStar(ctx, cx - labelW * 0.5 - 15 * scale, cy, 7.5 * scale, 3 * scale);
  }
  if (rightStart < x + w - 40 * scale) {
    ctx.fillStyle = INK_DARK;
    ctx.fillRect(rightStart, cy - 1.5 * scale, x + w - rightStart, 2.2 * scale);
    ctx.fillRect(rightStart + 12 * scale, cy + 3.2 * scale, x + w - rightStart - 40 * scale, 1 * scale);
    drawDiamond(ctx, rightStart - 10 * scale, cy, 6.5 * scale, 4.5 * scale);
    drawEightPointStar(ctx, cx + labelW * 0.5 + 15 * scale, cy, 7.5 * scale, 3 * scale);
  }

  ctx.fillStyle = INK_DARK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + 0.5);
  ctx.restore();
}

/** Ornamental double-bordered classic newspaper Ear Box */
function drawEarBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  topText: string,
  mainText: string,
  bottomText: string,
): void {
  ctx.save();
  // Slight archival paper tint inside ear box
  ctx.fillStyle = 'rgba(17, 17, 16, 0.025)';
  ctx.fillRect(x, y, w, h);

  // Heavy outer border + crisp inner hairline border
  ctx.strokeStyle = INK_DARK;
  ctx.lineWidth = 3.6;
  ctx.strokeRect(x + 1.8, y + 1.8, w - 3.6, h - 3.6);
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);

  // Corner ornamental diamond pips
  const inset = 15;
  drawDiamond(ctx, x + inset, y + inset, 3.2, 3.2);
  drawDiamond(ctx, x + w - inset, y + inset, 3.2, 3.2);
  drawDiamond(ctx, x + inset, y + h - inset, 3.2, 3.2);
  drawDiamond(ctx, x + w - inset, y + h - inset, 3.2, 3.2);

  // Top label
  ctx.fillStyle = INK_MUTED;
  ctx.font = `600 18px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(topText, x + w * 0.5, y + h * 0.25);

  // Thin ornamental divider
  drawHairline(ctx, x + 28, y + h * 0.38, x + w - 28, y + h * 0.38, 1.1, 'rgba(17,17,16,0.45)');

  // Main bold line (fitted cleanly)
  ctx.fillStyle = INK_DARK;
  let mainSize = 32;
  while (mainSize > 20) {
    ctx.font = `700 ${mainSize}px ${FONT_CONDENSED}`;
    if (ctx.measureText(mainText).width <= w - 34) break;
    mainSize -= 1;
  }
  ctx.font = `700 ${mainSize}px ${FONT_CONDENSED}`;
  ctx.fillText(mainText, x + w * 0.5, y + h * 0.57);

  // Bottom mono note
  ctx.fillStyle = INK_DARK;
  ctx.font = `600 16px ${FONT_MONO}`;
  ctx.fillText(bottomText, x + w * 0.5, y + h * 0.8);
  ctx.restore();
}

/**
 * Multi-pass bold engraved letterpress rendering of "The Daily News" in UnifrakturMaguntia.
 * Adds subtle engraved drop-shadow (+2.5px echo) and multi-pass press ink thickness so it
 * feels unmistakably historic, authoritative, and sculptural.
 */
function drawEngravedMasthead(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  maxFontSize: number,
  minFontSize: number,
  align: CanvasTextAlign = 'center',
  withFlankingStars = true,
): { fontSize: number; textWidth: number } {
  let size = maxFontSize;
  while (size > minFontSize) {
    ctx.font = `400 ${size}px ${FONT_MASTHEAD}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }

  ctx.save();
  ctx.font = `400 ${size}px ${FONT_MASTHEAD}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  const textWidth = ctx.measureText(text).width;
  const drawX = align === 'center' ? x + maxWidth * 0.5 : align === 'right' ? x + maxWidth : x;

  const shadowOff = Math.max(2, size * 0.022);
  const highlightOff = Math.max(1, size * 0.011);
  const boldSpread = Math.max(0.65, size * 0.0075);

  // 1. Engraved hairline drop-shadow echo
  ctx.fillStyle = 'rgba(17, 17, 16, 0.24)';
  ctx.fillText(text, drawX + shadowOff, y + shadowOff);

  // 2. Subtle crisp white letterpress bevel separation
  ctx.fillStyle = 'rgba(247, 246, 241, 0.78)';
  ctx.fillText(text, drawX + highlightOff, y + highlightOff);

  // 3. Multi-pass thick carbon black ink + fine stroke weight boost
  ctx.fillStyle = INK_DARK;
  ctx.strokeStyle = INK_DARK;
  ctx.lineWidth = Math.max(0.8, size * 0.011);
  ctx.lineJoin = 'round';
  ctx.strokeText(text, drawX, y);
  ctx.fillText(text, drawX - boldSpread, y);
  ctx.fillText(text, drawX + boldSpread, y);
  ctx.fillText(text, drawX, y - boldSpread * 0.65);
  ctx.fillText(text, drawX, y + boldSpread * 0.65);
  ctx.fillText(text, drawX, y);

  // Optional flanking heraldic stars when centered with breathing room
  if (withFlankingStars && align === 'center' && maxWidth - textWidth > 76) {
    const starY = y + size * 0.56;
    const starR = Math.min(13, Math.max(7, size * 0.085));
    const offset = textWidth * 0.5 + starR * 2.2;
    drawEightPointStar(ctx, drawX - offset, starY, starR, starR * 0.42);
    drawEightPointStar(ctx, drawX + offset, starY, starR, starR * 0.42);
  }

  ctx.restore();
  return { fontSize: size, textWidth };
}

/** Reverse-black dateline ribbon bar with crisp white typography and inner press threads */
function drawDatelineRibbon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  leftText: string,
  centerText: string,
  rightText: string,
): void {
  ctx.save();
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(x, y, w, h);

  // Delicate white hairline threads inset inside the black bar
  ctx.fillStyle = 'rgba(247, 246, 241, 0.32)';
  ctx.fillRect(x + 8, y + 4, w - 16, 1.2);
  ctx.fillRect(x + 8, y + h - 5.2, w - 16, 1.2);

  const midY = y + h * 0.5 + 1;
  ctx.fillStyle = PAPER_WHITE;
  ctx.textBaseline = 'middle';

  ctx.font = `600 ${Math.round(h * 0.39)}px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText(leftText, x + 24, midY);

  ctx.font = `700 ${Math.round(h * 0.5)}px ${FONT_CONDENSED}`;
  ctx.textAlign = 'center';
  ctx.fillText(centerText, x + w * 0.5, midY);

  ctx.font = `600 ${Math.round(h * 0.39)}px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(rightText, x + w - 24, midY);
  ctx.restore();
}

// ============================================================================
// TEXT WRAPPING & FITTING UTILITIES
// ============================================================================

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  firstLineMaxWidth?: number,
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const limit = lines.length === 0 && firstLineMaxWidth !== undefined ? firstLineMaxWidth : maxWidth;
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= limit || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines?: number,
  align: CanvasTextAlign = 'left',
): { endY: number; lineCount: number } {
  const lines = wrapText(ctx, text, maxWidth);
  const count = maxLines !== undefined ? Math.min(lines.length, maxLines) : lines.length;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  const drawX = align === 'center' ? x + maxWidth * 0.5 : align === 'right' ? x + maxWidth : x;

  for (let i = 0; i < count; i++) {
    let line = lines[i];
    if (maxLines !== undefined && i === count - 1 && lines.length > count) {
      line = line.replace(/[.,;:\s]*$/, '') + '…';
    }
    ctx.fillText(line, drawX, y + i * lineHeight);
  }
  return { endY: y + count * lineHeight, lineCount: count };
}

function drawFittedSingleLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  fontTemplate: (size: number) => string,
  maxFontSize: number,
  minFontSize: number,
  align: CanvasTextAlign = 'center',
  boldStrokeRatio = 0,
): number {
  let size = maxFontSize;
  while (size > minFontSize) {
    ctx.font = fontTemplate(size);
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  ctx.font = fontTemplate(size);
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  const drawX = align === 'center' ? x + maxWidth * 0.5 : align === 'right' ? x + maxWidth : x;
  if (boldStrokeRatio > 0) {
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = Math.max(0.8, size * boldStrokeRatio);
    ctx.lineJoin = 'round';
    ctx.strokeText(text, drawX, y);
    ctx.restore();
  }
  ctx.fillText(text, drawX, y);
  return size;
}

// ============================================================================
// HIGH-CONTRAST DOUBLE-FRAMED HALFTONE ARCHIVAL ILLUSTRATION ENGINE
// ============================================================================

function renderHalftonePlate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  dotPitch: number,
  paintGrayscale: (gCtx: CanvasRenderingContext2D, gw: number, gh: number) => void,
  paintInkOverlay?: (oCtx: CanvasRenderingContext2D, ox: number, oy: number, ow: number, oh: number) => void,
  outerRuleWidth = 4.5,
  matInset = 9,
): void {
  if (w < 28 || h < 28) return;

  ctx.save();

  // Crisp archival white inner mat
  ctx.fillStyle = PAPER_WHITE;
  ctx.fillRect(x, y, w, h);

  // Heavy outer black editorial frame
  ctx.strokeStyle = INK_DARK;
  ctx.lineWidth = outerRuleWidth;
  const halfOuter = outerRuleWidth * 0.5;
  ctx.strokeRect(x + halfOuter, y + halfOuter, w - outerRuleWidth, h - outerRuleWidth);

  // Inner halftone photo rect inside white mat
  const inset = outerRuleWidth + matInset;
  const ix = x + inset;
  const iy = y + inset;
  const iw = w - inset * 2;
  const ih = h - inset * 2;
  if (iw < 12 || ih < 12) {
    ctx.restore();
    return;
  }

  // Crisp archival newsprint photographic ground
  ctx.fillStyle = PLATE_BG;
  ctx.fillRect(ix, iy, iw, ih);

  ctx.save();
  ctx.beginPath();
  ctx.rect(ix, iy, iw, ih);
  ctx.clip();

  // Sample grayscale source onto compact offscreen canvas
  const sampleW = Math.max(56, Math.round(iw / Math.max(dotPitch * 0.78, 2)));
  const sampleH = Math.max(36, Math.round(ih / Math.max(dotPitch * 0.78, 2)));
  const off = makeCanvas(sampleW, sampleH);
  off.ctx.fillStyle = '#ffffff';
  off.ctx.fillRect(0, 0, sampleW, sampleH);
  paintGrayscale(off.ctx, sampleW, sampleH);

  const imgData = off.ctx.getImageData(0, 0, sampleW, sampleH).data;

  // High-contrast classic broadsheet halftone dot screen (staggered 45-degree screen)
  ctx.fillStyle = PAPER_COLORS.halftoneDark;
  const rowStep = dotPitch * 0.87;
  const maxR = dotPitch * 0.56;
  let rowIndex = 0;

  for (let py = 0; py <= ih; py += rowStep) {
    const xOffset = (rowIndex % 2) * (dotPitch * 0.5);
    const sy = Math.min(sampleH - 1, Math.max(0, Math.floor((py / ih) * sampleH)));
    for (let px = -xOffset; px <= iw; px += dotPitch) {
      const sx = Math.min(sampleW - 1, Math.max(0, Math.floor((px / iw) * sampleW)));
      const idx = (sy * sampleW + sx) * 4;
      const lumRaw = (imgData[idx] * 0.299 + imgData[idx + 1] * 0.587 + imgData[idx + 2] * 0.114) / 255;
      // Gentle S-curve contrast boost for punchy newsprint photography on bright stock
      const lum = Math.max(0, Math.min(1, (lumRaw - 0.5) * 1.18 + 0.5));
      const darkness = 1 - lum;
      if (darkness > 0.05) {
        const r = Math.pow(darkness, 0.78) * maxR;
        ctx.beginPath();
        ctx.arc(ix + px, iy + py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    rowIndex++;
  }

  // Crisp engraved ink linework / annotations on top of halftone
  if (paintInkOverlay) {
    paintInkOverlay(ctx, ix, iy, iw, ih);
  }

  // Subtle archival darkroom edge vignette inside the photo plate
  const vig = ctx.createRadialGradient(
    ix + iw * 0.5,
    iy + ih * 0.5,
    Math.min(iw, ih) * 0.3,
    ix + iw * 0.5,
    iy + ih * 0.5,
    Math.max(iw, ih) * 0.74,
  );
  vig.addColorStop(0, 'rgba(17, 17, 16, 0)');
  vig.addColorStop(1, 'rgba(17, 17, 16, 0.26)');
  ctx.fillStyle = vig;
  ctx.fillRect(ix, iy, iw, ih);
  ctx.restore();

  // Crisp inner hairline border separating photo from white mat
  ctx.strokeStyle = INK_DARK;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(ix + 0.8, iy + 0.8, iw - 1.6, ih - 1.6);

  ctx.restore();
}

function drawWallSilhouettesScene(g: CanvasRenderingContext2D, w: number, h: number): void {
  // High-contrast dramatic night sky
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0e0e0e');
  sky.addColorStop(0.54, '#444444');
  sky.addColorStop(0.8, '#949494');
  sky.addColorStop(1, '#161616');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  // Dramatic searchlight beams slicing across Berlin night sky
  const drawBeam = (bx: number, topX: number, spread: number, alpha: number) => {
    const grad = g.createLinearGradient(bx, h * 0.84, topX, 0);
    grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(bx - spread * 0.16, h * 0.82);
    g.lineTo(topX - spread, 0);
    g.lineTo(topX + spread, 0);
    g.lineTo(bx + spread * 0.16, h * 0.82);
    g.closePath();
    g.fill();
  };
  drawBeam(w * 0.16, w * 0.42, w * 0.17, 0.78);
  drawBeam(w * 0.84, w * 0.56, w * 0.19, 0.72);
  drawBeam(w * 0.5, w * 0.51, w * 0.13, 0.62);

  // Brandenburg Gate monumental silhouette in background center
  const gx = w * 0.32;
  const gw = w * 0.36;
  const gTop = h * 0.23;
  const gBase = h * 0.67;
  g.fillStyle = '#1b1b1b';
  // Attic + entablature
  g.fillRect(gx - gw * 0.05, gTop, gw * 1.1, h * 0.095);
  g.fillRect(gx + gw * 0.17, gTop - h * 0.065, gw * 0.66, h * 0.065);
  // Quadriga chariot crest silhouette
  g.beginPath();
  g.arc(gx + gw * 0.5, gTop - h * 0.095, gw * 0.125, Math.PI, 0);
  g.fill();
  // 6 Doric columns with bright sky slices between them
  const cols = 6;
  for (let i = 0; i < cols; i++) {
    const cx = gx + (i / (cols - 1)) * (gw - gw * 0.09);
    g.fillRect(cx, gTop + h * 0.085, gw * 0.085, gBase - (gTop + h * 0.085));
  }

  // Concrete Berlin Wall parapet across foreground
  const wallY = h * 0.65;
  g.fillStyle = '#2a2a2a';
  g.fillRect(0, wallY, w, h - wallY);
  // Rounded concrete pipe cap catching floodlight
  g.fillStyle = '#6e6e6e';
  g.fillRect(0, wallY - h * 0.028, w, h * 0.038);
  // Wall panel vertical seams
  g.strokeStyle = '#121212';
  g.lineWidth = Math.max(1.2, w * 0.0045);
  for (let px = w * 0.08; px < w; px += w * 0.12) {
    g.beginPath();
    g.moveTo(px, wallY);
    g.lineTo(px, h);
    g.stroke();
  }

  // Silhouettes of jubilant Berliners standing & cheering atop the Wall
  g.fillStyle = '#080808';
  const figures = [0.08, 0.14, 0.21, 0.28, 0.35, 0.43, 0.51, 0.58, 0.66, 0.74, 0.82, 0.9];
  figures.forEach((fx, i) => {
    const x = fx * w;
    const figH = h * (0.15 + (i % 3) * 0.03);
    const torsoW = w * 0.028;
    const baseY = wallY - h * 0.015;
    g.fillRect(x - torsoW * 0.5, baseY - figH * 0.72, torsoW, figH * 0.75);
    g.beginPath();
    g.arc(x, baseY - figH * 0.83, torsoW * 0.44, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = Math.max(1.4, torsoW * 0.35);
    g.strokeStyle = '#080808';
    g.beginPath();
    g.moveTo(x - torsoW * 0.4, baseY - figH * 0.62);
    g.lineTo(x - torsoW * 1.2, baseY - figH * (i % 2 === 0 ? 1.08 : 0.92));
    g.moveTo(x + torsoW * 0.4, baseY - figH * 0.62);
    g.lineTo(x + torsoW * 1.2, baseY - figH * (i % 2 === 1 ? 1.1 : 0.88));
    g.stroke();
  });

  // Glowing sparklers & camera flash bursts
  for (const [sx, sy] of [
    [0.21, 0.45],
    [0.44, 0.42],
    [0.67, 0.46],
    [0.84, 0.48],
  ]) {
    const r = Math.max(2.5, w * 0.016);
    const fl = g.createRadialGradient(sx * w, sy * h, 0, sx * w, sy * h, r * 3.4);
    fl.addColorStop(0, 'rgba(255,255,255,0.98)');
    fl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fl;
    g.beginPath();
    g.arc(sx * w, sy * h, r * 3.4, 0, Math.PI * 2);
    g.fill();
  }
}

function drawPressCameraScene(g: CanvasRenderingContext2D, w: number, h: number): void {
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#222222');
  bg.addColorStop(0.58, '#6e6e6e');
  bg.addColorStop(1, '#1e1e1e');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  // Camera flash burst upper right
  const flash = g.createRadialGradient(w * 0.72, h * 0.28, 0, w * 0.72, h * 0.28, w * 0.44);
  flash.addColorStop(0, 'rgba(255,255,255,1)');
  flash.addColorStop(0.38, 'rgba(242,242,242,0.58)');
  flash.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = flash;
  g.fillRect(0, 0, w, h);

  // Press conference table & handwritten decree memo
  g.fillStyle = '#303030';
  g.fillRect(0, h * 0.67, w, h * 0.33);
  g.fillStyle = '#efefef';
  g.beginPath();
  g.moveTo(w * 0.24, h * 0.75);
  g.lineTo(w * 0.56, h * 0.71);
  g.lineTo(w * 0.62, h * 0.88);
  g.lineTo(w * 0.28, h * 0.92);
  g.closePath();
  g.fill();

  // Broadcast microphones on desk
  g.strokeStyle = '#0c0c0c';
  g.fillStyle = '#0c0c0c';
  for (const [mx, angle] of [
    [0.34, -0.35],
    [0.44, -0.1],
    [0.54, 0.18],
    [0.64, 0.36],
  ]) {
    const bx = mx * w;
    const by = h * 0.84;
    const tx = bx + Math.sin(angle) * h * 0.29;
    const ty = by - Math.cos(angle) * h * 0.29;
    g.lineWidth = Math.max(1.6, w * 0.013);
    g.beginPath();
    g.moveTo(bx, by);
    g.lineTo(tx, ty);
    g.stroke();
    g.beginPath();
    g.ellipse(tx, ty, w * 0.024, h * 0.048, angle, 0, Math.PI * 2);
    g.fill();
  }

  // Vintage SLR press camera silhouette on left
  g.fillStyle = '#111111';
  g.fillRect(w * 0.08, h * 0.34, w * 0.26, h * 0.24);
  g.fillRect(w * 0.15, h * 0.28, w * 0.11, h * 0.07);
  g.fillStyle = '#9c9c9c';
  g.beginPath();
  g.arc(w * 0.21, h * 0.46, h * 0.095, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#121212';
  g.beginPath();
  g.arc(w * 0.21, h * 0.46, h * 0.06, 0, Math.PI * 2);
  g.fill();
}

function drawCrowdCelebrationScene(g: CanvasRenderingContext2D, w: number, h: number): void {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#121212');
  sky.addColorStop(0.55, '#5a5a5a');
  sky.addColorStop(1, '#1a1a1a');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  for (const [sx, tx] of [
    [0.12, 0.32],
    [0.5, 0.48],
    [0.88, 0.66],
  ]) {
    const grad = g.createLinearGradient(sx * w, h, tx * w, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0.72)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(sx * w - w * 0.03, h);
    g.lineTo(tx * w - w * 0.15, 0);
    g.lineTo(tx * w + w * 0.15, 0);
    g.lineTo(sx * w + w * 0.03, h);
    g.closePath();
    g.fill();
  }

  g.fillStyle = '#323232';
  g.fillRect(0, h * 0.64, w, h * 0.36);
  g.fillStyle = '#828282';
  g.fillRect(0, h * 0.62, w, h * 0.042);

  g.fillStyle = '#090909';
  const count = 18;
  for (let i = 0; i < count; i++) {
    const fx = (0.04 + (i / (count - 1)) * 0.92) * w;
    const fh = h * (0.2 + ((i * 7) % 4) * 0.025);
    const fw = w * 0.028;
    const baseY = h * 0.63;
    g.fillRect(fx - fw * 0.5, baseY - fh * 0.72, fw, fh * 0.75);
    g.beginPath();
    g.arc(fx, baseY - fh * 0.84, fw * 0.47, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#090909';
    g.lineWidth = Math.max(1.3, fw * 0.33);
    g.beginPath();
    g.moveTo(fx, baseY - fh * 0.58);
    g.lineTo(fx + (i % 2 === 0 ? -fw : fw), baseY - fh * 1.13);
    g.stroke();
  }

  for (const [lx, ly, lr] of [
    [0.18, 0.82, 0.09],
    [0.25, 0.82, 0.08],
    [0.76, 0.83, 0.09],
    [0.34, 0.35, 0.065],
    [0.62, 0.32, 0.075],
  ]) {
    const rad = lr * w;
    const gl = g.createRadialGradient(lx * w, ly * h, 0, lx * w, ly * h, rad);
    gl.addColorStop(0, 'rgba(255,255,255,0.96)');
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl;
    g.beginPath();
    g.arc(lx * w, ly * h, rad, 0, Math.PI * 2);
    g.fill();
  }
}

function drawTimelineStripPlate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  renderHalftonePlate(
    ctx,
    x,
    y,
    w,
    h,
    5,
    (g, gw, gh) => {
      const bg = g.createLinearGradient(0, 0, gw, 0);
      bg.addColorStop(0, '#d2d2d2');
      bg.addColorStop(0.5, '#f2f2f2');
      bg.addColorStop(1, '#cecece');
      g.fillStyle = bg;
      g.fillRect(0, 0, gw, gh);
      g.fillStyle = '#a8a8a8';
      g.fillRect(0, 0, gw, gh * 0.13);
      g.fillRect(0, gh * 0.87, gw, gh * 0.13);
    },
    (o, ox, oy, ow, oh) => {
      const lineY = oy + oh * 0.5;
      o.strokeStyle = INK_DARK;
      o.lineWidth = 4;
      o.beginPath();
      o.moveTo(ox + ow * 0.05, lineY);
      o.lineTo(ox + ow * 0.95, lineY);
      o.stroke();

      const milestones = [
        { t: 0.09, year: 'AUG 1961', label: 'WALL ERECTED' },
        { t: 0.3, year: 'JUN 1963', label: 'BERLIN SPEECH' },
        { t: 0.51, year: 'MAY 1989', label: 'HUNGARY WIRE CUT' },
        { t: 0.72, year: 'OCT 1989', label: 'LEIPZIG VIGILS' },
        { t: 0.91, year: 'NOV 9, 1989', label: 'GATES OPEN' },
      ];

      const fontScale = Math.max(0.85, ow / 1380);
      milestones.forEach((m, idx) => {
        const mx = ox + ow * m.t;
        const r = Math.max(8, 12.5 * fontScale);
        o.fillStyle = PAPER_WHITE;
        o.strokeStyle = INK_DARK;
        o.lineWidth = 3.5;
        o.beginPath();
        o.arc(mx, lineY, r, 0, Math.PI * 2);
        o.fill();
        o.stroke();

        o.fillStyle = INK_DARK;
        o.beginPath();
        o.arc(mx, lineY, idx === milestones.length - 1 ? r * 0.68 : r * 0.45, 0, Math.PI * 2);
        o.fill();

        o.fillStyle = INK_DARK;
        o.font = `700 ${Math.round(25 * fontScale)}px ${FONT_CONDENSED}`;
        o.textAlign = 'center';
        o.textBaseline = 'bottom';
        o.fillText(m.year, mx, lineY - r - 9);

        o.font = `600 ${Math.round(18 * fontScale)}px ${FONT_MONO}`;
        o.textBaseline = 'top';
        o.fillText(m.label, mx, lineY + r + 9);
      });
    },
    4,
    7,
  );
}

function drawEuropeMapPlate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  renderHalftonePlate(
    ctx,
    x,
    y,
    w,
    h,
    5,
    (g, gw, gh) => {
      g.fillStyle = '#909090';
      g.fillRect(0, 0, gw, gh);
      g.fillStyle = '#ededed';
      g.beginPath();
      g.moveTo(gw * 0.04, gh * 0.28);
      g.lineTo(gw * 0.24, gh * 0.22);
      g.lineTo(gw * 0.34, gh * 0.14);
      g.lineTo(gw * 0.58, gh * 0.18);
      g.lineTo(gw * 0.86, gh * 0.08);
      g.lineTo(gw * 0.98, gh * 0.15);
      g.lineTo(gw * 0.98, gh * 0.92);
      g.lineTo(gw * 0.66, gh * 0.94);
      g.lineTo(gw * 0.44, gh * 0.82);
      g.lineTo(gw * 0.32, gh * 0.92);
      g.lineTo(gw * 0.12, gh * 0.84);
      g.lineTo(gw * 0.04, gh * 0.62);
      g.closePath();
      g.fill();

      g.fillStyle = '#cccccc';
      g.beginPath();
      g.moveTo(gw * 0.46, gh * 0.16);
      g.lineTo(gw * 0.98, gh * 0.14);
      g.lineTo(gw * 0.98, gh * 0.92);
      g.lineTo(gw * 0.56, gh * 0.92);
      g.lineTo(gw * 0.5, gh * 0.62);
      g.lineTo(gw * 0.42, gh * 0.42);
      g.closePath();
      g.fill();
    },
    (o, ox, oy, ow, oh) => {
      const sc = Math.max(0.72, ow / 740);

      o.strokeStyle = 'rgba(17, 17, 16, 0.22)';
      o.lineWidth = 1;
      for (let i = 1; i <= 4; i++) {
        o.beginPath();
        o.moveTo(ox + (ow * i) / 5, oy);
        o.lineTo(ox + (ow * i) / 5, oy + oh);
        o.stroke();
      }
      for (let j = 1; j <= 3; j++) {
        o.beginPath();
        o.moveTo(ox, oy + (oh * j) / 4);
        o.lineTo(ox + ow, oy + (oh * j) / 4);
        o.stroke();
      }

      // Dashed Iron Curtain line
      o.save();
      o.strokeStyle = INK_DARK;
      o.lineWidth = Math.max(3, 4.5 * sc);
      o.setLineDash([12 * sc, 8 * sc]);
      o.beginPath();
      o.moveTo(ox + ow * 0.44, oy + oh * 0.18);
      o.bezierCurveTo(
        ox + ow * 0.41,
        oy + oh * 0.42,
        ox + ow * 0.52,
        oy + oh * 0.62,
        ox + ow * 0.48,
        oy + oh * 0.86,
      );
      o.stroke();
      o.restore();

      const cities = [
        { name: 'BERLIN', cx: 0.46, cy: 0.34, primary: true },
        { name: 'WARSAW', cx: 0.72, cy: 0.36, primary: false },
        { name: 'PRAGUE', cx: 0.53, cy: 0.54, primary: false },
        { name: 'VIENNA', cx: 0.58, cy: 0.68, primary: false },
        { name: 'BUDAPEST', cx: 0.72, cy: 0.74, primary: false },
        { name: 'BONN', cx: 0.24, cy: 0.44, primary: false },
      ];

      cities.forEach((c) => {
        const px = ox + ow * c.cx;
        const py = oy + oh * c.cy;
        o.fillStyle = INK_DARK;
        o.beginPath();
        o.arc(px, py, (c.primary ? 7 : 4.6) * sc, 0, Math.PI * 2);
        o.fill();
        if (c.primary) {
          o.strokeStyle = INK_DARK;
          o.lineWidth = 2.4;
          o.beginPath();
          o.arc(px, py, 12 * sc, 0, Math.PI * 2);
          o.stroke();
        }
        o.font = `${c.primary ? 700 : 600} ${Math.round((c.primary ? 22 : 17) * sc)}px ${FONT_CONDENSED}`;
        o.textAlign = 'left';
        o.textBaseline = 'middle';
        o.fillText(c.name, px + 11 * sc, py);
      });

      o.font = `italic 600 ${Math.round(15 * sc)}px ${FONT_BODY}`;
      o.fillStyle = INK_MUTED;
      o.fillText('BALTIC SEA', ox + ow * 0.52, oy + oh * 0.11);
      o.fillText('ADRIATIC', ox + ow * 0.33, oy + oh * 0.9);

      // Crisp archival white legend box
      const lx = ox + 12;
      const ly = oy + oh - Math.round(46 * sc);
      const lw = Math.round(204 * sc);
      const lh = Math.round(34 * sc);
      o.fillStyle = 'rgba(247, 246, 241, 0.94)';
      o.fillRect(lx, ly, lw, lh);
      o.strokeStyle = INK_DARK;
      o.lineWidth = 1.8;
      o.strokeRect(lx, ly, lw, lh);
      o.fillStyle = INK_DARK;
      o.font = `600 ${Math.round(13.5 * sc)}px ${FONT_MONO}`;
      o.textAlign = 'left';
      o.textBaseline = 'middle';
      o.fillText('--- IRON CURTAIN', lx + 9 * sc, ly + lh * 0.5);
    },
    4,
    7,
  );
}

function drawCheckpointMapPlate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  renderHalftonePlate(
    ctx,
    x,
    y,
    w,
    h,
    5,
    (g, gw, gh) => {
      g.fillStyle = '#ededed';
      g.fillRect(0, 0, gw, gh);
      g.fillStyle = '#c8c8c8';
      g.beginPath();
      g.moveTo(gw * 0.54, 0);
      g.lineTo(gw, 0);
      g.lineTo(gw, gh);
      g.lineTo(gw * 0.48, gh);
      g.bezierCurveTo(gw * 0.42, gh * 0.65, gw * 0.62, gh * 0.4, gw * 0.54, 0);
      g.closePath();
      g.fill();
    },
    (o, ox, oy, ow, oh) => {
      const sc = Math.max(0.72, ow / 740);

      // River Spree
      o.strokeStyle = 'rgba(26, 25, 23, 0.32)';
      o.lineWidth = Math.max(4, 9 * sc);
      o.beginPath();
      o.moveTo(ox, oy + oh * 0.58);
      o.bezierCurveTo(
        ox + ow * 0.28,
        oy + oh * 0.46,
        ox + ow * 0.62,
        oy + oh * 0.64,
        ox + ow,
        oy + oh * 0.5,
      );
      o.stroke();

      // Berlin Wall boundary line
      o.strokeStyle = INK_DARK;
      o.lineWidth = Math.max(3.5, 5.5 * sc);
      o.beginPath();
      o.moveTo(ox + ow * 0.54, oy);
      o.bezierCurveTo(
        ox + ow * 0.62,
        oy + oh * 0.38,
        ox + ow * 0.42,
        oy + oh * 0.66,
        ox + ow * 0.48,
        oy + oh,
      );
      o.stroke();

      // Sector headers
      o.fillStyle = 'rgba(17, 17, 16, 0.62)';
      o.font = `700 ${Math.round(20 * sc)}px ${FONT_CONDENSED}`;
      o.textAlign = 'center';
      o.textBaseline = 'middle';
      o.fillText('WEST BERLIN', ox + ow * 0.21, oy + oh * 0.18);
      o.fillText('EAST BERLIN', ox + ow * 0.79, oy + oh * 0.18);

      const crossings = [
        { name: 'BORNHOLMER STR.', cx: 0.56, cy: 0.18, align: 'right' as const },
        { name: 'INVALIDENSTR.', cx: 0.55, cy: 0.4, align: 'left' as const },
        { name: 'BRANDENBURG GATE', cx: 0.51, cy: 0.56, align: 'right' as const },
        { name: 'CHECKPOINT CHARLIE', cx: 0.48, cy: 0.79, align: 'left' as const },
      ];

      crossings.forEach((pt) => {
        const px = ox + ow * pt.cx;
        const py = oy + oh * pt.cy;
        o.fillStyle = PAPER_WHITE;
        o.strokeStyle = INK_DARK;
        o.lineWidth = 2.6;
        o.fillRect(px - 6.5 * sc, py - 6.5 * sc, 13 * sc, 13 * sc);
        o.strokeRect(px - 6.5 * sc, py - 6.5 * sc, 13 * sc, 13 * sc);

        o.fillStyle = INK_DARK;
        o.font = `600 ${Math.round(15 * sc)}px ${FONT_MONO}`;
        o.textAlign = pt.align;
        o.textBaseline = 'middle';
        const dx = pt.align === 'left' ? 12 * sc : -12 * sc;
        o.fillText(pt.name, px + dx, py);
      });
    },
    4,
    7,
  );
}

function drawIllustration(
  ctx: CanvasRenderingContext2D,
  type: IllustrationType,
  x: number,
  y: number,
  w: number,
  h: number,
  dotPitch = 6,
  outerRuleWidth = 4,
  matInset = 7,
): void {
  switch (type) {
    case 'wall-silhouettes':
      renderHalftonePlate(
        ctx,
        x,
        y,
        w,
        h,
        dotPitch,
        drawWallSilhouettesScene,
        undefined,
        outerRuleWidth,
        matInset,
      );
      break;
    case 'press-camera':
      renderHalftonePlate(
        ctx,
        x,
        y,
        w,
        h,
        dotPitch,
        drawPressCameraScene,
        (o, ox, oy, ow, oh) => {
          const sc = Math.max(0.7, ow / 540);
          o.fillStyle = 'rgba(247, 246, 241, 0.95)';
          o.fillRect(ox + ow * 0.51, oy + oh * 0.77, ow * 0.44, oh * 0.17);
          o.strokeStyle = INK_DARK;
          o.lineWidth = 1.8;
          o.strokeRect(ox + ow * 0.51, oy + oh * 0.77, ow * 0.44, oh * 0.17);
          o.fillStyle = INK_DARK;
          o.font = `600 ${Math.round(15 * sc)}px ${FONT_MONO}`;
          o.textAlign = 'center';
          o.textBaseline = 'middle';
          o.fillText('LIVE · MOHRENSTR.', ox + ow * 0.73, oy + oh * 0.855);
        },
        outerRuleWidth,
        matInset,
      );
      break;
    case 'timeline-strip':
      drawTimelineStripPlate(ctx, x, y, w, h);
      break;
    case 'crowd-celebration':
      renderHalftonePlate(
        ctx,
        x,
        y,
        w,
        h,
        dotPitch,
        drawCrowdCelebrationScene,
        undefined,
        outerRuleWidth,
        matInset,
      );
      break;
    case 'europe-map':
      drawEuropeMapPlate(ctx, x, y, w, h);
      break;
    case 'checkpoint-map':
      drawCheckpointMapPlate(ctx, x, y, w, h);
      break;
  }
}

// ============================================================================
// AUTO-FIT MULTI-COLUMN NEWSPAPER COPY ENGINE (3-LINE DROP CAP + BODY MASK)
// ============================================================================

interface FlowLine {
  text: string;
  font: string;
  indent: number;
  gapAfter: number;
}

interface BodyColumnsOptions {
  minFontSize?: number;
  pullQuote?: string;
  bottomRightClear?: number;
  dropCapLines?: number;
  colGap?: number;
  allowOverflow?: boolean;
}

interface ColumnLayoutAttempt {
  fontSize: number;
  lineH: number;
  colW: number;
  colGap: number;
  dropCapChar: string | null;
  dropCapSize: number;
  dropCapW: number;
  dropCapLines: number;
  quoteLines: string[];
  quoteFontSize: number;
  quoteLineH: number;
  quoteBoxH: number;
  columns: FlowLine[][];
  fitsAll: boolean;
}

function layoutBodyColumns(
  ctx: CanvasRenderingContext2D,
  allParas: string[],
  w: number,
  h: number,
  colCount: number,
  fontSize: number,
  colGap: number,
  pullQuote: string | undefined,
  bottomRightClear: number,
  requestedDropCapLines: number,
): ColumnLayoutAttempt {
  const colW = (w - colGap * (colCount - 1)) / colCount;
  const lineH = Math.round(fontSize * 1.34);
  const paraGap = Math.round(lineH * 0.38);

  // Pull-quote box sizing (sits at bottom of rightmost column ABOVE bottomRightClear)
  let quoteBoxH = 0;
  let quoteLines: string[] = [];
  const quoteFontSize = Math.min(36, Math.max(24, Math.round(fontSize * 0.96)));
  const quoteLineH = Math.round(quoteFontSize * 1.28);

  if (pullQuote && h - bottomRightClear > 190) {
    ctx.font = `italic 700 ${quoteFontSize}px ${FONT_HEADLINE}`;
    quoteLines = wrapText(ctx, pullQuote, colW - 28);
    const naturalQuoteH = quoteLines.length * quoteLineH + 30;
    const maxQuoteH = Math.max(0, (h - bottomRightClear) * 0.42);
    if (naturalQuoteH <= maxQuoteH) {
      quoteBoxH = naturalQuoteH;
    } else if (maxQuoteH > quoteLineH * 2 + 24) {
      const allowedLines = Math.max(2, Math.floor((maxQuoteH - 28) / quoteLineH));
      quoteLines = quoteLines.slice(0, allowedLines);
      quoteBoxH = quoteLines.length * quoteLineH + 28;
    }
  }

  // Available height per column
  const colAvailH: number[] = [];
  let totalAvailH = 0;
  for (let c = 0; c < colCount; c++) {
    let avail = h;
    if (c === colCount - 1) {
      avail = Math.max(0, h - bottomRightClear - (quoteBoxH > 0 ? quoteBoxH + 14 : 0));
    }
    colAvailH.push(avail);
    totalAvailH += avail;
  }

  // Drop cap (3-line Playfair Display 900 when column height allows, fallback to 2-line)
  let dropCapChar: string | null = null;
  let dropCapSize = 0;
  let dropCapW = 0;
  let dropCapIndent = 0;
  let dropCapLines = 0;

  if (allParas.length > 0 && colAvailH[0] >= lineH * 2.8) {
    dropCapLines = colAvailH[0] >= lineH * 4.5 ? requestedDropCapLines : 2;
    dropCapChar = allParas[0].charAt(0);
    dropCapSize = Math.round(lineH * (dropCapLines === 3 ? 3.15 : 2.18));
    ctx.save();
    ctx.font = `900 ${dropCapSize}px ${FONT_HEADLINE}`;
    dropCapW = ctx.measureText(dropCapChar).width;
    ctx.restore();
    dropCapIndent = dropCapW + 13;
  }

  // Wrap all paragraphs into FlowLines
  const flowLines: FlowLine[] = [];
  for (let pIdx = 0; pIdx < allParas.length; pIdx++) {
    const isLead = pIdx === 0;
    const paraFont = isLead
      ? `600 ${fontSize}px ${FONT_BODY}`
      : `400 ${fontSize}px ${FONT_BODY}`;
    ctx.font = paraFont;

    const textToFlow = isLead && dropCapChar ? allParas[pIdx].slice(1) : allParas[pIdx];
    const words = textToFlow.split(/\s+/);
    let lineText = '';
    let paraLineIdx = 0;
    const paraStartIdx = flowLines.length;

    for (const word of words) {
      const indent = isLead && paraLineIdx < dropCapLines ? dropCapIndent : 0;
      const limit = Math.max(40, colW - indent);
      const candidate = lineText ? `${lineText} ${word}` : word;
      if (ctx.measureText(candidate).width <= limit || !lineText) {
        lineText = candidate;
      } else {
        flowLines.push({ text: lineText, font: paraFont, indent, gapAfter: 0 });
        paraLineIdx++;
        lineText = word;
      }
    }
    if (lineText) {
      const indent = isLead && paraLineIdx < dropCapLines ? dropCapIndent : 0;
      flowLines.push({ text: lineText, font: paraFont, indent, gapAfter: 0 });
    }
    if (flowLines.length > paraStartIdx && pIdx < allParas.length - 1) {
      flowLines[flowLines.length - 1].gapAfter = paraGap;
    }
  }

  // Compute total height of all wrapped lines
  const totalTextH = flowLines.reduce((acc, ln) => acc + lineH + ln.gapAfter, 0);

  // Distribute FlowLines proportionally across columns with strict hard height cap
  const columns: FlowLine[][] = Array.from({ length: colCount }, () => []);
  let lineCursor = 0;
  let remainingTextH = totalTextH;
  let remainingAvailH = totalAvailH;

  for (let c = 0; c < colCount; c++) {
    const avail = colAvailH[c];
    if (avail < lineH || lineCursor >= flowLines.length) {
      remainingAvailH -= avail;
      continue;
    }

    const isLastCol = c === colCount - 1;
    const proportionalH =
      remainingAvailH > 0 ? (remainingTextH * avail) / remainingAvailH : avail;
    // Allow generous fill in earlier columns when text is close to capacity so everything fits
    const tightRatio = totalAvailH > 0 ? totalTextH / totalAvailH : 0;
    const targetH =
      isLastCol || tightRatio > 0.82
        ? avail
        : Math.min(avail, proportionalH + lineH * 0.65);

    let usedH = 0;
    while (lineCursor < flowLines.length) {
      const ln = flowLines[lineCursor];
      if (usedH + lineH > avail) break;

      const keepDropCapTogether =
        c === 0 && dropCapChar !== null && columns[0].length < dropCapLines;
      if (
        !isLastCol &&
        !keepDropCapTogether &&
        columns[c].length > 0 &&
        usedH + lineH > targetH
      ) {
        break;
      }
      columns[c].push(ln);
      const stepH = lineH + ln.gapAfter;
      usedH += stepH;
      remainingTextH -= stepH;
      lineCursor++;
    }
    remainingAvailH -= avail;
  }

  return {
    fontSize,
    lineH,
    colW,
    colGap,
    dropCapChar,
    dropCapSize,
    dropCapW,
    dropCapLines,
    quoteLines,
    quoteFontSize,
    quoteLineH,
    quoteBoxH,
    columns,
    fitsAll: lineCursor >= flowLines.length,
  };
}

function drawBodyColumns(
  ctx: CanvasRenderingContext2D,
  mask: MaskRecorder | null,
  lead: string,
  paragraphs: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  colCount: number,
  targetFontSize: number,
  options: BodyColumnsOptions = {},
): number {
  if (h < 32 || w < 48) return targetFontSize;

  const {
    minFontSize = 24,
    pullQuote,
    bottomRightClear = 0,
    dropCapLines = 3,
    colGap = 32,
    allowOverflow = false,
  } = options;

  const allParas = [lead, ...paragraphs].map((p) => p.trim()).filter(Boolean);
  if (allParas.length === 0) return targetFontSize;

  // Auto-fit solver: pick the largest crisp font <= targetFontSize where 100% of copy fits!
  let chosen = layoutBodyColumns(
    ctx,
    allParas,
    w,
    h,
    colCount,
    targetFontSize,
    colGap,
    pullQuote,
    bottomRightClear,
    dropCapLines,
  );

  if (!allowOverflow && !chosen.fitsAll) {
    for (let sz = targetFontSize - 1; sz >= minFontSize; sz--) {
      const attempt = layoutBodyColumns(
        ctx,
        allParas,
        w,
        h,
        colCount,
        sz,
        colGap,
        pullQuote,
        bottomRightClear,
        dropCapLines,
      );
      chosen = attempt;
      if (attempt.fitsAll) break;
    }
  }

  // Draw crisp vertical hairline column dividers
  for (let c = 1; c < colCount; c++) {
    const divX = x + c * chosen.colW + (c - 0.5) * chosen.colGap;
    drawHairline(ctx, divX, y + 4, divX, y + h - 8, 1.4, 'rgba(26, 25, 23, 0.34)');
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Draw monumental Playfair Display 900 drop cap (MASKED)
  if (chosen.dropCapChar && chosen.columns[0].length > 0) {
    ctx.save();
    ctx.font = `900 ${chosen.dropCapSize}px ${FONT_HEADLINE}`;
    ctx.fillStyle = INK_DARK;
    const dropOffsetY =
      chosen.dropCapLines === 3
        ? -Math.round(chosen.lineH * 0.24)
        : -Math.round(chosen.lineH * 0.16);
    ctx.fillText(chosen.dropCapChar, x, y + dropOffsetY);
    mask?.mark(
      x,
      y + dropOffsetY,
      chosen.dropCapW + 8,
      chosen.lineH * chosen.dropCapLines + Math.abs(dropOffsetY),
    );
    ctx.restore();
  }

  // Render balanced body copy + exact body mask rectangles
  for (let c = 0; c < colCount; c++) {
    const colLines = chosen.columns[c];
    const colBaseX = x + c * (chosen.colW + chosen.colGap);
    let curY = y;

    for (let i = 0; i < colLines.length; i++) {
      const ln = colLines[i];
      const drawX = colBaseX + ln.indent;
      ctx.fillStyle = INK_BODY;
      ctx.font = ln.font;
      ctx.fillText(ln.text, drawX, curY);
      mask?.mark(drawX, curY, chosen.colW - ln.indent, chosen.lineH);
      curY += chosen.lineH + (i < colLines.length - 1 ? ln.gapAfter : 0);
    }
  }

  // Draw heavy top/bottom ruled pull-quote box at bottom of final column (above bottomRightClear)
  if (pullQuote && chosen.quoteBoxH > 0) {
    const qx = x + (colCount - 1) * (chosen.colW + chosen.colGap);
    const qy = y + h - bottomRightClear - chosen.quoteBoxH;

    // Subtle archival tint + heavy editorial top & bottom rules
    ctx.fillStyle = 'rgba(17, 17, 16, 0.045)';
    ctx.fillRect(qx, qy, chosen.colW, chosen.quoteBoxH);
    ctx.fillStyle = INK_DARK;
    ctx.fillRect(qx, qy, chosen.colW, 4);
    ctx.fillRect(qx, qy + chosen.quoteBoxH - 3, chosen.colW, 3);

    ctx.fillStyle = INK_DARK;
    ctx.font = `italic 700 ${chosen.quoteFontSize}px ${FONT_HEADLINE}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    let qCurY = qy + 15;
    for (const qLine of chosen.quoteLines) {
      if (qCurY + chosen.quoteLineH > qy + chosen.quoteBoxH - 4) break;
      ctx.fillText(qLine, qx + 14, qCurY);
      mask?.mark(qx + 14, qCurY, chosen.colW - 28, chosen.quoteLineH);
      qCurY += chosen.quoteLineH;
    }
  }

  return chosen.fontSize;
}

// ============================================================================
// SECTION BLOCK RENDERER (STRICTLY INSIDE section.rect, CLASSROOM-READABLE)
// ============================================================================

function drawNewspaperSection(
  ctx: CanvasRenderingContext2D,
  mask: MaskRecorder,
  section: NewspaperSection,
  pageW: number,
  pageH: number,
): void {
  const rx = Math.round(section.rect.u * pageW);
  const ry = Math.round(section.rect.v * pageH);
  const rw = Math.round(section.rect.w * pageW);
  const rh = Math.round(section.rect.h * pageH);

  ctx.save();
  // Strict clipping inside section.rect so nothing ever overflows
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();

  // Crisp classic broadsheet block border frame + heavy top accent rule
  ctx.strokeStyle = 'rgba(26, 25, 23, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(rx + 1, ry + 1, rw - 2, rh - 2);
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(rx, ry, rw, 6);

  const isWide = rw > 1300;
  const isNarrow = rw < 780;
  const pad = isNarrow ? 24 : 28;
  const innerX = rx + pad;
  const innerY = ry + pad + 6;
  const innerW = rw - pad * 2;
  const innerH = rh - pad * 2 - 6;

  // Reserve ~118px top-right corner clearance around section.dotAnchor so red dot never overlaps headlines
  const dotX = section.dotAnchor.u * pageW;
  const dotY = section.dotAnchor.v * pageH;
  const dotClearRight = dotX > rx + rw * 0.6 && dotY < ry + 200 ? 120 : 0;
  const headerMaxW = innerW - dotClearRight;

  // Reserve ~92px bottom-right clearance so the floating "Next · 0X →" / "Overview ↺" button never overlaps copy
  const bottomRightClear = 92;

  // 1. Bold inverted black kicker badge (UNMASKED)
  const kickerFontSize = isWide ? 29 : isNarrow ? 26 : 27;
  const kickerBarH = kickerFontSize + 15;
  ctx.font = `700 ${kickerFontSize}px ${FONT_CONDENSED}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const kickerText = section.kicker.toUpperCase();
  const kickerW = Math.min(headerMaxW, ctx.measureText(kickerText).width + 26);
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(innerX, innerY, kickerW, kickerBarH);
  ctx.fillStyle = PAPER_WHITE;
  ctx.fillText(kickerText, innerX + 13, innerY + kickerBarH * 0.5 + 1);

  let curY = innerY + kickerBarH + 12;

  // 2. Massive bold Playfair Display 900 headline (62–78px depending on block width, UNMASKED)
  let headSize = isWide ? 76 : isNarrow ? 62 : rw > 1050 ? 68 : 64;
  const maxHeadLines = isWide ? 2 : 3;
  ctx.font = `900 ${headSize}px ${FONT_HEADLINE}`;
  let headLines = wrapText(ctx, section.headline, headerMaxW);
  while (headLines.length > maxHeadLines && headSize > 48) {
    headSize -= 2;
    ctx.font = `900 ${headSize}px ${FONT_HEADLINE}`;
    headLines = wrapText(ctx, section.headline, headerMaxW);
  }
  const headLineH = Math.round(headSize * 1.05);
  ctx.fillStyle = INK_DARK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (const line of headLines) {
    ctx.fillText(line, innerX, curY);
    curY += headLineH;
  }

  curY += 10;
  drawHairline(ctx, innerX, curY, innerX + innerW, curY, 1.8, 'rgba(17, 17, 16, 0.65)');
  curY += 10;

  // 3. Crisp italic Byline with thin hairline underline (MASKED)
  const bylineSize = isNarrow ? 26 : 27;
  ctx.font = `italic 400 ${bylineSize}px ${FONT_BODY}`;
  ctx.fillStyle = INK_MUTED;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(section.byline, innerX, curY);
  const bylineW = Math.min(innerW, ctx.measureText(section.byline).width + 10);
  mask.mark(innerX, curY, bylineW, bylineSize + 8);
  curY += bylineSize + 9;
  drawHairline(ctx, innerX, curY, innerX + Math.min(innerW * 0.5, bylineW + 24), curY, 1.1, 'rgba(17, 17, 16, 0.35)');
  curY += 12;

  const remainingH = innerY + innerH - curY;

  // 4. Tailored broadsheet layout per section aspect ratio
  if (section.illustrationType === 'timeline-strip') {
    // Section 3 (wide chronology strip): crisp timeline plate + 2 generous classroom-readable columns
    const plateH = Math.round(Math.min(224, remainingH * 0.39));
    drawIllustration(ctx, 'timeline-strip', innerX, curY, innerW, plateH, 5, 4, 7);
    curY += plateH + 10;

    if (section.caption) {
      ctx.font = `italic 400 24px ${FONT_BODY}`;
      ctx.fillStyle = INK_MUTED;
      ctx.fillText(section.caption, innerX, curY);
      mask.mark(innerX, curY, innerW, 29);
      curY += 34;
    }

    const bodyH = innerY + innerH - curY;
    drawBodyColumns(
      ctx,
      mask,
      section.lead,
      section.paragraphs,
      innerX,
      curY,
      innerW,
      bodyH,
      2,
      38,
      {
        minFontSize: 30,
        pullQuote: section.pullQuote,
        bottomRightClear,
        dropCapLines: 3,
        colGap: 36,
      },
    );
  } else if (isWide) {
    // Section 4 (wide hero feature): Left 45% illustration + caption + pull-quote box; Right 55% 2 balanced columns
    const splitGap = 34;
    const leftW = Math.round(innerW * 0.45);
    const rightX = innerX + leftW + splitGap;
    const rightW = innerW - leftW - splitGap;

    const plateH = Math.round(remainingH * 0.61);
    if (section.illustrationType) {
      drawIllustration(ctx, section.illustrationType, innerX, curY, leftW, plateH, 6, 4.5, 8);
    }

    let leftY = curY + plateH + 10;
    if (section.caption) {
      ctx.font = `italic 400 24px ${FONT_BODY}`;
      ctx.fillStyle = INK_MUTED;
      const cap = drawWrappedText(ctx, section.caption, innerX, leftY, leftW, 29, 2);
      mask.mark(innerX, leftY, leftW, cap.endY - leftY);
      leftY = cap.endY + 12;
    }

    // Framed editorial pull-quote box under photo on left side
    if (section.pullQuote && innerY + innerH - leftY > 72) {
      const qh = innerY + innerH - leftY;
      ctx.fillStyle = 'rgba(17, 17, 16, 0.045)';
      ctx.fillRect(innerX, leftY, leftW, qh);
      ctx.fillStyle = INK_DARK;
      ctx.fillRect(innerX, leftY, leftW, 4);
      ctx.fillRect(innerX, leftY + qh - 3, leftW, 3);
      ctx.fillRect(innerX, leftY, 5, qh);

      let qSize = 35;
      ctx.font = `italic 700 ${qSize}px ${FONT_HEADLINE}`;
      while (qSize > 26 && wrapText(ctx, section.pullQuote, leftW - 36).length * Math.round(qSize * 1.26) > qh - 28) {
        qSize -= 2;
        ctx.font = `italic 700 ${qSize}px ${FONT_HEADLINE}`;
      }
      const qLineH = Math.round(qSize * 1.26);
      const qRes = drawWrappedText(
        ctx,
        section.pullQuote,
        innerX + 20,
        leftY + 15,
        leftW - 36,
        qLineH,
        4,
      );
      mask.mark(innerX + 20, leftY + 15, leftW - 36, qRes.endY - (leftY + 15));
    }

    drawHairline(ctx, rightX - splitGap * 0.5, curY, rightX - splitGap * 0.5, innerY + innerH, 1.6);

    drawBodyColumns(
      ctx,
      mask,
      section.lead,
      section.paragraphs,
      rightX,
      curY,
      rightW,
      remainingH,
      2,
      39,
      {
        minFontSize: 32,
        bottomRightClear,
        dropCapLines: 3,
        colGap: 30,
      },
    );
  } else {
    // Tall / medium-square blocks (Sections 1, 2, 5, 6): double-framed halftone plate + 1 or 2 super-readable columns
    const plateH = Math.round(remainingH * (isNarrow ? 0.22 : 0.29));
    if (section.illustrationType) {
      drawIllustration(ctx, section.illustrationType, innerX, curY, innerW, plateH, 6, 4.5, 8);
      curY += plateH + 10;
    }

    if (section.caption) {
      ctx.font = `italic 400 ${isNarrow ? 23 : 24}px ${FONT_BODY}`;
      ctx.fillStyle = INK_MUTED;
      const cap = drawWrappedText(ctx, section.caption, innerX, curY, innerW, isNarrow ? 28 : 29, 2);
      mask.mark(innerX, curY, innerW, cap.endY - curY);
      curY = cap.endY + 14;
    }

    const bodyH = innerY + innerH - curY;
    const cols = isNarrow ? 1 : 2;
    const targetFontSize = isNarrow ? 36 : rw > 1050 ? 36 : 35;

    drawBodyColumns(
      ctx,
      mask,
      section.lead,
      section.paragraphs,
      innerX,
      curY,
      innerW,
      bodyH,
      cols,
      targetFontSize,
      {
        minFontSize: 30,
        pullQuote: section.pullQuote,
        bottomRightClear,
        dropCapLines: 3,
        colGap: 28,
      },
    );
  }

  ctx.restore();
}

// ============================================================================
// ICONIC "THE DAILY NEWS" MASTHEADS & RUNNING HEADERS
// ============================================================================

function drawLeftSpreadMasthead(
  ctx: CanvasRenderingContext2D,
  edition: NewspaperEdition,
): void {
  const mx = Math.round(PRINT_W * 0.04); // 82px
  const mw = Math.round(PRINT_W * 0.92); // 1884px

  // 1. Heraldic top press ornament strip (y = 46..72)
  drawHeraldicCrestBar(
    ctx,
    mx,
    46,
    mw,
    'ESTABLISHED 1919  ·  SPECIAL HISTORICAL EDITION',
    1.02,
  );

  // 2. Grand "The Daily News" nameplate + flanking double-bordered Ear Boxes (y = 84..254)
  const earW = 296;
  const earH = 132;
  const earY = 100;

  drawEarBox(
    ctx,
    mx,
    earY,
    earW,
    earH,
    'FINAL EDITION',
    edition.priceBox,
    'BERLIN · LONDON',
  );
  drawEarBox(
    ctx,
    mx + mw - earW,
    earY,
    earW,
    earH,
    'EST. 1919',
    'VOL. CXIV',
    'NO. 314 · ARCHIVE',
  );

  drawEngravedMasthead(
    ctx,
    edition.masthead,
    mx + earW + 18,
    80,
    mw - (earW + 18) * 2,
    166,
    92,
    'center',
    true,
  );

  // 3. Heavy thick-thin-thick triple editorial rule (8px + 2px + 3px)
  let y = 262;
  y += drawTripleRule(ctx, mx, y, mw, 8, 2, 3, 4) + 8;

  // 4. Crisp reverse-black dateline ribbon bar (height 52px)
  drawDatelineRibbon(
    ctx,
    mx,
    y,
    mw,
    52,
    'VOL. CXIV · NO. 314',
    `${edition.dateLine}  ·  SPECIAL HISTORICAL BROADSHEET`,
    'PAGE 1 · FINAL',
  );
  y += 52 + 8;

  // Thin-thick editorial rule below dateline ribbon
  y += drawDoubleRule(ctx, mx, y, mw, 2, 4.5, 4) + 24;

  // 5. Commanding spread banner headline + italic deck (cleanly filling down to y = 744 above v = 0.23 -> 769px)
  ctx.fillStyle = INK_DARK;
  const bannerSize = drawFittedSingleLine(
    ctx,
    edition.bannerHeadline,
    mx,
    y,
    mw,
    (sz) => `700 ${sz}px ${FONT_CONDENSED}`,
    112,
    62,
    'center',
    0.008,
  );
  y += bannerSize + 20;

  ctx.font = `italic 700 38px ${FONT_HEADLINE}`;
  ctx.fillStyle = INK_BODY;
  const sub = drawWrappedText(ctx, edition.bannerSubhead, mx + 24, y, mw - 48, 48, 2, 'center');
  y = Math.max(sub.endY + 20, 666);

  // Compact archival edition dispatch guide strip right above bottom triple rule
  drawHairline(ctx, mx, y, mx + mw, y, 1.3, 'rgba(17, 17, 16, 0.45)');
  ctx.fillStyle = INK_MUTED;
  ctx.font = `600 20px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    '01 BORNHOLMER STRASSE  ✦  02 SCHABOWSKI PRESS CENTER  ✦  03 CHRONOLOGY 1961–1989  ✦  CONTINUED ON PAGE 2',
    mx + mw * 0.5,
    (y + 722) * 0.5,
  );

  // Final heavy triple divider rule anchored cleanly above Section 1 & 2 (v = 0.23 -> y = 769)
  drawTripleRule(ctx, mx, 722, mw, 7, 2, 3, 4);
}

function drawRightSpreadFolio(
  ctx: CanvasRenderingContext2D,
  edition: NewspaperEdition,
): void {
  const mx = Math.round(PRINT_W * 0.04); // 82px
  const mw = Math.round(PRINT_W * 0.92); // 1884px
  let y = 52;

  // 1. Bold engraved "The Daily News" mini-masthead + center report title + reverse-black PAGE 2 badge
  drawEngravedMasthead(ctx, edition.masthead, mx, y - 4, 560, 68, 44, 'left', false);

  // Center title flanked by diamonds
  const centerLabel = 'SPECIAL REPORT · NOVEMBER 10, 1989';
  ctx.fillStyle = INK_DARK;
  ctx.font = `700 30px ${FONT_CONDENSED}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(centerLabel, mx + mw * 0.5 + 30, y + 34);
  const cLabelW = ctx.measureText(centerLabel).width;
  drawDiamond(ctx, mx + mw * 0.5 + 30 - cLabelW * 0.5 - 20, y + 34, 6, 4.5);
  drawDiamond(ctx, mx + mw * 0.5 + 30 + cLabelW * 0.5 + 20, y + 34, 6, 4.5);

  // Reverse-black PAGE 2 folio badge
  const badgeW = 190;
  const badgeH = 48;
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(mx + mw - badgeW, y + 10, badgeW, badgeH);
  ctx.fillStyle = PAPER_WHITE;
  ctx.font = `600 26px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAGE 2', mx + mw - badgeW * 0.5, y + 35);

  y += 82;
  y += drawTripleRule(ctx, mx, y, mw, 7, 2, 3, 4) + 18;

  // 2. Commanding right-page banner
  ctx.fillStyle = INK_DARK;
  const bannerSz = drawFittedSingleLine(
    ctx,
    'VOICES FROM THE BREACH · A CONTINENT REDRAWN',
    mx,
    y,
    mw,
    (sz) => `700 ${sz}px ${FONT_CONDENSED}`,
    94,
    54,
    'center',
    0.008,
  );
  y += bannerSz + 16;

  // 3. Bold italic continuation deck
  ctx.font = `italic 700 35px ${FONT_HEADLINE}`;
  ctx.fillStyle = INK_BODY;
  const deck = drawWrappedText(
    ctx,
    'Eyewitness Dispatches from Kurfürstendamm, Diplomatic Cables Across Europe, and the Archival Sector Map of Berlin',
    mx + 32,
    y,
    mw - 64,
    44,
    2,
    'center',
  );
  y = deck.endY + 16;

  // 4. Right-page dispatch guide strip + closing heavy triple rule cleanly above Section 4 (v = 0.15 -> y = 502)
  const guideRuleY = Math.min(408, Math.max(y, 386));
  drawHairline(ctx, mx, guideRuleY, mx + mw, guideRuleY, 1.3, 'rgba(17, 17, 16, 0.45)');
  ctx.fillStyle = INK_MUTED;
  ctx.font = `600 20px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    '04 EYEWITNESS KURFÜRSTENDAMM  ✦  05 GEOPOLITICS: THE NEW MAP  ✦  06 EDITORIAL & BERLIN CHECKPOINTS',
    mx + mw * 0.5,
    (guideRuleY + 456) * 0.5,
  );

  drawTripleRule(ctx, mx, 456, mw, 6, 2, 3, 4);
}

// ============================================================================
// FRONT COVER — UNMISTAKABLE REAL BROADSHEET NEWSPAPER FRONT PAGE
// ============================================================================

function drawFrontCover(
  ctx: CanvasRenderingContext2D,
  edition: NewspaperEdition,
): void {
  paintAgedNewsprintBackground(ctx, PRINT_W, PRINT_H, 'left', 198911);

  const mx = 96;
  const mw = PRINT_W - mx * 2; // 1856px

  // Crisp classic outer archival broadsheet margin frame
  ctx.strokeStyle = 'rgba(26, 25, 23, 0.32)';
  ctx.lineWidth = 2;
  ctx.strokeRect(52, 44, PRINT_W - 104, PRINT_H - 88);

  // --- TOP 18%: GRAND "THE DAILY NEWS" MASTHEAD + EAR BOXES + REVERSE-BLACK DATELINE ---
  drawHeraldicCrestBar(
    ctx,
    mx,
    68,
    mw,
    'ESTABLISHED 1919  ·  SPECIAL HISTORICAL BROADSHEET',
    1.08,
  );

  const earW = 304;
  const earH = 142;
  const earY = 122;

  drawEarBox(
    ctx,
    mx,
    earY,
    earW,
    earH,
    'FINAL EDITION',
    edition.priceBox,
    'BERLIN · LONDON',
  );
  drawEarBox(
    ctx,
    mx + mw - earW,
    earY,
    earW,
    earH,
    'EST. 1919',
    'VOL. CXIV',
    'NO. 314 · ARCHIVE',
  );

  // Massive iconic engraved "The Daily News" nameplate
  drawEngravedMasthead(
    ctx,
    edition.masthead,
    mx + earW + 20,
    102,
    mw - (earW + 20) * 2,
    186,
    98,
    'center',
    true,
  );

  let y = 300;
  // Heavy thick-thin-thick triple editorial rule (8px + 2px + 3px)
  y += drawTripleRule(ctx, mx, y, mw, 8, 2, 3, 4) + 10;

  // Crisp reverse-black dateline ribbon bar
  drawDatelineRibbon(
    ctx,
    mx,
    y,
    mw,
    58,
    'VOL. CXIV · NO. 314',
    `${edition.dateLine}  ·  SPECIAL HISTORICAL BROADSHEET`,
    'EXTRA EDITION',
  );
  y += 58 + 8;

  y += drawDoubleRule(ctx, mx, y, mw, 2, 5, 4) + 22;

  // --- GIANT EXTRA-BOLD FRONT BANNER HEADLINE ("THE WALL FALLS") ---
  ctx.fillStyle = INK_DARK;
  const hSize = drawFittedSingleLine(
    ctx,
    edition.frontCoverHeadline,
    mx,
    y,
    mw,
    (sz) => `700 ${sz}px ${FONT_CONDENSED}`,
    220,
    140,
    'center',
    0.011,
  );
  y += hSize + 14;

  // Crisp heavy horizontal rule
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(mx, y, mw, 6);
  y += 18;

  // Bold reverse-black subhead bar
  const subBarH = 74;
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(mx, y, mw, subBarH);
  ctx.fillStyle = PAPER_WHITE;
  drawFittedSingleLine(
    ctx,
    edition.frontCoverSubhead,
    mx + 26,
    y + 13,
    mw - 52,
    (sz) => `900 ${sz}px ${FONT_HEADLINE}`,
    46,
    28,
    'center',
  );
  y += subBarH + 18;

  // Bold italic deck
  ctx.fillStyle = INK_BODY;
  ctx.font = `italic 700 35px ${FONT_HEADLINE}`;
  const deck = drawWrappedText(ctx, edition.frontCoverDeck, mx + 24, y, mw - 48, 44, 2, 'center');
  y = deck.endY + 22;

  // --- DRAMATIC DOUBLE-FRAMED HALFTONE CENTERPIECE PHOTOGRAPH ---
  const heroH = 928;
  drawIllustration(ctx, 'wall-silhouettes', mx, y, mw, heroH, 7, 5, 11);
  y += heroH + 12;

  // Bold caption bar beneath centerpiece photo
  const capBarH = 66;
  ctx.fillStyle = 'rgba(17, 17, 16, 0.055)';
  ctx.fillRect(mx, y, mw, capBarH);
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(mx, y, 6, capBarH);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 24px ${FONT_CONDENSED}`;
  const capPrefix = 'BERLIN, NOV. 9, 1989 — ';
  ctx.fillText(capPrefix, mx + 20, y + capBarH * 0.5 + 1);
  const capPrefixW = ctx.measureText(capPrefix).width;

  ctx.fillStyle = INK_BODY;
  ctx.font = `italic 400 26px ${FONT_BODY}`;
  ctx.fillText(
    'Citizens climb the concrete parapet before Brandenburg Gate under searchlights as crossing barriers swing open.',
    mx + 20 + capPrefixW,
    y + capBarH * 0.5 + 1,
  );
  y += capBarH + 20;

  y += drawTripleRule(ctx, mx, y, mw, 6, 2, 3, 4) + 24;

  // --- LOWER FRONT-PAGE BROADSHEET LAYOUT (2-COL LEAD STORY + BOXED INDEX COLUMN) ---
  const bottomLimit = PRINT_H - 134; // 3210px — zero blank vertical gaps!
  const lowerH = bottomLimit - y;
  const splitGap = 36;
  const leadW = Math.round(mw * 0.625); // 1160px
  const indexX = mx + leadW + splitGap;
  const indexW = mw - leadW - splitGap; // 660px

  // Vertical heavy column rule between Lead Story & Inside Index
  drawHairline(ctx, mx + leadW + splitGap * 0.5, y, mx + leadW + splitGap * 0.5, bottomLimit, 2.2, INK_DARK);

  // LEFT 62.5%: BOLD 2-COLUMN LEAD STORY
  const leadSec = edition.sections[0];
  const secondSec = edition.sections[1];
  let ly = y;

  // Inverted black kicker badge
  ctx.font = `700 26px ${FONT_CONDENSED}`;
  const leadKicker = `SPECIAL FRONT-PAGE DISPATCH  ·  ${leadSec.kicker}`;
  const lkW = ctx.measureText(leadKicker).width + 26;
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(mx, ly, lkW, 40);
  ctx.fillStyle = PAPER_WHITE;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(leadKicker, mx + 13, ly + 21);
  ly += 52;

  // Bold Playfair Display 900 lead sub-headline
  ctx.fillStyle = INK_DARK;
  ctx.font = `900 60px ${FONT_HEADLINE}`;
  const leadHeadRes = drawWrappedText(ctx, leadSec.headline, mx, ly, leadW, 64, 2);
  ly = leadHeadRes.endY + 12;

  drawHairline(ctx, mx, ly, mx + leadW, ly, 2, INK_DARK);
  ly += 12;

  ctx.fillStyle = INK_MUTED;
  ctx.font = `italic 400 28px ${FONT_BODY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(leadSec.byline, mx, ly);
  ly += 42;

  // 2-column rich body copy with monumental 3-line drop cap & pull-quote box
  const frontLeadParas = [
    ...leadSec.paragraphs,
    secondSec.lead,
    ...secondSec.paragraphs,
  ];
  drawBodyColumns(
    ctx,
    null,
    leadSec.lead,
    frontLeadParas,
    mx,
    ly,
    leadW,
    bottomLimit - ly,
    2,
    35,
    {
      minFontSize: 33,
      pullQuote: leadSec.pullQuote,
      dropCapLines: 3,
      colGap: 34,
      allowOverflow: true,
    },
  );

  // RIGHT 35.5%: HEAVY-RULED "INSIDE TODAY'S EDITION" INDEX & HIGHLIGHTS COLUMN
  ctx.save();
  ctx.fillStyle = 'rgba(17, 17, 16, 0.025)';
  ctx.fillRect(indexX, y, indexW, lowerH);
  // Heavy 4.5px outer black border + 1.5px inner hairline
  ctx.strokeStyle = INK_DARK;
  ctx.lineWidth = 4.5;
  ctx.strokeRect(indexX + 2.25, y + 2.25, indexW - 4.5, lowerH - 4.5);
  ctx.lineWidth = 1.4;
  ctx.strokeRect(indexX + 9, y + 9, indexW - 18, lowerH - 18);

  // Reverse-black header bar
  const idxHeaderH = 62;
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(indexX + 9, y + 9, indexW - 18, idxHeaderH);
  ctx.fillStyle = PAPER_WHITE;
  ctx.font = `700 32px ${FONT_CONDENSED}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText("INSIDE TODAY'S EDITION", indexX + indexW * 0.5, y + 9 + idxHeaderH * 0.5 + 1);

  // All 6 story numbered teaser items
  const ixPad = 26;
  const itemX = indexX + ixPad;
  const itemW = indexW - ixPad * 2;
  const quoteReserveH = 216;
  const listTop = y + 9 + idxHeaderH + 18;
  const listAvailH = lowerH - (idxHeaderH + 28) - quoteReserveH;
  const slotH = listAvailH / edition.sections.length;

  edition.sections.forEach((sec, i) => {
    const sy = listTop + i * slotH;

    // Bold black number badge (01..06)
    const numW = 46;
    const numH = 34;
    ctx.fillStyle = INK_DARK;
    ctx.fillRect(itemX, sy, numW, numH);
    ctx.fillStyle = PAPER_WHITE;
    ctx.font = `700 23px ${FONT_CONDENSED}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`0${sec.order}`, itemX + numW * 0.5, sy + numH * 0.5 + 1);

    // Kicker + page indicator beside badge
    ctx.fillStyle = INK_MUTED;
    ctx.font = `700 20px ${FONT_CONDENSED}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const pgLabel = sec.page === 'left' ? 'P. 1' : 'P. 2';
    ctx.fillText(`${sec.kicker} · ${pgLabel}`, itemX + numW + 12, sy + numH * 0.5 + 1);

    // Bold story headline
    ctx.fillStyle = INK_DARK;
    ctx.font = `900 27px ${FONT_HEADLINE}`;
    const hRes = drawWrappedText(ctx, sec.headline, itemX, sy + numH + 6, itemW, 31, 2);

    // Crisp 1-line summary teaser
    if (hRes.endY + 26 < sy + slotH - 6) {
      ctx.fillStyle = INK_BODY;
      ctx.font = `400 22px ${FONT_BODY}`;
      drawWrappedText(ctx, sec.lead, itemX, hRes.endY + 4, itemW, 25, 1);
    }

    // Hairline divider between index entries
    if (i < edition.sections.length - 1) {
      drawHairline(ctx, itemX, sy + slotH - 7, itemX + itemW, sy + slotH - 7, 1.1, 'rgba(17,17,16,0.32)');
    }
  });

  // Bottom framed Pull-Quote Box inside Index Column
  const qBoxTop = y + lowerH - quoteReserveH - 16;
  const qBoxH = quoteReserveH - 6;
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(itemX, qBoxTop, itemW, 5);
  ctx.fillStyle = 'rgba(17, 17, 16, 0.06)';
  ctx.fillRect(itemX, qBoxTop + 5, itemW, qBoxH - 9);
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(itemX, qBoxTop + qBoxH - 4, itemW, 4);

  ctx.fillStyle = INK_DARK;
  ctx.font = `italic 700 31px ${FONT_HEADLINE}`;
  const coverQuote =
    edition.sections[5].pullQuote ??
    '"Keep this paper; tomorrow will ask how the world changed overnight."';
  const cqRes = drawWrappedText(ctx, coverQuote, itemX + 16, qBoxTop + 22, itemW - 32, 38, 3, 'center');
  ctx.fillStyle = INK_MUTED;
  ctx.font = `600 18px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('— THE DAILY NEWS EDITORIAL BOARD', itemX + itemW * 0.5, cqRes.endY + 14);
  ctx.restore();

  // --- BOTTOM FOLIO RULE ---
  drawDoubleRule(ctx, mx, PRINT_H - 114, mw, 5, 2, 4);
  ctx.fillStyle = INK_DARK;
  ctx.font = `600 21px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(
    `${edition.masthead.toUpperCase()}  ·  ${edition.dateLine}  ·  ${edition.editionLine}  ·  OPEN EDITION TO READ ALL SIX DISPATCHES`,
    mx + mw * 0.5,
    PRINT_H - 92,
  );
}

// ============================================================================
// BACK COVER & SWEEP PAGES (WHITE ARCHIVAL STOCK + "THE DAILY NEWS")
// ============================================================================

function drawBackCover(
  ctx: CanvasRenderingContext2D,
  edition: NewspaperEdition,
): void {
  paintAgedNewsprintBackground(ctx, PRINT_W, PRINT_H, 'right', 198922);

  const mx = 104;
  const mw = PRINT_W - mx * 2;
  let y = 70;

  // Engraved "The Daily News" running folio header
  drawEngravedMasthead(ctx, edition.masthead, mx, y - 4, 620, 68, 44, 'left', false);
  ctx.fillStyle = INK_DARK;
  ctx.font = `600 24px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('ARCHIVAL INDEX · BACK PAGE', mx + mw, y + 22);

  y += 80;
  y += drawTripleRule(ctx, mx, y, mw, 7, 2, 3, 4) + 24;

  // Top editorial banner
  ctx.fillStyle = INK_DARK;
  const bSize = drawFittedSingleLine(
    ctx,
    'THE DAILY NEWS ARCHIVE · PRESS DISPATCHES & SECTOR INDEX',
    mx,
    y,
    mw,
    (sz) => `700 ${sz}px ${FONT_CONDENSED}`,
    76,
    46,
    'center',
    0.008,
  );
  y += bSize + 20;
  drawHairline(ctx, mx, y, mx + mw, y, 2.5, INK_DARK);
  y += 28;

  // Upper half: Left archive index box + Right Europe map plate
  const leftW = Math.round(mw * 0.44);
  const rightX = mx + leftW + 40;
  const rightW = mw - leftW - 40;
  const topBlockH = 920;

  ctx.strokeStyle = INK_DARK;
  ctx.lineWidth = 3.5;
  ctx.strokeRect(mx, y, leftW, topBlockH);
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(mx, y, leftW, 56);
  ctx.fillStyle = PAPER_WHITE;
  ctx.font = `700 28px ${FONT_CONDENSED}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EDITION DIRECTORY · NOV. 10, 1989', mx + leftW * 0.5, y + 28);

  let iy = y + 80;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (const sec of edition.sections) {
    ctx.fillStyle = INK_DARK;
    ctx.font = `700 23px ${FONT_CONDENSED}`;
    ctx.fillText(`0${sec.order} · ${sec.kicker}`, mx + 26, iy);
    iy += 32;
    ctx.font = `900 28px ${FONT_HEADLINE}`;
    const res = drawWrappedText(ctx, sec.headline, mx + 26, iy, leftW - 52, 33, 2);
    iy = res.endY + 24;
    drawHairline(ctx, mx + 26, iy - 10, mx + leftW - 26, iy - 10, 1.2);
  }

  drawIllustration(ctx, 'europe-map', rightX, y, rightW, topBlockH - 58, 6, 4.5, 9);
  ctx.fillStyle = INK_MUTED;
  ctx.font = `italic 400 24px ${FONT_BODY}`;
  ctx.textAlign = 'left';
  ctx.fillText(
    'Archival reference map: Central European border corridors opened across autumn 1989.',
    rightX,
    y + topBlockH - 42,
  );

  y += topBlockH + 40;
  y += drawTripleRule(ctx, mx, y, mw, 6, 2, 3, 4) + 34;

  // Lower half: 4 crisp vintage wire bulletin columns
  const cols = 4;
  const cGap = 30;
  const cw = (mw - cGap * (cols - 1)) / cols;
  const colH = PRINT_H - y - 180;

  const bulletins = [
    {
      title: 'WIRE BULLETIN · 18:53',
      body: 'International Press Center, Mohrenstraße: Spokesman announces immediate exit travel permissions for all citizens of the German Democratic Republic.',
    },
    {
      title: 'TRANSIT NOTICE · BERLIN',
      body: 'U-Bahn and S-Bahn interchanges across divided stations preparing emergency restoration schedules. Extra night buses operating on Kurfürstendamm.',
    },
    {
      title: 'ARCHIVE PRESERVATION',
      body: 'This commemorative broadsheet is printed on archival newsprint stock. Readers are advised to store unfolded in dry archival sleeves for historical reference.',
    },
    {
      title: 'PRESS COLOPHON',
      body: `Set in metal & phototype composition. Published simultaneously by ${edition.masthead} in Berlin and London. All dispatches filed November 9–10, 1989.`,
    },
  ];

  bulletins.forEach((b, idx) => {
    const bx = mx + idx * (cw + cGap);
    if (idx > 0) {
      drawHairline(ctx, bx - cGap * 0.5, y, bx - cGap * 0.5, y + colH, 1.6);
    }
    ctx.fillStyle = INK_DARK;
    ctx.fillRect(bx, y, cw, 44);
    ctx.fillStyle = PAPER_WHITE;
    ctx.font = `700 22px ${FONT_CONDENSED}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.title, bx + cw * 0.5, y + 22);

    ctx.fillStyle = INK_BODY;
    ctx.font = `400 28px ${FONT_BODY}`;
    drawWrappedText(ctx, b.body, bx, y + 60, cw, 38);

    const boxY = y + colH - 250;
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 3;
    ctx.strokeRect(bx + 4, boxY, cw - 8, 224);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(bx + 10, boxY + 6, cw - 20, 212);
    ctx.font = `700 27px ${FONT_CONDENSED}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = INK_DARK;
    ctx.fillText('EXTRA EDITION', bx + cw * 0.5, boxY + 42);
    ctx.font = `italic 400 24px ${FONT_BODY}`;
    drawWrappedText(
      ctx,
      'Keep this historic issue for future generations.',
      bx + 20,
      boxY + 90,
      cw - 40,
      32,
      3,
      'center',
    );
  });

  // Footer colophon
  drawDoubleRule(ctx, mx, PRINT_H - 134, mw, 5, 2, 4);
  ctx.fillStyle = INK_DARK;
  ctx.font = `600 21px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(
    `${edition.masthead.toUpperCase()}  ·  PRINTED BY ROTARY OFFSET  ·  ${edition.editionLine}  ·  ${edition.dateLine}`,
    mx + mw * 0.5,
    PRINT_H - 108,
  );
}

function drawSweepPage(
  ctx: CanvasRenderingContext2D,
  edition: NewspaperEdition,
  variantIndex: number,
): void {
  const spine: SpineEdge = variantIndex % 2 === 0 ? 'left' : 'right';
  paintAgedNewsprintBackground(ctx, SWEEP_W, SWEEP_H, spine, 198930 + variantIndex * 17);

  const configs: Array<{
    folio: string;
    kicker: string;
    headline: string;
    subhead: string;
    illus: IllustrationType;
    bodyA: string;
    bodyB: string;
    quote: string;
  }> = [
    {
      folio: 'AUGUST 1961 · SECTOR ARCHIVE',
      kicker: 'HISTORICAL BACKGROUND · SECTOR DIVIDE',
      headline: 'BARBED WIRE SPLITS BERLIN OVERNIGHT',
      subhead: 'Streets, Rail Lines, and Families Sealed Behind Concrete and Watchtowers',
      illus: 'checkpoint-map',
      bodyA: edition.sections[2].lead,
      bodyB: edition.sections[2].paragraphs[0],
      quote: '"A city halved in concrete waits twenty-eight winters for dawn."',
    },
    {
      folio: 'OCTOBER 1989 · LEIPZIG',
      kicker: 'AUTUMN OF DEFIANCE · MONDAY VIGILS',
      headline: 'SEVENTY THOUSAND VOICES IN CANDLELIGHT',
      subhead: 'Peaceful Monday Marches Echo "Wir Sind Das Volk" Across Saxony',
      illus: 'crowd-celebration',
      bodyA: edition.sections[2].paragraphs[1],
      bodyB: edition.sections[3].lead,
      quote: '"We are the people — no tanks can silence a city of candles."',
    },
    {
      folio: '18:53 CET · PRESS CENTER',
      kicker: 'PRESS CENTER FLASH · MOHRENSTRASSE',
      headline: 'EFFECTIVE IMMEDIATELY, WITHOUT DELAY',
      subhead: 'Seven Improvised Words on Live Television Ignite a Historic Night',
      illus: 'press-camera',
      bodyA: edition.sections[1].lead,
      bodyB: edition.sections[1].paragraphs[0],
      quote: '"Sofort, unverzüglich — immediately, without delay."',
    },
    {
      folio: 'EUROPE 1989 · GEOPOLITICS',
      kicker: 'CONTINENTAL SHIFT · BALTIC TO ADRIATIC',
      headline: 'THE IRON CURTAIN DISSOLVES IN INK',
      subhead: 'From Warsaw to Prague and Budapest, Postwar Borders Give Way',
      illus: 'europe-map',
      bodyA: edition.sections[4].lead,
      bodyB: edition.sections[4].paragraphs[0],
      quote: '"History rewritten not by force of arms, but by civic courage."',
    },
  ];

  const cfg = configs[variantIndex % configs.length];
  const mx = 48;
  const mw = SWEEP_W - mx * 2;
  let y = 38;

  // Bold "The Daily News" running header + reverse-black folio tag
  drawEngravedMasthead(ctx, edition.masthead, mx, y - 2, 390, 42, 28, 'left', false);

  ctx.font = `600 14px ${FONT_MONO}`;
  const folioW = ctx.measureText(cfg.folio).width + 24;
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(mx + mw - folioW, y + 6, folioW, 30);
  ctx.fillStyle = PAPER_WHITE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cfg.folio, mx + mw - folioW * 0.5, y + 22);

  y += 50;
  y += drawTripleRule(ctx, mx, y, mw, 5, 1.5, 2.5, 3) + 14;

  // Bold inverted kicker badge
  ctx.font = `700 16px ${FONT_CONDENSED}`;
  const kw = ctx.measureText(cfg.kicker).width + 20;
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(mx, y, kw, 28);
  ctx.fillStyle = PAPER_WHITE;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(cfg.kicker, mx + 10, y + 15);
  y += 38;

  // Heavy bold headline
  ctx.fillStyle = INK_DARK;
  const hSize = drawFittedSingleLine(
    ctx,
    cfg.headline,
    mx,
    y,
    mw,
    (sz) => `700 ${sz}px ${FONT_CONDENSED}`,
    74,
    42,
    'left',
    0.008,
  );
  y += hSize + 10;

  ctx.font = `italic 700 22px ${FONT_HEADLINE}`;
  ctx.fillStyle = INK_BODY;
  const sub = drawWrappedText(ctx, cfg.subhead, mx, y, mw, 28, 2);
  y = sub.endY + 14;
  drawHairline(ctx, mx, y, mx + mw, y, 2.2, INK_DARK);
  y += 18;

  // Double-framed high-contrast halftone plate
  const plateH = 520;
  drawIllustration(ctx, cfg.illus, mx, y, mw, plateH, 5, 3.5, 6);
  y += plateH + 22;

  // Crisp 2-column broadsheet copy matching the open spread density
  drawBodyColumns(
    ctx,
    null,
    cfg.bodyA,
    [cfg.bodyB, edition.sections[0].paragraphs[0], edition.sections[5].paragraphs[0]],
    mx,
    y,
    mw,
    SWEEP_H - y - 72,
    2,
    20,
    {
      minFontSize: 16,
      pullQuote: cfg.quote,
      dropCapLines: 3,
      colGap: 22,
      allowOverflow: true,
    },
  );

  // Bottom folio rule
  drawDoubleRule(ctx, mx, SWEEP_H - 52, mw, 3, 1.5, 3);
}

// ============================================================================
// PUBLIC ASSET FACTORY
// ============================================================================

export async function createNewspaperPrintAssets(
  edition: NewspaperEdition,
  maxAnisotropy: number = 8,
): Promise<NewspaperPrintAssets> {
  await waitForFonts();

  const anisotropy = Math.max(1, maxAnisotropy);

  // 1. Front Cover (2048 x 3344)
  const front = makeCanvas(PRINT_W, PRINT_H);
  drawFrontCover(front.ctx, edition);

  // 2. Back Cover (2048 x 3344)
  const back = makeCanvas(PRINT_W, PRINT_H);
  drawBackCover(back.ctx, edition);

  // 3. Sweep Pages (4 x 1024 x 1672)
  const sweepCanvases = [0, 1, 2, 3].map((i) => {
    const sw = makeCanvas(SWEEP_W, SWEEP_H);
    drawSweepPage(sw.ctx, edition, i);
    return sw.canvas;
  });

  // 4. Left Spread Page (2048 x 3344) + Body Mask (1024 x 1672)
  const leftPrint = makeCanvas(PRINT_W, PRINT_H);
  const leftMask = makeCanvas(MASK_W, MASK_H);
  const leftMaskRec = createMaskRecorder(leftMask.ctx, MASK_W / PRINT_W);
  paintAgedNewsprintBackground(leftPrint.ctx, PRINT_W, PRINT_H, 'right', 198901);
  drawLeftSpreadMasthead(leftPrint.ctx, edition);

  for (const sec of edition.sections.filter((s) => s.page === 'left')) {
    drawNewspaperSection(leftPrint.ctx, leftMaskRec, sec, PRINT_W, PRINT_H);
  }

  // 5. Right Spread Page (2048 x 3344) + Body Mask (1024 x 1672)
  const rightPrint = makeCanvas(PRINT_W, PRINT_H);
  const rightMask = makeCanvas(MASK_W, MASK_H);
  const rightMaskRec = createMaskRecorder(rightMask.ctx, MASK_W / PRINT_W);
  paintAgedNewsprintBackground(rightPrint.ctx, PRINT_W, PRINT_H, 'left', 198907);
  drawRightSpreadFolio(rightPrint.ctx, edition);

  for (const sec of edition.sections.filter((s) => s.page === 'right')) {
    drawNewspaperSection(rightPrint.ctx, rightMaskRec, sec, PRINT_W, PRINT_H);
  }

  // Convert canvases to Three.js CanvasTextures with proper colorSpace & anisotropy
  const makeColorTex = (canvas: HTMLCanvasElement): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };

  const makeMaskTex = (canvas: HTMLCanvasElement): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.LinearSRGBColorSpace;
    tex.anisotropy = anisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };

  const frontCoverMap = makeColorTex(front.canvas);
  const backCoverMap = makeColorTex(back.canvas);
  const sweepPageMaps = sweepCanvases.map(makeColorTex);
  const leftPrintMap = makeColorTex(leftPrint.canvas);
  const rightPrintMap = makeColorTex(rightPrint.canvas);
  const leftBodyMaskMap = makeMaskTex(leftMask.canvas);
  const rightBodyMaskMap = makeMaskTex(rightMask.canvas);

  return {
    frontCoverMap,
    backCoverMap,
    sweepPageMaps,
    leftPrintMap,
    rightPrintMap,
    leftBodyMaskMap,
    rightBodyMaskMap,
    dispose() {
      frontCoverMap.dispose();
      backCoverMap.dispose();
      for (const tex of sweepPageMaps) {
        tex.dispose();
      }
      leftPrintMap.dispose();
      rightPrintMap.dispose();
      leftBodyMaskMap.dispose();
      rightBodyMaskMap.dispose();
    },
  };
}
