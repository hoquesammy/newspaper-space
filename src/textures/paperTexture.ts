import * as THREE from 'three';
import { PAPER_COLORS } from '../config/theme';

export interface PaperTextureSet {
  leftBaseMap: THREE.CanvasTexture;
  rightBaseMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose(): void;
}

export type SpineEdge = 'left' | 'right' | 'none';

const PAPER_WIDTH = 1024;
const PAPER_HEIGHT = 1672;

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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
    throw new Error('Failed to acquire 2D canvas context for paper textures');
  }
  return { canvas, ctx };
}

/**
 * Paints crisp archival white / bright ivory newsprint stock (`#f7f6f1` -> `#efeee8`)
 * with delicate micro wood-pulp fibers, faint rotary-press horizontal tooth, subtle
 * horizontal broadsheet mid-fold crease, and realistic center-spine crease valley shading.
 *
 * The warm antique brown/amber glow is physically imparted in 3D by the twin overhead
 * brown & yellow point lights rather than painted brown onto the paper albedo.
 *
 * Shared by both `createPaperTextures()` and `newspaperCanvas.ts`.
 *
 * @param spineEdge - Which edge of this page meets the center fold spine:
 *   - `'right'` for the left spread page (`u -> 1.0`)
 *   - `'left'` for the right spread page or front cover (`u -> 0.0`)
 *   - `'none'` for neutral sheets
 */
export function paintAgedNewsprintBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  spineEdge: SpineEdge,
  seed: number = 198901,
): void {
  const rng = createSeededRng(seed);
  const scale = width / PAPER_WIDTH;

  // 1. Crisp archival white / bright ivory newsprint stock base gradient (#f7f6f1 -> #efeee8)
  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, PAPER_COLORS.base); // #f7f6f1
  baseGrad.addColorStop(0.52, '#f4f3ed');
  baseGrad.addColorStop(1, '#efeee8');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Ultra-delicate sheet formation clouding (real cotton/wood-pulp density variation, NOT brown blotches)
  for (let i = 0; i < 34; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const r = (110 + rng() * 260) * scale;
    const bright = rng() > 0.48;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    if (bright) {
      grad.addColorStop(0, `rgba(255, 255, 252, ${(0.05 + rng() * 0.06).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 255, 252, 0)');
    } else {
      grad.addColorStop(0, `rgba(218, 215, 206, ${(0.035 + rng() * 0.045).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(218, 215, 206, 0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 3. Faint rotary-press horizontal newsprint web tooth striations
  const stepY = Math.max(2, Math.round(3 * scale));
  const lineH = Math.max(1, Math.round(1.1 * scale));
  for (let y = 0; y < height; y += stepY) {
    const alpha = 0.011 + (Math.sin(y * 0.19) * 0.5 + 0.5) * 0.015;
    ctx.fillStyle =
      y % (stepY * 2) === 0
        ? `rgba(148, 145, 136, ${alpha.toFixed(4)})`
        : `rgba(255, 255, 253, ${(alpha * 1.15).toFixed(4)})`;
    ctx.fillRect(0, y, width, lineH);
  }

  // 4. Delicate micro wood-pulp fibers & fine warm-grey/ivory newsprint flecks
  const fiberCount = Math.round(3800 * Math.min(scale, 1.5));
  for (let i = 0; i < fiberCount; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const len = (2.2 + rng() * 8.5) * scale;
    const angle = (rng() - 0.5) * Math.PI;
    const lightFiber = rng() > 0.52;
    ctx.strokeStyle = lightFiber
      ? `rgba(255, 255, 253, ${(0.1 + rng() * 0.14).toFixed(3)})`
      : `rgba(164, 160, 151, ${(0.055 + rng() * 0.085).toFixed(3)})`;
    ctx.lineWidth = (0.45 + rng() * 0.7) * scale;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  const speckCount = Math.round(2200 * Math.min(scale, 1.5));
  for (let i = 0; i < speckCount; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const sz = (0.55 + rng() * 1.35) * scale;
    ctx.fillStyle = `rgba(134, 130, 122, ${(0.055 + rng() * 0.11).toFixed(3)})`;
    ctx.fillRect(x, y, sz, sz);
  }

  // 5. Gentle archival perimeter edge feathering (clean cool-ivory tone, zero brown cast)
  const marginDepthX = width * 0.095;
  const marginDepthY = height * 0.075;

  const topGrad = ctx.createLinearGradient(0, 0, 0, marginDepthY);
  topGrad.addColorStop(0, 'rgba(192, 188, 179, 0.22)');
  topGrad.addColorStop(0.5, 'rgba(208, 204, 196, 0.07)');
  topGrad.addColorStop(1, 'rgba(208, 204, 196, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, width, marginDepthY);

  const botGrad = ctx.createLinearGradient(0, height, 0, height - marginDepthY);
  botGrad.addColorStop(0, 'rgba(188, 184, 175, 0.24)');
  botGrad.addColorStop(0.5, 'rgba(206, 202, 194, 0.08)');
  botGrad.addColorStop(1, 'rgba(206, 202, 194, 0)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, height - marginDepthY, width, marginDepthY);

  if (spineEdge !== 'left') {
    const leftGrad = ctx.createLinearGradient(0, 0, marginDepthX, 0);
    leftGrad.addColorStop(0, 'rgba(186, 182, 173, 0.24)');
    leftGrad.addColorStop(0.55, 'rgba(206, 202, 194, 0.07)');
    leftGrad.addColorStop(1, 'rgba(206, 202, 194, 0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, marginDepthX, height);
  }
  if (spineEdge !== 'right') {
    const rightGrad = ctx.createLinearGradient(width, 0, width - marginDepthX, 0);
    rightGrad.addColorStop(0, 'rgba(186, 182, 173, 0.24)');
    rightGrad.addColorStop(0.55, 'rgba(206, 202, 194, 0.07)');
    rightGrad.addColorStop(1, 'rgba(206, 202, 194, 0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(width - marginDepthX, 0, marginDepthX, height);
  }

  // 6. Subtle horizontal broadsheet mid-fold crease
  const midY = height * 0.5;
  const foldH = Math.max(5, Math.round(12 * scale));
  const foldGrad = ctx.createLinearGradient(0, midY - foldH, 0, midY + foldH);
  foldGrad.addColorStop(0, 'rgba(128, 125, 118, 0)');
  foldGrad.addColorStop(0.42, 'rgba(116, 113, 106, 0.095)');
  foldGrad.addColorStop(0.52, 'rgba(255, 255, 255, 0.22)');
  foldGrad.addColorStop(1, 'rgba(128, 125, 118, 0)');
  ctx.fillStyle = foldGrad;
  ctx.fillRect(0, midY - foldH, width, foldH * 2);

  // 7. Crisp realistic center spine crease valley shading (neutral stone-charcoal so 3D lights tint it naturally)
  if (spineEdge === 'right') {
    // Left spread page: right edge (u -> 1.0) descends into the center spine valley
    const spineW = width * 0.115;
    const grad = ctx.createLinearGradient(width - spineW, 0, width, 0);
    grad.addColorStop(0, 'rgba(110, 108, 102, 0)');
    grad.addColorStop(0.52, 'rgba(110, 108, 102, 0.08)');
    grad.addColorStop(0.78, 'rgba(255, 255, 253, 0.16)'); // subtle arched paper bend catchlight
    grad.addColorStop(0.9, 'rgba(72, 70, 66, 0.22)');
    grad.addColorStop(0.96, 'rgba(48, 46, 43, 0.36)');
    grad.addColorStop(1, 'rgba(30, 29, 27, 0.52)');
    ctx.fillStyle = grad;
    ctx.fillRect(width - spineW, 0, spineW, height);
  } else if (spineEdge === 'left') {
    // Right spread page / Front cover: left edge (u -> 0.0) meets the center spine fold
    const spineW = width * 0.115;
    const grad = ctx.createLinearGradient(0, 0, spineW, 0);
    grad.addColorStop(0, 'rgba(30, 29, 27, 0.52)');
    grad.addColorStop(0.04, 'rgba(48, 46, 43, 0.36)');
    grad.addColorStop(0.1, 'rgba(72, 70, 66, 0.22)');
    grad.addColorStop(0.22, 'rgba(255, 255, 253, 0.16)'); // subtle arched paper bend catchlight
    grad.addColorStop(0.48, 'rgba(110, 108, 102, 0.08)');
    grad.addColorStop(1, 'rgba(110, 108, 102, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, spineW, height);
  }
}

function drawPaperBump(ctx: CanvasRenderingContext2D): void {
  const rng = createSeededRng(198902);

  // Neutral mid-gray elevation base
  ctx.fillStyle = 'rgb(128, 128, 128)';
  ctx.fillRect(0, 0, PAPER_WIDTH, PAPER_HEIGHT);

  // Subtle organic paper cockle / gentle sheet waves
  for (let i = 0; i < 36; i++) {
    const x = rng() * PAPER_WIDTH;
    const y = rng() * PAPER_HEIGHT;
    const r = 85 + rng() * 210;
    const v = rng() > 0.5 ? 148 : 108;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${v}, ${v}, ${v}, 0.24)`);
    grad.addColorStop(1, `rgba(${v}, ${v}, ${v}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine horizontal rotary-press web tooth
  for (let y = 0; y < PAPER_HEIGHT; y += 3) {
    const v = Math.round(128 + Math.sin(y * 0.45) * 8);
    ctx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.26)`;
    ctx.fillRect(0, y, PAPER_WIDTH, 1.5);
  }

  // Fine wood-pulp micro-fiber bump grain
  for (let i = 0; i < 7200; i++) {
    const x = rng() * PAPER_WIDTH;
    const y = rng() * PAPER_HEIGHT;
    const len = 2 + rng() * 8.5;
    const angle = (rng() - 0.5) * Math.PI;
    const v = rng() > 0.5 ? 164 : 92;
    ctx.strokeStyle = `rgba(${v}, ${v}, ${v}, 0.23)`;
    ctx.lineWidth = 0.65 + rng() * 0.85;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  // Horizontal broadsheet mid-fold crease trough
  const midY = PAPER_HEIGHT * 0.5;
  const foldGrad = ctx.createLinearGradient(0, midY - 12, 0, midY + 12);
  foldGrad.addColorStop(0, 'rgba(128, 128, 128, 0)');
  foldGrad.addColorStop(0.44, 'rgba(82, 82, 82, 0.46)');
  foldGrad.addColorStop(0.56, 'rgba(174, 174, 174, 0.36)');
  foldGrad.addColorStop(1, 'rgba(128, 128, 128, 0)');
  ctx.fillStyle = foldGrad;
  ctx.fillRect(0, midY - 12, PAPER_WIDTH, 24);
}

function drawPaperRoughness(ctx: CanvasRenderingContext2D): void {
  const rng = createSeededRng(198903);

  // Dry matte archival newsprint base: 0.91 -> 232 (range 0.87..0.95 -> 222..242)
  ctx.fillStyle = 'rgb(232, 232, 232)';
  ctx.fillRect(0, 0, PAPER_WIDTH, PAPER_HEIGHT);

  for (let i = 0; i < 48; i++) {
    const x = rng() * PAPER_WIDTH;
    const y = rng() * PAPER_HEIGHT;
    const r = 75 + rng() * 195;
    const v = Math.round(222 + rng() * 20);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${v}, ${v}, ${v}, 0.32)`);
    grad.addColorStop(1, `rgba(${v}, ${v}, ${v}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let i = 0; i < 3200; i++) {
    const x = rng() * PAPER_WIDTH;
    const y = rng() * PAPER_HEIGHT;
    const v = Math.round(223 + rng() * 19);
    ctx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.26)`;
    ctx.fillRect(x, y, 2 + rng() * 5, 1.5);
  }
}

export function createPaperTextures(): PaperTextureSet {
  const left = makeCanvas(PAPER_WIDTH, PAPER_HEIGHT);
  paintAgedNewsprintBackground(left.ctx, PAPER_WIDTH, PAPER_HEIGHT, 'right', 198901);

  const right = makeCanvas(PAPER_WIDTH, PAPER_HEIGHT);
  paintAgedNewsprintBackground(right.ctx, PAPER_WIDTH, PAPER_HEIGHT, 'left', 198907);

  const bump = makeCanvas(PAPER_WIDTH, PAPER_HEIGHT);
  drawPaperBump(bump.ctx);

  const roughness = makeCanvas(PAPER_WIDTH, PAPER_HEIGHT);
  drawPaperRoughness(roughness.ctx);

  const leftBaseMap = new THREE.CanvasTexture(left.canvas);
  leftBaseMap.colorSpace = THREE.SRGBColorSpace;
  leftBaseMap.anisotropy = 8;
  leftBaseMap.needsUpdate = true;

  const rightBaseMap = new THREE.CanvasTexture(right.canvas);
  rightBaseMap.colorSpace = THREE.SRGBColorSpace;
  rightBaseMap.anisotropy = 8;
  rightBaseMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bump.canvas);
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughness.canvas);
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  return {
    leftBaseMap,
    rightBaseMap,
    bumpMap,
    roughnessMap,
    dispose() {
      leftBaseMap.dispose();
      rightBaseMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}
