import * as THREE from 'three';
import { TABLE_DEPTH, TABLE_WIDTH } from '../config/theme';
import { TIMING, clamp01, easeOutCubic } from '../config/timing';
import type { TimelineState } from '../types';

export interface FloatingHistoryTextOptions {
  phrases: string[];
  aroundCount?: number;
  underCount?: number;
}

type StreamZone = 'around' | 'under';
type StreamAxis = 'x' | 'z';

interface FloatingStreamItem {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  zone: StreamZone;
  axis: StreamAxis;
  direction: 1 | -1;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseScaleX: number;
  baseScaleY: number;
  speed: number;
  bobAmp: number;
  bobFreq: number;
  bobPhase: number;
  baseRotX: number;
  baseRotY: number;
  baseRotZ: number;
  baseOpacity: number;
  wrapSpan: number;
}

// Cohesive warm brown-amber & vintage golden archival typography palette
const AROUND_INK_PALETTE = ['#f5cb7d', '#e4a44d', '#d98836', '#f2d9a2'];
const UNDER_INK_PALETTE = ['#e8ad52', '#d48232', '#f0c574', '#c9762c'];

const FONT_STYLES = [
  { family: '"Playfair Display", Georgia, serif', weight: '700', size: 42 },
  { family: '"Oswald", "Arial Narrow", sans-serif', weight: '600', size: 44 },
  { family: '"IBM Plex Mono", monospace', weight: '500', size: 34 },
  { family: '"UnifrakturMaguntia", Georgia, serif', weight: '400', size: 46 },
] as const;

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createTypographyPlaneTexture(
  phrase: string,
  color: string,
  styleIndex: number,
  withRule: boolean,
  isUnder: boolean,
): { texture: THREE.CanvasTexture; aspect: number } {
  const style = FONT_STYLES[styleIndex % FONT_STYLES.length];
  const width = 1024;
  const height = 160;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);

    ctx.font = `${style.weight} ${style.size}px ${style.family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Refined warm brown-amber / golden halo matching the twin overhead lamps
    ctx.shadowColor = isUnder ? '#d96e1c' : '#f5b824';
    ctx.shadowBlur = isUnder ? 11 : 8;
    ctx.fillStyle = color;

    const measured = ctx.measureText(phrase).width;
    const maxDrawWidth = width - 84;
    if (measured > maxDrawWidth) {
      const scaledSize = Math.max(
        22,
        Math.floor(style.size * (maxDrawWidth / measured)),
      );
      ctx.font = `${style.weight} ${scaledSize}px ${style.family}`;
    }

    ctx.fillText(phrase, width * 0.5, height * 0.5);

    if (withRule) {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = color;
      ctx.globalAlpha = isUnder ? 0.52 : 0.42;
      ctx.lineWidth = isUnder ? 2.0 : 1.6;
      const ruleHalf = Math.min(
        maxDrawWidth * 0.44,
        Math.max(130, measured * 0.42),
      );
      ctx.beginPath();
      ctx.moveTo(width * 0.5 - ruleHalf, height * 0.5 + 32);
      ctx.lineTo(width * 0.5 + ruleHalf, height * 0.5 + 32);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  return { texture, aspect: width / height };
}

/**
 * Renders refined, small warm brown/amber-tinted floating historical typography
 * streams exclusively during `timeline.phase === 'opening'`:
 * - Fades in smoothly during the 5-leaf page sweep (`stageTime >= 0.15s`)
 * - Dissolves cleanly by `TIMING.revealStart + 0.7` (`4.5s`)
 * - Completely hidden in `flyIn`, `closedReady`, `openInteractive`, and `closing`.
 */
export class FloatingHistoryText {
  public readonly group: THREE.Group;

  private readonly items: FloatingStreamItem[] = [];
  private readonly sharedPlaneGeo: THREE.PlaneGeometry;
  private readonly ownedTextures: THREE.Texture[] = [];

  private streamDistance = 0;
  private lastStageTime = -1;

  constructor(options: FloatingHistoryTextOptions) {
    this.group = new THREE.Group();
    this.group.name = 'FloatingHistoryText';
    this.group.visible = false;

    const phrases =
      options.phrases.length > 0 ? options.phrases : ['THE DAILY NEWS'];
    const aroundCount = options.aroundCount ?? 22;
    const underCount = options.underCount ?? 14;

    this.sharedPlaneGeo = new THREE.PlaneGeometry(1, 1);

    const rng = createSeededRng(19891110);
    const total = aroundCount + underCount;
    const halfTableW = TABLE_WIDTH * 0.5;

    for (let i = 0; i < total; i++) {
      const zone: StreamZone = i < aroundCount ? 'around' : 'under';
      const isUnder = zone === 'under';
      const phrase = phrases[i % phrases.length];
      const palette = isUnder ? UNDER_INK_PALETTE : AROUND_INK_PALETTE;
      const color = palette[Math.floor(rng() * palette.length)];
      const styleIdx = (i + (isUnder ? 2 : 0)) % FONT_STYLES.length;
      const withRule = rng() > 0.5;

      const { texture, aspect } = createTypographyPlaneTexture(
        phrase,
        color,
        styleIdx,
        withRule,
        isUnder,
      );
      this.ownedTextures.push(texture);

      const mat = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.Mesh(this.sharedPlaneGeo, mat);
      mesh.renderOrder = isUnder ? 3 : 12;

      let axis: StreamAxis = 'x';
      let direction: 1 | -1 = -1;
      let baseX = 0;
      let baseY = 0;
      let baseZ = 0;
      let planeHeight = 0.28;
      let baseRotX = -0.45;
      let baseRotY = 0;
      let baseRotZ = 0;
      let baseOpacity = 0.58;
      let speed = 2.6;
      let wrapSpan = 28.0;

      if (!isUnder) {
        // Strictly outside the open broadsheet footprint (x in [-4.4, +4.4], z in [-3.6, +3.6])
        const lane = i % 4;
        if (lane === 0) {
          axis = 'x';
          direction = -1;
          wrapSpan = 28.0;
          baseX = (rng() - 0.5) * wrapSpan;
          baseZ = -(4.6 + rng() * 2.8);
          baseY = 0.25 + rng() * 1.4;
          baseRotX = -0.42 + (rng() - 0.5) * 0.18;
          baseRotY = (rng() - 0.5) * 0.14;
        } else if (lane === 1) {
          axis = 'x';
          direction = -1;
          wrapSpan = 26.0;
          baseX = (rng() - 0.5) * wrapSpan;
          baseZ = 4.6 + rng() * 2.4;
          baseY = 0.1 + rng() * 0.68;
          baseRotX = -0.54 + (rng() - 0.5) * 0.16;
          baseRotY = (rng() - 0.5) * 0.12;
        } else if (lane === 2) {
          axis = 'z';
          direction = 1;
          wrapSpan = 16.0;
          baseX = -(5.6 + rng() * 3.6);
          baseZ = (rng() - 0.5) * wrapSpan;
          baseY = 0.18 + rng() * 1.25;
          baseRotX = -0.44;
          baseRotY = 0.25 + (rng() - 0.5) * 0.15;
        } else {
          axis = 'z';
          direction = -1;
          wrapSpan = 16.0;
          baseX = 5.6 + rng() * 3.6;
          baseZ = (rng() - 0.5) * wrapSpan;
          baseY = 0.18 + rng() * 1.25;
          baseRotX = -0.44;
          baseRotY = -0.25 + (rng() - 0.5) * 0.15;
        }

        // Refined, small archival typography scale
        planeHeight = 0.23 + rng() * 0.12;
        baseRotZ = (rng() - 0.5) * 0.05;
        baseOpacity = 0.48 + rng() * 0.22;
        speed = 2.5 + rng() * 1.8;
      } else {
        // Subtle under-spread typography drifting in the warm shadow void below
        axis = 'x';
        direction = -1;
        wrapSpan = 28.0;
        baseX = (rng() - 0.5) * wrapSpan;
        baseY = -(0.65 + rng() * 2.1);

        const underLane = i % 4;
        if (underLane === 0 || underLane === 1) {
          baseZ = 3.2 + rng() * 3.2;
        } else if (underLane === 2) {
          baseZ = (rng() - 0.5) * (TABLE_DEPTH * 0.88);
          baseX = (rng() > 0.5 ? 1 : -1) * (halfTableW * 0.65 + rng() * 5.0);
        } else {
          baseZ = -(1.6 + rng() * 3.8);
        }

        planeHeight = 0.28 + rng() * 0.14;
        baseRotX = -0.34 + (rng() - 0.5) * 0.2;
        baseRotY = (rng() - 0.5) * 0.14;
        baseRotZ = (rng() - 0.5) * 0.04;
        baseOpacity = 0.54 + rng() * 0.2;
        speed = 2.7 + rng() * 2.0;
      }

      const scaleX = planeHeight * aspect;
      const scaleY = planeHeight;
      mesh.scale.set(scaleX, scaleY, 1);
      mesh.position.set(baseX, baseY, baseZ);
      mesh.rotation.set(baseRotX, baseRotY, baseRotZ);

      this.group.add(mesh);
      this.items.push({
        mesh,
        material: mat,
        zone,
        axis,
        direction,
        baseX,
        baseY,
        baseZ,
        baseScaleX: scaleX,
        baseScaleY: scaleY,
        speed,
        bobAmp: 0.06 + rng() * 0.11,
        bobFreq: 0.85 + rng() * 1.0,
        bobPhase: rng() * Math.PI * 2,
        baseRotX,
        baseRotY,
        baseRotZ,
        baseOpacity,
        wrapSpan,
      });
    }
  }

  public update(timeline: TimelineState): void {
    // Strictly visible only during the 'opening' stage; hidden in flyIn, closedReady, openInteractive & closing
    if (timeline.phase !== 'opening') {
      this.group.visible = false;
      this.streamDistance = 0;
      this.lastStageTime = -1;
      return;
    }

    const st = timeline.stageTime;
    const dissolveStart = TIMING.revealStart - 0.55;
    const dissolveEnd = TIMING.revealStart + 0.7;

    if (this.lastStageTime < 0 || st < this.lastStageTime) {
      this.streamDistance = 0;
      this.lastStageTime = st;
    }

    const dt = Math.min(0.1, Math.max(0, st - this.lastStageTime));
    this.lastStageTime = st;

    const fadeIn = easeOutCubic((st - 0.15) / 0.65);
    const fadeOut =
      1 - easeOutCubic((st - dissolveStart) / (dissolveEnd - dissolveStart));
    const envelope = clamp01(fadeIn * fadeOut);

    if (envelope <= 0.002) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;

    const flowRate = 0.25 + timeline.sweepVelocity * 2.95;
    this.streamDistance += dt * flowRate;

    const stretchX = 1.0 + timeline.sweepVelocity * 0.2;
    const bankZ = -timeline.sweepVelocity * 0.068;

    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      const halfSpan = item.wrapSpan * 0.5;

      let x = item.baseX;
      let z = item.baseZ;
      let edgeFade = 1.0;

      if (item.axis === 'x') {
        x = item.baseX + item.direction * this.streamDistance * item.speed;
        x =
          ((((x + halfSpan) % item.wrapSpan) + item.wrapSpan) % item.wrapSpan) -
          halfSpan;
        edgeFade = 1.0 - clamp01((Math.abs(x) - (halfSpan - 3.6)) / 3.6);
      } else {
        z =
          item.baseZ + item.direction * this.streamDistance * item.speed * 0.72;
        z =
          ((((z + halfSpan) % item.wrapSpan) + item.wrapSpan) % item.wrapSpan) -
          halfSpan;
        edgeFade = 1.0 - clamp01((Math.abs(z) - (halfSpan - 2.6)) / 2.6);
      }

      const y =
        item.baseY +
        Math.sin(st * item.bobFreq + item.bobPhase) * item.bobAmp;

      item.mesh.position.set(x, y, z);
      item.mesh.scale.set(
        item.axis === 'x' ? item.baseScaleX * stretchX : item.baseScaleX,
        item.baseScaleY,
        1,
      );
      item.mesh.rotation.set(
        item.baseRotX,
        item.baseRotY,
        item.baseRotZ + (item.axis === 'x' ? bankZ : 0),
      );

      const velBright =
        item.zone === 'under'
          ? 0.58 + 0.42 * Math.max(0.28, timeline.sweepVelocity)
          : 0.46 + 0.54 * Math.max(0.25, timeline.sweepVelocity);
      item.material.opacity = item.baseOpacity * envelope * edgeFade * velBright;
    }
  }

  public dispose(): void {
    this.sharedPlaneGeo.dispose();
    for (const item of this.items) {
      item.material.dispose();
    }
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
  }
}
