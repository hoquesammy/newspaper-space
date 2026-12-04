import * as THREE from 'three';
import {
  PAGE_HEIGHT,
  PAGE_WIDTH,
  PAPER_COLORS,
  PAPER_REST_Y,
  TABLE_TOP_Y,
} from '../config/theme';
import {
  clamp01,
  easeInOutCubic,
  easeOutCubic,
  easeOutQuart,
} from '../config/timing';
import { createMotionTrailMaterial } from '../shaders/motionTrail.glsl';
import {
  CINEMATIC_LIGHTING,
  createSpreadPageMaterial,
  createTurningPageDepthMaterial,
  createTurningPageMaterial,
} from '../shaders/pageCurl.glsl';
import type { NewspaperPrintAssets } from '../textures/newspaperCanvas';
import type { PaperTextureSet } from '../textures/paperTexture';
import type {
  NewspaperEdition,
  NormalizedRect,
  PageSide,
  TimelineState,
} from '../types';

export interface NewspaperRigOptions {
  edition: NewspaperEdition;
  paperTextures: PaperTextureSet;
  printAssets: NewspaperPrintAssets;
}

export interface ActiveSectionHighlight {
  page: PageSide;
  rect: NormalizedRect;
}

export interface LampPositionPair {
  lamp1: THREE.Vector3;
  lamp2: THREE.Vector3;
}

interface ScheduledLeafTurn {
  index: number;
  startTime: number;
  endTime: number;
  curlStrength: number;
  cornerLead: number;
  frontTexIndex: number;
  backTexIndex: number;
  isFinalLeaf: boolean;
}

interface TurningPoolSlot {
  leafMesh: THREE.Mesh;
  leafMat: THREE.ShaderMaterial;
  depthMat: THREE.ShaderMaterial;
  trailMesh: THREE.Mesh;
  trailMat: THREE.ShaderMaterial;
}

const POOL_SIZE = 5;
const TOTAL_SWEEP_LEAVES = 5;
const STACK_MAX_THICKNESS = 0.015;
const FOCUS_WAVE_DURATION = 0.68;
const ACTIVE_SHEEN_DURATION = 0.95;

/**
 * Builds the 64x48 subdivided page mesh hinged at local x = 0 (spine)
 * extending along local x in [0, PAGE_WIDTH] and z in [-PAGE_HEIGHT/2, +PAGE_HEIGHT/2].
 */
function createHingedLeafGeometry(segX = 64, segZ = 48): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(PAGE_WIDTH, PAGE_HEIGHT, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(PAGE_WIDTH * 0.5, 0, 0);
  return geo;
}

/**
 * Builds a subtly sculpted resting broadsheet half-page mesh whose surface dips
 * gracefully into the center fold valley at X = 0, rises gently to a soft crown
 * across the inner third, and settles smoothly toward the outer margin.
 */
function createSculptedSpreadHalfGeometry(
  side: PageSide,
  segX = 48,
  segZ = 32,
): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(PAGE_WIDTH, PAGE_HEIGHT, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(side === 'left' ? -PAGE_WIDTH * 0.5 : PAGE_WIDTH * 0.5, 0, 0);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const d = clamp01(Math.abs(x) / PAGE_WIDTH);
    const zNorm = z / (PAGE_HEIGHT * 0.5);

    // Physical broadsheet swell: snug crease valley at spine, graceful gentle arch crown
    const archCrown = 0.052 * Math.sin(Math.pow(d, 0.72) * Math.PI * 0.9);
    // Subtle organic paper relaxation along top/bottom edge
    const edgeRipple = 0.004 * Math.sin(zNorm * Math.PI * 1.5 + d * 2.2) * d;
    const y = PAPER_REST_Y + 0.002 + archCrown + edgeRipple;
    pos.setY(i, y);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a fine horizontal stratified white-newsprint edge texture for the
 * slim stacked paper edges tucked subtly beneath the broadsheet.
 */
function createPaperStackEdgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = PAPER_COLORS.agedEdge;
    ctx.fillRect(0, 0, 64, 128);
    for (let y = 0; y < 128; y += 3) {
      const shade = y % 6 === 0 ? '#d8d4ca' : '#f1efe8';
      ctx.fillStyle = shade;
      ctx.fillRect(0, y, 64, 1.5);
      ctx.fillStyle = 'rgba(42, 36, 28, 0.24)';
      ctx.fillRect(0, y + 1.5, 64, 1.0);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the 5-leaf curved page-turn schedule directly against `timeline.stageTime`
 * inside the `'opening'` stage:
 * - startOffsets = [0.22, 0.72, 1.26, 1.88, 2.55]
 * - durations    = [0.85, 0.82, 0.86, 0.98, 1.22]
 * Final hero leaf settles cleanly at 3.77s, right before TIMING.revealStart = 3.8s!
 */
function buildOpeningSweepSchedule(sweepTextureCount: number): ScheduledLeafTurn[] {
  const safeCount = Math.max(1, sweepTextureCount);
  const turns: ScheduledLeafTurn[] = [];

  const startOffsets = [0.22, 0.72, 1.26, 1.88, 2.55];
  const durations = [0.85, 0.82, 0.86, 0.98, 1.22];

  for (let i = 0; i < TOTAL_SWEEP_LEAVES; i++) {
    const startTime = startOffsets[i];
    const endTime = startTime + durations[i];
    const isFinalLeaf = i === TOTAL_SWEEP_LEAVES - 1;
    const wave = Math.sin(i * 1.9 + 0.4);
    const curlStrength = isFinalLeaf ? 1.16 : 0.96 + 0.18 * (0.5 + 0.5 * wave);
    const cornerLead = isFinalLeaf
      ? 0.088
      : (i % 2 === 0 ? 1 : -0.7) * (0.072 + 0.02 * Math.abs(wave));

    turns.push({
      index: i,
      startTime,
      endTime,
      curlStrength,
      cornerLead,
      frontTexIndex: i % safeCount,
      backTexIndex: (i + 2) % safeCount,
      isFinalLeaf,
    });
  }

  return turns;
}

/**
 * Full-size 3D Historical Newspaper Rig supporting the 5-stage presenter lifecycle:
 * - `flyIn` (Shot 1): kinetic glider fly-in across twin overhead lamp beams with fanned leaves
 * - `closedReady` (Shot 2): poised centered front cover with breathing float & post-cut golden shimmer
 * - `opening`: cover open + 5 crisp curved page turns + sequential magic ink reveal
 * - `openInteractive`: sculpted spread with target-directed per-section clarity, focus wave & corner brackets
 * - `closing`: smooth reverse right-over-left fold back to closed front cover
 */
export class NewspaperRig {
  public readonly group: THREE.Group;

  private readonly rigPivot: THREE.Group;

  private readonly rightStackMesh: THREE.Mesh;
  private readonly leftStackMesh: THREE.Mesh;
  private readonly spineCordMesh: THREE.Mesh;
  private readonly flyUnderLeafA: THREE.Mesh;
  private readonly flyUnderLeafAMat: THREE.ShaderMaterial;
  private readonly flyUnderLeafB: THREE.Mesh;
  private readonly flyUnderLeafBMat: THREE.ShaderMaterial;

  private readonly sweepBaseLeftMesh: THREE.Mesh;
  private readonly sweepBaseLeftMat: THREE.ShaderMaterial;
  private readonly sweepBaseRightMesh: THREE.Mesh;
  private readonly sweepBaseRightMat: THREE.ShaderMaterial;

  private readonly leftSpreadMesh: THREE.Mesh;
  private readonly leftSpreadMat: THREE.ShaderMaterial;
  private readonly rightSpreadMesh: THREE.Mesh;
  private readonly rightSpreadMat: THREE.ShaderMaterial;

  private readonly coverLeafMesh: THREE.Mesh;
  private readonly coverLeafMat: THREE.ShaderMaterial;
  private readonly coverDepthMat: THREE.ShaderMaterial;

  private readonly turningPool: TurningPoolSlot[] = [];
  private readonly schedule: ScheduledLeafTurn[];

  private readonly paperTextures: PaperTextureSet;
  private readonly printAssets: NewspaperPrintAssets;
  private readonly leftSectionIndices: number[] = [];
  private readonly rightSectionIndices: number[] = [];
  private readonly leftSectionRects: THREE.Vector4[] = [];
  private readonly rightSectionRects: THREE.Vector4[] = [];

  // Shared live lamp vectors referenced by every shader material in this rig
  private readonly sharedLamp1Pos: THREE.Vector3;
  private readonly sharedLamp2Pos: THREE.Vector3;

  // Per-section focus-crystallize wave & golden sheen animation tracking
  private readonly prevClarities: number[] = [0, 0, 0, 0, 0, 0];
  private readonly focusWaves: number[] = [0, 0, 0, 0, 0, 0];
  private lastClock = -1;
  private lastActiveKey = '';
  private activeSheenProgress = -1;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];

  constructor(options: NewspaperRigOptions) {
    this.paperTextures = options.paperTextures;
    this.printAssets = options.printAssets;

    this.sharedLamp1Pos = CINEMATIC_LIGHTING.lamp1Position.clone();
    this.sharedLamp2Pos = CINEMATIC_LIGHTING.lamp2Position.clone();
    const sharedLamps = {
      lamp1Pos: this.sharedLamp1Pos,
      lamp2Pos: this.sharedLamp2Pos,
    };

    this.group = new THREE.Group();
    this.group.name = 'NewspaperRig';

    // 1. Inner Newspaper Rig Pivot (translates X from -PAGE_WIDTH/2 to 0 as cover opens)
    this.rigPivot = new THREE.Group();
    this.rigPivot.position.set(-PAGE_WIDTH * 0.5, 0, 0);
    this.group.add(this.rigPivot);

    // 2. Paper-Thin Inset Newsprint Stack Backing (crisp white stock lit warm by twin lamps)
    const stackEdgeTex = createPaperStackEdgeTexture();
    this.ownedTextures.push(stackEdgeTex);

    const stackEdgeMat = new THREE.MeshStandardMaterial({
      map: stackEdgeTex,
      color: new THREE.Color(PAPER_COLORS.warmTint),
      roughness: 0.92,
      metalness: 0.0,
    });
    const stackTopMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(PAPER_COLORS.agedEdge),
      roughness: 0.94,
      metalness: 0.0,
    });
    this.materials.push(stackEdgeMat, stackTopMat);

    const stackMaterials = [
      stackEdgeMat,
      stackEdgeMat,
      stackTopMat,
      stackTopMat,
      stackEdgeMat,
      stackEdgeMat,
    ];

    const stackGeo = new THREE.BoxGeometry(
      PAGE_WIDTH - 0.14,
      STACK_MAX_THICKNESS,
      PAGE_HEIGHT - 0.14,
    );
    this.geometries.push(stackGeo);

    this.rightStackMesh = new THREE.Mesh(stackGeo, stackMaterials);
    this.rightStackMesh.position.set(
      PAGE_WIDTH * 0.5 - 0.04,
      TABLE_TOP_Y + STACK_MAX_THICKNESS * 0.5,
      0,
    );
    this.rightStackMesh.castShadow = true;
    this.rightStackMesh.receiveShadow = true;
    this.rigPivot.add(this.rightStackMesh);

    this.leftStackMesh = new THREE.Mesh(stackGeo, stackMaterials);
    this.leftStackMesh.position.set(
      -PAGE_WIDTH * 0.5 + 0.04,
      TABLE_TOP_Y + STACK_MAX_THICKNESS * 0.5,
      0,
    );
    this.leftStackMesh.castShadow = true;
    this.leftStackMesh.receiveShadow = true;
    this.leftStackMesh.visible = false;
    this.rigPivot.add(this.leftStackMesh);

    // 3. Subtle folded spine crease ridge along X = 0
    const spineGeo = new THREE.CylinderGeometry(
      0.01,
      0.01,
      PAGE_HEIGHT - 0.02,
      10,
    );
    spineGeo.rotateX(Math.PI / 2);
    this.geometries.push(spineGeo);
    const spineMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(PAPER_COLORS.gutterShadow),
      roughness: 0.95,
    });
    this.materials.push(spineMat);
    this.spineCordMesh = new THREE.Mesh(spineGeo, spineMat);
    this.spineCordMesh.position.set(0, PAPER_REST_Y + 0.004, 0);
    this.rigPivot.add(this.spineCordMesh);

    // 4. Sculpted Resting Final Spread (Left + Right Pages)
    options.edition.sections.forEach((sec, idx) => {
      const vec = new THREE.Vector4(
        sec.rect.u,
        sec.rect.v,
        sec.rect.w,
        sec.rect.h,
      );
      if (sec.page === 'left' && this.leftSectionRects.length < 3) {
        this.leftSectionRects.push(vec);
        this.leftSectionIndices.push(idx);
      } else if (sec.page === 'right' && this.rightSectionRects.length < 3) {
        this.rightSectionRects.push(vec);
        this.rightSectionIndices.push(idx);
      }
    });

    const sculptedLeftGeo = createSculptedSpreadHalfGeometry('left');
    const sculptedRightGeo = createSculptedSpreadHalfGeometry('right');
    this.geometries.push(sculptedLeftGeo, sculptedRightGeo);

    this.leftSpreadMat = createSpreadPageMaterial({
      basePaperMap: this.paperTextures.leftBaseMap,
      printMap: this.printAssets.leftPrintMap,
      bodyMaskMap: this.printAssets.leftBodyMaskMap,
      bumpMap: this.paperTextures.bumpMap,
      pageSide: 'left',
      mastheadCutV: 0.22,
      sectionRects: this.leftSectionRects,
      sharedLamps,
    });
    this.rightSpreadMat = createSpreadPageMaterial({
      basePaperMap: this.paperTextures.rightBaseMap,
      printMap: this.printAssets.rightPrintMap,
      bodyMaskMap: this.printAssets.rightBodyMaskMap,
      bumpMap: this.paperTextures.bumpMap,
      pageSide: 'right',
      mastheadCutV: 0.14,
      sectionRects: this.rightSectionRects,
      sharedLamps,
    });
    this.materials.push(this.leftSpreadMat, this.rightSpreadMat);

    this.leftSpreadMesh = new THREE.Mesh(sculptedLeftGeo, this.leftSpreadMat);
    this.leftSpreadMesh.name = 'LeftSpreadPage';
    this.leftSpreadMesh.visible = false;
    this.rigPivot.add(this.leftSpreadMesh);

    this.rightSpreadMesh = new THREE.Mesh(sculptedRightGeo, this.rightSpreadMat);
    this.rightSpreadMesh.name = 'RightSpreadPage';
    this.rightSpreadMesh.visible = false;
    this.rigPivot.add(this.rightSpreadMesh);

    // 5. Underlying Sweep Base Pages (visible beneath the 5-leaf flipping cascade)
    const fallbackSweepMap =
      this.printAssets.sweepPageMaps[0] ?? this.printAssets.backCoverMap;
    const fullPageRect = [new THREE.Vector4(0, 0, 1, 1)];

    this.sweepBaseLeftMat = createSpreadPageMaterial({
      basePaperMap: this.paperTextures.leftBaseMap,
      printMap: fallbackSweepMap,
      bodyMaskMap: this.printAssets.leftBodyMaskMap,
      bumpMap: this.paperTextures.bumpMap,
      pageSide: 'left',
      mastheadCutV: 1.0,
      sectionRects: fullPageRect,
      sharedLamps,
    });
    this.sweepBaseLeftMat.uniforms.uMastheadReveal.value = 1.0;
    this.sweepBaseLeftMat.uniforms.uSectionClarity.value = [1.0, 1.0, 1.0];
    this.sweepBaseLeftMat.uniforms.uSectionFocusWave.value = [1.0, 1.0, 1.0];

    this.sweepBaseRightMat = createSpreadPageMaterial({
      basePaperMap: this.paperTextures.rightBaseMap,
      printMap: this.printAssets.sweepPageMaps[1] ?? fallbackSweepMap,
      bodyMaskMap: this.printAssets.rightBodyMaskMap,
      bumpMap: this.paperTextures.bumpMap,
      pageSide: 'right',
      mastheadCutV: 1.0,
      sectionRects: fullPageRect,
      sharedLamps,
    });
    this.sweepBaseRightMat.uniforms.uMastheadReveal.value = 1.0;
    this.sweepBaseRightMat.uniforms.uSectionClarity.value = [1.0, 1.0, 1.0];
    this.sweepBaseRightMat.uniforms.uSectionFocusWave.value = [1.0, 1.0, 1.0];
    this.materials.push(this.sweepBaseLeftMat, this.sweepBaseRightMat);

    this.sweepBaseLeftMesh = new THREE.Mesh(
      sculptedLeftGeo,
      this.sweepBaseLeftMat,
    );
    this.sweepBaseLeftMesh.visible = false;
    this.rigPivot.add(this.sweepBaseLeftMesh);

    this.sweepBaseRightMesh = new THREE.Mesh(
      sculptedRightGeo,
      this.sweepBaseRightMat,
    );
    this.sweepBaseRightMesh.visible = false;
    this.rigPivot.add(this.sweepBaseRightMesh);

    // 6. Front Cover Turning Leaf (flies in closed, holds in Shot 2, lifts open 0->1, folds closed 1->0)
    const leafGeo = createHingedLeafGeometry(64, 48);
    const trailGeo = createHingedLeafGeometry(28, 16);
    this.geometries.push(leafGeo, trailGeo);

    this.coverLeafMat = createTurningPageMaterial({
      frontMap: this.printAssets.frontCoverMap,
      backMap: fallbackSweepMap,
      bumpMap: this.paperTextures.bumpMap,
      curlStrength: 1.12,
      cornerLead: 0.095,
      transparent: true,
      sharedLamps,
    });
    this.coverDepthMat = createTurningPageDepthMaterial(this.coverLeafMat);
    this.materials.push(this.coverLeafMat, this.coverDepthMat);

    this.coverLeafMesh = new THREE.Mesh(leafGeo, this.coverLeafMat);
    this.coverLeafMesh.customDepthMaterial = this.coverDepthMat;
    this.coverLeafMesh.castShadow = true;
    this.coverLeafMesh.frustumCulled = false;
    this.coverLeafMesh.position.set(
      0,
      TABLE_TOP_Y + STACK_MAX_THICKNESS + 0.004,
      0,
    );
    this.rigPivot.add(this.coverLeafMesh);

    // 6b. Two delicately fanned trailing inner broadsheet sheets visible while closed / flying in
    this.flyUnderLeafAMat = createTurningPageMaterial({
      frontMap: this.printAssets.sweepPageMaps[1] ?? fallbackSweepMap,
      backMap: this.printAssets.backCoverMap,
      bumpMap: this.paperTextures.bumpMap,
      curlStrength: 0.9,
      cornerLead: 0.04,
      restArchScale: 0.0,
      sharedLamps,
    });
    this.flyUnderLeafBMat = createTurningPageMaterial({
      frontMap: this.printAssets.sweepPageMaps[2] ?? fallbackSweepMap,
      backMap: this.printAssets.backCoverMap,
      bumpMap: this.paperTextures.bumpMap,
      curlStrength: 0.9,
      cornerLead: 0.04,
      restArchScale: 0.0,
      sharedLamps,
    });
    this.materials.push(this.flyUnderLeafAMat, this.flyUnderLeafBMat);

    this.flyUnderLeafA = new THREE.Mesh(leafGeo, this.flyUnderLeafAMat);
    this.flyUnderLeafA.frustumCulled = false;
    this.flyUnderLeafA.position.set(
      0.02,
      TABLE_TOP_Y + STACK_MAX_THICKNESS - 0.004,
      0.01,
    );
    this.rigPivot.add(this.flyUnderLeafA);

    this.flyUnderLeafB = new THREE.Mesh(leafGeo, this.flyUnderLeafBMat);
    this.flyUnderLeafB.frustumCulled = false;
    this.flyUnderLeafB.position.set(0.04, TABLE_TOP_Y + 0.002, -0.01);
    this.rigPivot.add(this.flyUnderLeafB);

    // 7. Pool of 5 Overlapping Turning Leaves + Paired Motion-Blur Ghost Trails
    this.schedule = buildOpeningSweepSchedule(
      this.printAssets.sweepPageMaps.length,
    );

    for (let i = 0; i < POOL_SIZE; i++) {
      const leafMat = createTurningPageMaterial({
        frontMap: fallbackSweepMap,
        backMap: fallbackSweepMap,
        bumpMap: this.paperTextures.bumpMap,
        curlStrength: 1.0,
        cornerLead: 0.075,
        sharedLamps,
      });
      const depthMat = createTurningPageDepthMaterial(leafMat);
      const leafMesh = new THREE.Mesh(leafGeo, leafMat);
      leafMesh.customDepthMaterial = depthMat;
      leafMesh.castShadow = true;
      leafMesh.frustumCulled = false;
      leafMesh.visible = false;
      this.rigPivot.add(leafMesh);

      const trailMat = createMotionTrailMaterial({
        curlStrength: 1.0,
        trailSpan: 0.24,
      });
      const trailMesh = new THREE.Mesh(trailGeo, trailMat);
      trailMesh.frustumCulled = false;
      trailMesh.visible = false;
      trailMesh.renderOrder = 6 + i;
      this.rigPivot.add(trailMesh);

      this.materials.push(leafMat, depthMat, trailMat);
      this.turningPool.push({
        leafMesh,
        leafMat,
        depthMat,
        trailMesh,
        trailMat,
      });
    }
  }

  private findPageActiveIndex(
    page: PageSide,
    activeSectionRect?: ActiveSectionHighlight | null,
  ): number {
    if (!activeSectionRect || activeSectionRect.page !== page) return -1;
    const rects =
      page === 'left' ? this.leftSectionRects : this.rightSectionRects;
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (
        Math.abs(r.x - activeSectionRect.rect.u) < 0.003 &&
        Math.abs(r.y - activeSectionRect.rect.v) < 0.003
      ) {
        return i;
      }
    }
    return -1;
  }

  public update(
    timeline: TimelineState,
    sectionClarities: number[],
    activeSectionRect?: ActiveSectionHighlight | null,
    lampPositions?: LampPositionPair,
  ): void {
    // Sync live overhead twin-lamp positions into all shader materials in one copy
    if (lampPositions) {
      this.sharedLamp1Pos.copy(lampPositions.lamp1);
      this.sharedLamp2Pos.copy(lampPositions.lamp2);
    }

    const t = timeline.time;
    const st = timeline.stageTime;
    const phase = timeline.phase;

    // Frame delta for focus-crystallize waves & golden sheen sweep
    const dt =
      this.lastClock < 0 || t < this.lastClock
        ? 0.016
        : Math.min(0.1, Math.max(0, t - this.lastClock));
    this.lastClock = t;

    const sweepMaps = this.printAssets.sweepPageMaps;
    const fallbackMap = sweepMaps[0] ?? this.printAssets.backCoverMap;

    // --- 1. Stage-Driven Pose, Aerodynamic Glider Arc, Breathing Float & Reverse Fold ---
    let flyX = 0;
    let flyY = 0;
    let flyZ = 0;
    let tiltX = 0;
    let tiltY = 0;
    let tiltZ = 0;
    let dropFlex = 0;
    let fanSpread = 0;
    let coverSheen = -1.0;

    if (phase === 'flyIn') {
      const u = clamp01(timeline.flyInProgress);
      const easePos = easeOutQuart(u);
      const easeSettle = easeInOutCubic(u);
      const airArc = Math.sin(u * Math.PI);
      const rem = 1 - easePos;

      // Sleek dramatic kinetic glider fly-in across the twin warm overhead lamp beams
      flyX = -6.6 * rem + Math.sin(u * Math.PI) * 1.15;
      flyY =
        4.6 * Math.pow(1 - u, 2.1) +
        Math.sin(u * Math.PI * 1.35) * 0.45 * (1 - u);
      flyZ = -5.2 * rem - Math.sin(u * Math.PI) * 0.65;

      // Expressive aerodynamic roll/pitch/yaw as the folded paper banks and levels out
      tiltZ = 0.44 * Math.pow(1 - easeSettle, 1.35) - 0.14 * airArc;
      tiltX = -0.34 * Math.pow(1 - easeSettle, 1.25) + 0.08 * airArc;
      tiltY = 0.48 * Math.pow(1 - easeSettle, 1.4);

      dropFlex = 0.065 + 0.85 * Math.sin(Math.pow(u, 0.82) * Math.PI);
      fanSpread = 0.1 + 0.85 * Math.sin(Math.pow(u, 0.85) * Math.PI);
    } else if (phase === 'closedReady') {
      // Seamless continuation from flyIn landing -> gentle breathing float ramps in from 0
      const breath = clamp01(st / 0.7);
      const smoothBreath = breath * breath * (3 - 2 * breath);
      flyY = Math.sin(st * 1.8) * 0.035 * smoothBreath;
      tiltZ = Math.sin(st * 1.15) * 0.011 * smoothBreath;
      tiltX = (Math.cos(st * 0.95) - 1.0) * 0.008 * smoothBreath;
      tiltY = Math.sin(st * 0.72) * 0.007 * smoothBreath;
      dropFlex = 0.065;
      fanSpread = 0.1;

      // Gentle golden lamp shimmer sweeping once right after smooth landing
      if (st >= 0.08 && st <= 1.18) {
        coverSheen = clamp01((st - 0.08) / 1.1);
      }
    } else if (phase === 'opening') {
      // Smoothly damp out breathing poise as the cover opens & spread expands
      const settleDamp = 1 - easeOutCubic(clamp01(st / 0.45));
      flyY = Math.sin(t * 1.35) * 0.018 * (1 - settleDamp);
      dropFlex = 0.065 * settleDamp;
      fanSpread = 0.1 * settleDamp;
    } else if (phase === 'openInteractive') {
      // Sculpted open broadsheet with refined micro-breathing float
      flyY = Math.sin(t * 1.35) * 0.018;
    } else if (phase === 'closing') {
      // Smooth reverse fold back into closedReady poise
      const closeP = clamp01(timeline.closeProgress);
      const openWeight = 1 - easeInOutCubic(closeP);
      flyY = Math.sin(t * 1.35) * 0.018 * openWeight;
      dropFlex = 0.065 * clamp01((closeP - 0.82) / 0.18);
      fanSpread = 0.1 * clamp01((closeP - 0.85) / 0.15);
    }

    // --- 2. Horizontal Centering Glide (Closed -PAGE_WIDTH/2 <-> Open 0) ---
    const openP = clamp01(timeline.openCoverProgress);
    const pivotX = -PAGE_WIDTH * 0.5 * (1 - openP) + flyX;
    this.rigPivot.position.set(pivotX, flyY, flyZ);
    this.rigPivot.rotation.set(tiltX, tiltY, tiltZ);

    // --- 3. Physical Paper Stack Thickness Transfer (Right <-> Left) ---
    const transferRatio =
      phase === 'closing'
        ? clamp01(openP)
        : clamp01(
            openP * 0.15 +
              timeline.sweepProgress * 0.72 +
              timeline.settleProgress * 0.13,
          );
    const rightScaleY = Math.max(0.35, 1.0 - 0.58 * transferRatio);
    const leftScaleY = Math.max(0.08, 0.08 + 0.54 * transferRatio);

    const isClosing = phase === 'closing';
    const showStacks =
      phase !== 'flyIn' || timeline.flyInProgress >= 0.86;
    this.rightStackMesh.visible = showStacks && (!isClosing || openP < 0.12);
    this.rightStackMesh.scale.y = rightScaleY;
    this.rightStackMesh.position.y =
      TABLE_TOP_Y + STACK_MAX_THICKNESS * rightScaleY * 0.5;

    // Never leave the left stack box behind while folding the newspaper closed!
    this.leftStackMesh.visible = showStacks && !isClosing && openP > 0.05;
    this.leftStackMesh.scale.y = leftScaleY;
    this.leftStackMesh.position.y =
      TABLE_TOP_Y + STACK_MAX_THICKNESS * leftScaleY * 0.5;

    this.spineCordMesh.visible = !isClosing && openP > 0.08;

    // --- 4. Fanned Trailing Inner Broadsheet Leaves (Closed / Fly-In / End of Close) ---
    const showFannedLeaves =
      phase === 'flyIn' ||
      phase === 'closedReady' ||
      (phase === 'opening' && openP < 0.06) ||
      (phase === 'closing' && openP < 0.06);

    this.flyUnderLeafA.visible = showFannedLeaves;
    this.flyUnderLeafB.visible = showFannedLeaves;
    if (showFannedLeaves) {
      this.flyUnderLeafA.position.set(
        0.02 + fanSpread * 0.07,
        TABLE_TOP_Y + STACK_MAX_THICKNESS - 0.008 - fanSpread * 0.045,
        0.015 + fanSpread * 0.03,
      );
      this.flyUnderLeafA.rotation.set(
        0,
        -fanSpread * 0.025,
        -fanSpread * 0.045,
      );
      this.flyUnderLeafAMat.uniforms.uTime.value = t;
      this.flyUnderLeafAMat.uniforms.uDropFlex.value = dropFlex * 0.82;

      this.flyUnderLeafB.position.set(
        0.04 + fanSpread * 0.13,
        TABLE_TOP_Y - 0.004 - fanSpread * 0.095,
        -0.015 - fanSpread * 0.035,
      );
      this.flyUnderLeafB.rotation.set(
        0,
        fanSpread * 0.03,
        -fanSpread * 0.085,
      );
      this.flyUnderLeafBMat.uniforms.uTime.value = t;
      this.flyUnderLeafBMat.uniforms.uDropFlex.value = dropFlex * 0.65;
    }

    // --- 5. Front Cover Turning Leaf ---
    const coverActive =
      phase === 'flyIn' ||
      phase === 'closedReady' ||
      (phase === 'opening' && openP < 0.995) ||
      isClosing;

    this.coverLeafMesh.visible = coverActive;
    if (coverActive) {
      const rightTopY =
        TABLE_TOP_Y + STACK_MAX_THICKNESS * rightScaleY + 0.006;
      const openClearanceY = PAPER_REST_Y + 0.028;
      const archBlend = clamp01(openP / 0.08);
      this.coverLeafMesh.position.y =
        rightTopY * (1 - archBlend) +
        Math.max(rightTopY, openClearanceY) * archBlend;

      // During closing, the underside shows the real printed left page as it lifts cleanly off the spread
      this.coverLeafMat.uniforms.uBackMap.value = isClosing
        ? this.printAssets.leftPrintMap
        : fallbackMap;
      this.coverLeafMat.uniforms.uTurnProgress.value = openP;
      this.coverLeafMat.uniforms.uRestArchScale.value = archBlend;
      this.coverLeafMat.uniforms.uVelocity.value =
        Math.sin(openP * Math.PI) * (isClosing ? 0.3 : 0.48);
      this.coverLeafMat.uniforms.uTime.value = t;
      this.coverLeafMat.uniforms.uDropFlex.value = dropFlex;
      this.coverLeafMat.uniforms.uOpacity.value = 1.0;
      this.coverLeafMat.uniforms.uSheenTime.value = coverSheen;
    }

    // --- 6. Active Sweep Leaves (5-Slot Pool scheduled on opening stageTime) ---
    const finalTurn = this.schedule[this.schedule.length - 1];
    const inOpening = phase === 'opening';
    const finalLeafStarted = inOpening && st >= finalTurn.startTime;
    const finalLeafFinished = inOpening && st >= finalTurn.endTime;

    const activeTurns: Array<{ turn: ScheduledLeafTurn; p: number }> = [];
    let completedCount = 0;

    if (inOpening) {
      for (let i = 0; i < this.schedule.length; i++) {
        const turn = this.schedule[i];
        if (st >= turn.endTime) {
          completedCount++;
        } else if (st >= turn.startTime) {
          const rawP = clamp01(
            (st - turn.startTime) / (turn.endTime - turn.startTime),
          );
          const easedP = turn.isFinalLeaf
            ? easeInOutCubic(rawP)
            : easeOutCubic(rawP * 0.35 + easeInOutCubic(rawP) * 0.65);
          activeTurns.push({ turn, p: easedP });
        }
      }
    }

    let shadowWeightedX = 0;
    let shadowWeightSum = 0;

    for (let slotIdx = 0; slotIdx < POOL_SIZE; slotIdx++) {
      const slot = this.turningPool[slotIdx];
      const entry = activeTurns[slotIdx];

      if (!entry) {
        slot.leafMesh.visible = false;
        slot.trailMesh.visible = false;
        continue;
      }

      const { turn, p } = entry;
      const frontTex = sweepMaps[turn.frontTexIndex] ?? fallbackMap;
      const backTex = turn.isFinalLeaf
        ? this.paperTextures.leftBaseMap
        : (sweepMaps[turn.backTexIndex] ?? fallbackMap);

      // Strict turn-order vertical stratification above sculpted resting spread (zero Z-fighting)
      const turnOrder = slotIdx;
      const settleClearance = turn.isFinalLeaf
        ? 0.018 - 0.014 * clamp01((p - 0.84) / 0.16)
        : 0.018;
      const baseLiftY =
        PAPER_REST_Y + 0.002 + settleClearance + turnOrder * 0.018;

      slot.leafMesh.visible = true;
      slot.leafMesh.position.y = baseLiftY;

      slot.leafMat.uniforms.uFrontMap.value = frontTex;
      slot.leafMat.uniforms.uBackMap.value = backTex;
      slot.leafMat.uniforms.uTurnProgress.value = p;
      slot.leafMat.uniforms.uRestArchScale.value = 1.0;
      slot.leafMat.uniforms.uCurlStrength.value = turn.curlStrength;
      slot.leafMat.uniforms.uCornerLead.value = turn.cornerLead;
      slot.leafMat.uniforms.uVelocity.value = timeline.sweepVelocity;
      slot.leafMat.uniforms.uTime.value = t;
      slot.leafMat.uniforms.uDropFlex.value = 0.0;
      slot.leafMat.uniforms.uSheenTime.value = -1.0;

      const showTrail =
        timeline.sweepVelocity > 0.06 &&
        p > 0.06 &&
        p < 0.94 &&
        !turn.isFinalLeaf;
      slot.trailMesh.visible = showTrail;
      if (showTrail) {
        slot.trailMesh.position.y = baseLiftY + 0.012;
        slot.trailMat.uniforms.uTurnProgress.value = p;
        slot.trailMat.uniforms.uVelocity.value = timeline.sweepVelocity;
        slot.trailMat.uniforms.uCurlStrength.value = turn.curlStrength;
        slot.trailMat.uniforms.uTime.value = t;
      }

      const env = Math.sin(p * Math.PI);
      const leafCenterX = Math.cos(p * Math.PI) * PAGE_WIDTH * 0.45 - 0.25;
      shadowWeightedX += leafCenterX * env;
      shadowWeightSum += env;
    }

    if ((inOpening || isClosing) && openP > 0.02 && openP < 0.98) {
      const coverEnv = Math.sin(openP * Math.PI);
      shadowWeightedX +=
        (Math.cos(openP * Math.PI) * PAGE_WIDTH * 0.42 - 0.2) * coverEnv;
      shadowWeightSum += coverEnv;
    }

    const shadowCenterX =
      shadowWeightSum > 0.01 ? shadowWeightedX / shadowWeightSum : 0;
    const shadowStrength = clamp01(shadowWeightSum * 0.68);

    // --- 7. Underlying Sweep Base vs. Final Sculpted Spread Visibility ---
    const showRightFinal =
      phase === 'openInteractive' ||
      finalLeafStarted ||
      (isClosing && openP > 0.02);
    // During closing, the left page IS the lifting cover leaf (showing leftPrintMap on its back),
    // so leftSpreadMesh hides immediately on close start — leaving clean dark void on the left!
    const showLeftFinal =
      phase === 'openInteractive' || finalLeafFinished;

    this.rightSpreadMesh.visible = showRightFinal;
    this.leftSpreadMesh.visible = showLeftFinal;

    this.sweepBaseRightMesh.visible =
      inOpening && openP > 0.05 && !showRightFinal;
    this.sweepBaseLeftMesh.visible =
      inOpening && openP > 0.22 && !showLeftFinal;

    if (this.sweepBaseRightMesh.visible) {
      const rightIdx = (completedCount + 1) % Math.max(1, sweepMaps.length);
      this.sweepBaseRightMat.uniforms.uPrintMap.value =
        sweepMaps[rightIdx] ?? fallbackMap;
      this.sweepBaseRightMat.uniforms.uTime.value = t;
      this.sweepBaseRightMat.uniforms.uSweepShadow.value.set(
        shadowCenterX,
        shadowStrength,
        2.6,
      );
    }

    if (this.sweepBaseLeftMesh.visible) {
      const leftIdx = (completedCount + 2) % Math.max(1, sweepMaps.length);
      this.sweepBaseLeftMat.uniforms.uPrintMap.value =
        sweepMaps[leftIdx] ?? fallbackMap;
      this.sweepBaseLeftMat.uniforms.uTime.value = t;
      this.sweepBaseLeftMat.uniforms.uSweepShadow.value.set(
        shadowCenterX,
        shadowStrength,
        2.6,
      );
    }

    // --- 8. Target-Directed Per-Section Clarity, Focus-Crystallize Wave & Golden Sheen ---
    const activeKey =
      phase === 'openInteractive' && activeSectionRect
        ? `${activeSectionRect.page}:${activeSectionRect.rect.u.toFixed(3)}:${activeSectionRect.rect.v.toFixed(3)}`
        : '';

    if (activeKey !== this.lastActiveKey) {
      this.lastActiveKey = activeKey;
      if (activeKey !== '') {
        this.activeSheenProgress = 0.0;
      }
    }

    if (this.activeSheenProgress >= 0 && this.activeSheenProgress < 1.0) {
      this.activeSheenProgress = Math.min(
        1.0,
        this.activeSheenProgress + dt / ACTIVE_SHEEN_DURATION,
      );
    }

    // Update per-section focus-crystallize wave clocks (0..5)
    for (let i = 0; i < 6; i++) {
      const rawClarity =
        phase === 'openInteractive' ? clamp01(sectionClarities[i] ?? 0) : 0;
      const prevC = this.prevClarities[i];
      if (rawClarity > 0.04 && prevC <= 0.04) {
        // Freshly activated section: start silky top-to-bottom crystallize wave
        this.focusWaves[i] = 0.0;
      }
      if (rawClarity > 0.02) {
        this.focusWaves[i] = Math.min(
          1.0,
          this.focusWaves[i] + dt / FOCUS_WAVE_DURATION,
        );
      } else {
        this.focusWaves[i] = 0.0;
      }
      this.prevClarities[i] = rawClarity;
    }

    // Determine spread golden sheen (settled at end of opening, or active section change)
    let spreadSheen = -1.0;
    if (inOpening && st >= 5.15 && st <= 5.95) {
      spreadSheen = clamp01((st - 5.15) / 0.8);
    } else if (
      phase === 'openInteractive' &&
      this.activeSheenProgress > 0 &&
      this.activeSheenProgress < 1.0
    ) {
      spreadSheen = this.activeSheenProgress;
    }

    const hasAnyActive =
      phase === 'openInteractive' && activeSectionRect != null ? 1.0 : 0.0;

    // --- 9. Update Left Spread Uniforms ---
    this.leftSpreadMat.uniforms.uMastheadReveal.value = timeline.mastheadReveal;
    this.leftSpreadMat.uniforms.uTime.value = t;
    this.leftSpreadMat.uniforms.uHasAnyActiveSection.value = hasAnyActive;
    this.leftSpreadMat.uniforms.uSheenTime.value = spreadSheen;
    this.leftSpreadMat.uniforms.uActiveSectionIdx.value =
      phase === 'openInteractive'
        ? this.findPageActiveIndex('left', activeSectionRect)
        : -1.0;
    this.leftSpreadMat.uniforms.uSweepShadow.value.set(
      shadowCenterX,
      shadowStrength,
      2.4,
    );

    const leftReveals = this.leftSpreadMat.uniforms.uSectionReveals
      .value as number[];
    const leftClarity = this.leftSpreadMat.uniforms.uSectionClarity
      .value as number[];
    const leftWaves = this.leftSpreadMat.uniforms.uSectionFocusWave
      .value as number[];

    for (let i = 0; i < 3; i++) {
      const secIdx = this.leftSectionIndices[i];
      leftReveals[i] =
        secIdx !== undefined ? (timeline.sectionReveals[secIdx] ?? 0) : 0;
      leftClarity[i] =
        phase === 'openInteractive' && secIdx !== undefined
          ? clamp01(sectionClarities[secIdx] ?? 0)
          : 0;
      leftWaves[i] =
        phase === 'openInteractive' && secIdx !== undefined
          ? this.focusWaves[secIdx]
          : 0;
    }

    const leftActiveVec = this.leftSpreadMat.uniforms.uActiveRect
      .value as THREE.Vector4;
    if (
      phase === 'openInteractive' &&
      activeSectionRect &&
      activeSectionRect.page === 'left'
    ) {
      leftActiveVec.set(
        activeSectionRect.rect.u,
        activeSectionRect.rect.v,
        activeSectionRect.rect.w,
        activeSectionRect.rect.h,
      );
    } else {
      leftActiveVec.set(0, 0, 0, 0);
    }

    // --- 10. Update Right Spread Uniforms ---
    this.rightSpreadMat.uniforms.uMastheadReveal.value =
      timeline.mastheadReveal;
    this.rightSpreadMat.uniforms.uTime.value = t;
    this.rightSpreadMat.uniforms.uHasAnyActiveSection.value = hasAnyActive;
    this.rightSpreadMat.uniforms.uSheenTime.value = spreadSheen;
    this.rightSpreadMat.uniforms.uActiveSectionIdx.value =
      phase === 'openInteractive'
        ? this.findPageActiveIndex('right', activeSectionRect)
        : -1.0;
    this.rightSpreadMat.uniforms.uSweepShadow.value.set(
      shadowCenterX,
      shadowStrength,
      2.4,
    );

    const rightReveals = this.rightSpreadMat.uniforms.uSectionReveals
      .value as number[];
    const rightClarity = this.rightSpreadMat.uniforms.uSectionClarity
      .value as number[];
    const rightWaves = this.rightSpreadMat.uniforms.uSectionFocusWave
      .value as number[];

    for (let i = 0; i < 3; i++) {
      const secIdx = this.rightSectionIndices[i];
      rightReveals[i] =
        secIdx !== undefined ? (timeline.sectionReveals[secIdx] ?? 0) : 0;
      rightClarity[i] =
        phase === 'openInteractive' && secIdx !== undefined
          ? clamp01(sectionClarities[secIdx] ?? 0)
          : 0;
      rightWaves[i] =
        phase === 'openInteractive' && secIdx !== undefined
          ? this.focusWaves[secIdx]
          : 0;
    }

    const rightActiveVec = this.rightSpreadMat.uniforms.uActiveRect
      .value as THREE.Vector4;
    if (
      phase === 'openInteractive' &&
      activeSectionRect &&
      activeSectionRect.page === 'right'
    ) {
      rightActiveVec.set(
        activeSectionRect.rect.u,
        activeSectionRect.rect.v,
        activeSectionRect.rect.w,
        activeSectionRect.rect.h,
      );
    } else {
      rightActiveVec.set(0, 0, 0, 0);
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.ownedTextures) t.dispose();
  }
}
