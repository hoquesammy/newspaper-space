import * as THREE from 'three';
import { PAPER_REST_Y, sectionToFocusTarget } from '../config/theme';
import { clamp01, easeInOutCubic, easeInOutQuart, easeOutCubic } from '../config/timing';
import type { AnimationPhase, NewspaperSection, TimelineState } from '../types';

export interface SpaceCameraOptions {
  fov?: number;
  near?: number;
  far?: number;
}

type FocusChangeCallback = (sectionId: string | null) => void;

// ---------------------------------------------------------------------------
// Two-Shot Camera Choreography Constants
// ---------------------------------------------------------------------------

// Smooth continuous flowing fly-in start pose -> sweeps directly into CLOSED_SHOT2_POS
const SHOT1_START_POS = new THREE.Vector3(-4.8, 2.6, 7.6);
const SHOT1_START_LOOK = new THREE.Vector3(-1.8, 1.4, -1.2);

// Poised authoritative readable angle where the closed front cover lands smoothly
const CLOSED_SHOT2_POS = new THREE.Vector3(0.0, 10.8, 5.0);
const CLOSED_SHOT2_LOOK = new THREE.Vector3(0.0, 0.0, 0.12);

// End of 5-leaf sweep before graceful zoom-out into full open overview
const SWEEP_END_POS = new THREE.Vector3(0.08, 11.45, 5.65);
const SWEEP_END_LOOK = new THREE.Vector3(0.0, -0.08, 0.18);

// Wide open readable overview framing the 8.8 x 7.2 broadsheet spread
const OVERVIEW_POS = new THREE.Vector3(0.0, 12.6, 4.1);
const OVERVIEW_LOOK = new THREE.Vector3(0.0, 0.0, 0.14);

// Spatial free-roam safety bounds
const PAN_X_MIN = -6.5;
const PAN_X_MAX = 6.5;
const PAN_Z_MIN = -5.6;
const PAN_Z_MAX = 5.6;

const MIN_CAMERA_HEIGHT = 2.2;
const MAX_CAMERA_HEIGHT = 17.5;

const MIN_POLAR_ANGLE = THREE.MathUtils.degToRad(6);
const MAX_POLAR_ANGLE = THREE.MathUtils.degToRad(46);
const MAX_AZIMUTH_ANGLE = THREE.MathUtils.degToRad(45);

// Readability factor thresholds (0.0 at overview -> 1.0 when zoomed/focused)
const READABILITY_OVERVIEW_Y = 9.8;
const READABILITY_CRISP_Y = 6.2;

// Manual release thresholds while focused on a section
const FOCUS_RELEASE_HEIGHT = 8.6;
const FOCUS_RELEASE_PAN_DIST = 2.9;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function expDamp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export class SpaceCamera {
  public readonly camera: THREE.PerspectiveCamera;

  private readonly domElement: HTMLElement;
  private readonly focusListeners = new Set<FocusChangeCallback>();

  // Interactive orbital state (current damped vs target)
  private currentTarget = new THREE.Vector3().copy(OVERVIEW_LOOK);
  private desiredTarget = new THREE.Vector3().copy(OVERVIEW_LOOK);

  private currentDistance = 13.25;
  private desiredDistance = 13.25;

  private currentPolar = THREE.MathUtils.degToRad(17.5);
  private desiredPolar = THREE.MathUtils.degToRad(17.5);

  private currentAzimuth = 0;
  private desiredAzimuth = 0;

  // Stage transition & focus bookkeeping
  private lastPhase: AnimationPhase | null = null;
  private interactiveUnlocked = false;
  private activeSectionId: string | null = null;
  private focusedCenter = new THREE.Vector3();
  private focusReadability = 0;

  // Captured transition anchors for seamless stage handoffs (opening & closing)
  private readonly openingStartPos = new THREE.Vector3().copy(CLOSED_SHOT2_POS);
  private readonly openingStartLook = new THREE.Vector3().copy(CLOSED_SHOT2_LOOK);
  private readonly closeStartPos = new THREE.Vector3().copy(OVERVIEW_POS);
  private readonly closeStartLook = new THREE.Vector3().copy(OVERVIEW_LOOK);
  private readonly lastLookAt = new THREE.Vector3().copy(SHOT1_START_LOOK);

  // Pointer interaction state
  private isDragging = false;
  private dragMode: 'pan' | 'orbit' | null = null;
  private activePointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private dragDistanceAccum = 0;

  // Scratch vectors to avoid per-frame allocations
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpLook = new THREE.Vector3();
  private readonly tmpSweepEndPos = new THREE.Vector3();
  private readonly tmpSweepEndLook = new THREE.Vector3();
  private readonly tmpOverviewPos = new THREE.Vector3();
  private readonly tmpClosedPos = new THREE.Vector3();

  constructor(domElement: HTMLElement, options: SpaceCameraOptions = {}) {
    this.domElement = domElement;

    const width = domElement.clientWidth || window.innerWidth || 1280;
    const height = domElement.clientHeight || window.innerHeight || 720;
    const aspect = width / Math.max(1, height);

    this.camera = new THREE.PerspectiveCamera(
      options.fov ?? 38,
      aspect,
      options.near ?? 0.1,
      options.far ?? 120,
    );

    this.camera.position.copy(SHOT1_START_POS);
    this.camera.lookAt(SHOT1_START_LOOK);
    this.lastLookAt.copy(SHOT1_START_LOOK);

    this.syncOrbitalToOverview(true);
    this.bindEvents();
  }

  public update(dt: number, timeline: TimelineState): void {
    const safeDt = Math.min(Math.max(dt, 0.0001), 0.1);
    const phaseChanged = this.lastPhase !== timeline.phase;

    if (phaseChanged) {
      this.handlePhaseTransition(this.lastPhase, timeline.phase);
      this.lastPhase = timeline.phase;
    }

    if (!timeline.isInteractive) {
      if (this.interactiveUnlocked) {
        this.interactiveUnlocked = false;
        this.isDragging = false;
        this.dragMode = null;
        this.activePointerId = null;
        this.domElement.classList.remove('cursor-grab', 'cursor-grabbing');
      }
      this.focusReadability = expDamp(this.focusReadability, 0, 8, safeDt);
      this.updateStageChoreography(timeline);
      return;
    }

    // First frame entering openInteractive mode
    if (!this.interactiveUnlocked) {
      this.interactiveUnlocked = true;
      this.domElement.classList.add('cursor-grab');

      // Seed current orbital state from current camera pose, targeting exact overview
      this.captureCurrentCameraIntoOrbital();
      if (!this.activeSectionId) {
        this.syncOrbitalToOverview(false);
      }
    }

    // Smoothly damp interactive camera parameters
    const posLambda = this.activeSectionId ? 6.5 : 8.5;
    const angleLambda = this.activeSectionId ? 6.5 : 9.0;

    this.currentTarget.x = expDamp(this.currentTarget.x, this.desiredTarget.x, posLambda, safeDt);
    this.currentTarget.y = expDamp(this.currentTarget.y, this.desiredTarget.y, posLambda, safeDt);
    this.currentTarget.z = expDamp(this.currentTarget.z, this.desiredTarget.z, posLambda, safeDt);

    this.currentDistance = expDamp(this.currentDistance, this.desiredDistance, posLambda, safeDt);
    this.currentPolar = expDamp(this.currentPolar, this.desiredPolar, angleLambda, safeDt);
    this.currentAzimuth = expDamp(this.currentAzimuth, this.desiredAzimuth, angleLambda, safeDt);

    this.applyOrbitalToCamera();
    this.lastLookAt.copy(this.currentTarget);

    // Smoothly blend focus readability factor
    const targetFocusRead = this.activeSectionId ? 1.0 : 0.0;
    this.focusReadability = expDamp(this.focusReadability, targetFocusRead, 6.0, safeDt);
  }

  public focusSection(section: NewspaperSection): void {
    const target = sectionToFocusTarget(section);

    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const tanHalfV = Math.tan(vFovRad * 0.5);
    const tanHalfH = tanHalfV * Math.max(0.5, this.camera.aspect);

    // Tight, crisp classroom reading framing with HUD clearance for bottom pull-quote & Next button
    const reqHeightV = (target.worldHeight * 1.24) / (2 * tanHalfV);
    const reqHeightH = (target.worldWidth * 1.15) / (2 * tanHalfH);

    const idealY = THREE.MathUtils.clamp(
      Math.max(reqHeightV, reqHeightH),
      2.35,
      7.6,
    );

    // Slight editorial angle (nearly top-down)
    const zOffset = 0.52;
    const polar = THREE.MathUtils.clamp(
      Math.atan2(zOffset, idealY),
      MIN_POLAR_ANGLE,
      MAX_POLAR_ANGLE,
    );
    const distance = Math.hypot(idealY, zOffset);

    // Nudge lookAt.z slightly downward (+z) so the focused section & Next button clear the bottom HUD
    const targetZ = THREE.MathUtils.clamp(
      target.worldCenter.z + target.worldHeight * 0.05,
      PAN_Z_MIN,
      PAN_Z_MAX,
    );

    this.desiredTarget.set(
      THREE.MathUtils.clamp(target.worldCenter.x, PAN_X_MIN, PAN_X_MAX),
      PAPER_REST_Y,
      targetZ,
    );
    this.desiredPolar = polar;
    this.desiredAzimuth = 0;
    this.desiredDistance = distance;

    this.focusedCenter.set(target.worldCenter.x, PAPER_REST_Y, targetZ);
    this.setActiveSectionId(section.id);
  }

  public exitFocus(): void {
    if (this.activeSectionId !== null) {
      this.setActiveSectionId(null);
    }
    this.syncOrbitalToOverview(false);
  }

  public getActiveSectionId(): string | null {
    return this.activeSectionId;
  }

  public getReadabilityFactor(): number {
    const heightReadability = smoothstep(
      READABILITY_OVERVIEW_Y,
      READABILITY_CRISP_Y,
      this.camera.position.y,
    );
    return clamp01(Math.max(heightReadability, this.focusReadability));
  }

  public resetOverview(): void {
    if (this.activeSectionId !== null) {
      this.setActiveSectionId(null);
    }
    this.syncOrbitalToOverview(false);
  }

  public resetForReplay(): void {
    this.setActiveSectionId(null);
    this.lastPhase = null;
    this.interactiveUnlocked = false;
    this.focusReadability = 0;
    this.isDragging = false;
    this.dragMode = null;
    this.activePointerId = null;
    this.domElement.classList.remove('cursor-grab', 'cursor-grabbing');

    this.camera.position.copy(SHOT1_START_POS);
    this.camera.lookAt(SHOT1_START_LOOK);
    this.lastLookAt.copy(SHOT1_START_LOOK);
    this.syncOrbitalToOverview(true);
  }

  public onFocusChange(cb: FocusChangeCallback): () => void {
    this.focusListeners.add(cb);
    return () => {
      this.focusListeners.delete(cb);
    };
  }

  public resize(width: number, height: number): void {
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    this.camera.aspect = safeW / safeH;
    this.camera.updateProjectionMatrix();

    // If parked in overview without active section, gently re-adapt distance for aspect ratio
    if (this.interactiveUnlocked && !this.activeSectionId && !this.isDragging) {
      const overview = this.getAspectAdjustedPos(OVERVIEW_POS, OVERVIEW_LOOK, this.tmpOverviewPos);
      const offset = overview.clone().sub(OVERVIEW_LOOK);
      const overviewDist = offset.length();
      if (Math.abs(this.desiredDistance - overviewDist) < 1.5) {
        this.desiredDistance = overviewDist;
      }
    }
  }

  public dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.domElement.removeEventListener('wheel', this.handleWheel);
    this.domElement.removeEventListener('dblclick', this.handleDoubleClick);
    this.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.domElement.classList.remove('cursor-grab', 'cursor-grabbing');
    this.focusListeners.clear();
  }

  // ---------------------------------------------------------------------------
  // Stage Transition & Two-Shot Choreography
  // ---------------------------------------------------------------------------

  private handlePhaseTransition(
    prevPhase: AnimationPhase | null,
    nextPhase: AnimationPhase,
  ): void {
    if (nextPhase === 'closedReady') {
      // Seamless continuation from the exact end pose of flyIn (or closing) — zero jump!
      if (prevPhase !== 'flyIn' && prevPhase !== 'closing') {
        const closedPos = this.getAspectAdjustedPos(
          CLOSED_SHOT2_POS,
          CLOSED_SHOT2_LOOK,
          this.tmpClosedPos,
        );
        this.camera.position.copy(closedPos);
        this.camera.lookAt(CLOSED_SHOT2_LOOK);
        this.lastLookAt.copy(CLOSED_SHOT2_LOOK);
      }
      return;
    }

    if (nextPhase === 'opening') {
      if (prevPhase === 'closedReady') {
        this.openingStartPos.copy(this.camera.position);
        this.openingStartLook.copy(this.lastLookAt);
      } else {
        this.getAspectAdjustedPos(CLOSED_SHOT2_POS, CLOSED_SHOT2_LOOK, this.openingStartPos);
        this.openingStartLook.copy(CLOSED_SHOT2_LOOK);
      }
      return;
    }

    if (nextPhase === 'closing') {
      if (this.activeSectionId !== null) {
        this.setActiveSectionId(null);
      }
      this.closeStartPos.copy(this.camera.position);
      this.closeStartLook.copy(this.lastLookAt);
    }
  }

  private updateStageChoreography(timeline: TimelineState): void {
    const overviewPos = this.getAspectAdjustedPos(OVERVIEW_POS, OVERVIEW_LOOK, this.tmpOverviewPos);
    const closedPos = this.getAspectAdjustedPos(
      CLOSED_SHOT2_POS,
      CLOSED_SHOT2_LOOK,
      this.tmpClosedPos,
    );

    if (timeline.phase === 'flyIn') {
      // One continuous flowing crane shot: starts low & sweeping alongside the flying paper,
      // then arcs smoothly upward and settles with zero velocity discontinuity onto closedPos!
      const u = clamp01(timeline.flyInProgress);
      const posBlend = easeInOutCubic(u);
      const lookBlend = easeOutCubic(u);
      const arcSwing = Math.sin(u * Math.PI);
      const lateDamp = 1 - u * u;

      this.tmpPos.lerpVectors(SHOT1_START_POS, closedPos, posBlend);
      this.tmpPos.x += arcSwing * 1.45 * lateDamp;
      this.tmpPos.y -= arcSwing * 1.35 * lateDamp;
      this.tmpPos.z += arcSwing * 1.25 * lateDamp;

      this.tmpLook.lerpVectors(SHOT1_START_LOOK, CLOSED_SHOT2_LOOK, lookBlend);
      this.tmpLook.y += arcSwing * 0.25 * lateDamp;
    } else if (timeline.phase === 'closedReady') {
      // Smooth continuous poise right after landing with gentle breathing ramped in softly
      const st = timeline.stageTime;
      const breathRamp = smoothstep(0, 0.7, st);
      this.tmpPos.set(
        closedPos.x + Math.sin(st * 0.65) * 0.035 * breathRamp,
        closedPos.y + Math.sin(st * 0.85) * 0.04 * breathRamp,
        closedPos.z + (Math.cos(st * 0.55) - 1.0) * 0.03 * breathRamp,
      );
      this.tmpLook.copy(CLOSED_SHOT2_LOOK);
    } else if (timeline.phase === 'opening') {
      // Opening: energetic pull-back & graceful orbit during 5-leaf sweep, then slight zoom-out
      if (timeline.zoomOutProgress <= 0.0001) {
        const s = clamp01(timeline.sweepProgress);
        const envelope = Math.sin(s * Math.PI);
        this.computeOpeningSweepPose(s, envelope, timeline.stageTime, this.tmpPos, this.tmpLook);
      } else {
        this.computeOpeningSweepPose(1, 0, timeline.stageTime, this.tmpSweepEndPos, this.tmpSweepEndLook);
        const zOut = easeInOutQuart(timeline.zoomOutProgress);
        this.tmpPos.lerpVectors(this.tmpSweepEndPos, overviewPos, zOut);
        this.tmpLook.lerpVectors(this.tmpSweepEndLook, OVERVIEW_LOOK, zOut);
      }
    } else if (timeline.phase === 'closing') {
      // Closing: smooth glide from current overview pose back to Shot 2 closed front cover
      const c = easeInOutQuart(timeline.closeProgress);
      this.tmpPos.lerpVectors(this.closeStartPos, closedPos, c);
      this.tmpLook.lerpVectors(this.closeStartLook, CLOSED_SHOT2_LOOK, c);
    } else {
      this.tmpPos.copy(overviewPos);
      this.tmpLook.copy(OVERVIEW_LOOK);
    }

    this.camera.position.copy(this.tmpPos);
    this.camera.lookAt(this.tmpLook);
    this.lastLookAt.copy(this.tmpLook);
  }

  private computeOpeningSweepPose(
    sweepProgress: number,
    envelope: number,
    stageTime: number,
    outPos: THREE.Vector3,
    outLook: THREE.Vector3,
  ): void {
    const blend = easeInOutCubic(sweepProgress);
    const sweepEndPos = this.getAspectAdjustedPos(SWEEP_END_POS, SWEEP_END_LOOK, this.tmpSweepEndPos);

    const baseX = THREE.MathUtils.lerp(this.openingStartPos.x, sweepEndPos.x, blend);
    const baseY = THREE.MathUtils.lerp(this.openingStartPos.y, sweepEndPos.y, blend);
    const baseZ = THREE.MathUtils.lerp(this.openingStartPos.z, sweepEndPos.z, blend);

    // Subtle graceful orbit & pull-back showcasing turning leaves and twin volumetric lamps
    const driftX = -0.62 * Math.sin(sweepProgress * Math.PI * 1.15) * envelope;
    const driftY = 0.45 * envelope + Math.sin(stageTime * 0.9) * 0.04 * envelope;
    const driftZ = 1.15 * envelope;

    outPos.set(baseX + driftX, baseY + driftY, baseZ + driftZ);

    const lookX = THREE.MathUtils.lerp(this.openingStartLook.x, SWEEP_END_LOOK.x, blend) + driftX * 0.08;
    const lookY = THREE.MathUtils.lerp(this.openingStartLook.y, SWEEP_END_LOOK.y, blend) - 0.1 * envelope;
    const lookZ = THREE.MathUtils.lerp(this.openingStartLook.z, SWEEP_END_LOOK.z, blend);
    outLook.set(lookX, lookY, lookZ);
  }

  // ---------------------------------------------------------------------------
  // Orbital Math & Helpers
  // ---------------------------------------------------------------------------

  private getAspectAdjustedPos(
    basePos: THREE.Vector3,
    lookAt: THREE.Vector3,
    out: THREE.Vector3,
  ): THREE.Vector3 {
    out.copy(basePos);
    // On narrower desktop windows (< 16:10), step slightly further back so full spread stays framed
    if (this.camera.aspect < 1.55) {
      const scale = THREE.MathUtils.clamp(1.55 / Math.max(0.75, this.camera.aspect), 1.0, 1.32);
      const dx = basePos.x - lookAt.x;
      const dy = basePos.y - lookAt.y;
      const dz = basePos.z - lookAt.z;
      out.set(lookAt.x + dx * scale, lookAt.y + dy * scale, lookAt.z + dz * scale);
    }
    return out;
  }

  private syncOrbitalToOverview(snapCurrent: boolean): void {
    const overviewPos = this.getAspectAdjustedPos(OVERVIEW_POS, OVERVIEW_LOOK, this.tmpOverviewPos);
    const dx = overviewPos.x - OVERVIEW_LOOK.x;
    const dy = overviewPos.y - OVERVIEW_LOOK.y;
    const dz = overviewPos.z - OVERVIEW_LOOK.z;

    const dist = Math.hypot(dx, dy, dz);
    const polar = Math.acos(THREE.MathUtils.clamp(dy / Math.max(0.0001, dist), -1, 1));
    const azimuth = Math.atan2(dx, dz);

    this.desiredTarget.copy(OVERVIEW_LOOK);
    this.desiredDistance = dist;
    this.desiredPolar = polar;
    this.desiredAzimuth = azimuth;

    if (snapCurrent) {
      this.currentTarget.copy(OVERVIEW_LOOK);
      this.currentDistance = dist;
      this.currentPolar = polar;
      this.currentAzimuth = azimuth;
    }
  }

  private captureCurrentCameraIntoOrbital(): void {
    // Intersect camera viewing ray with y = PAPER_REST_Y plane to get current look target
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    if (Math.abs(dir.y) > 0.05) {
      const t = (PAPER_REST_Y - this.camera.position.y) / dir.y;
      if (t > 0.1 && t < 50) {
        this.currentTarget.copy(this.camera.position).addScaledVector(dir, t);
      } else {
        this.currentTarget.copy(OVERVIEW_LOOK);
      }
    } else {
      this.currentTarget.copy(OVERVIEW_LOOK);
    }

    const offset = this.camera.position.clone().sub(this.currentTarget);
    const dist = Math.max(0.5, offset.length());
    this.currentDistance = dist;
    this.currentPolar = THREE.MathUtils.clamp(
      Math.acos(THREE.MathUtils.clamp(offset.y / dist, -1, 1)),
      MIN_POLAR_ANGLE,
      MAX_POLAR_ANGLE,
    );
    this.currentAzimuth = THREE.MathUtils.clamp(
      Math.atan2(offset.x, offset.z),
      -MAX_AZIMUTH_ANGLE,
      MAX_AZIMUTH_ANGLE,
    );
  }

  private applyOrbitalToCamera(): void {
    const sinPolar = Math.sin(this.currentPolar);
    const cosPolar = Math.cos(this.currentPolar);
    const sinAz = Math.sin(this.currentAzimuth);
    const cosAz = Math.cos(this.currentAzimuth);

    this.camera.position.set(
      this.currentTarget.x + this.currentDistance * sinPolar * sinAz,
      this.currentTarget.y + this.currentDistance * cosPolar,
      this.currentTarget.z + this.currentDistance * sinPolar * cosAz,
    );
    this.camera.lookAt(this.currentTarget);
  }

  private clampDistanceToHeightBounds(distance: number, polar: number): number {
    const cosPolar = Math.max(0.2, Math.cos(polar));
    const minDist = (MIN_CAMERA_HEIGHT - this.desiredTarget.y) / cosPolar;
    const maxDist = (MAX_CAMERA_HEIGHT - this.desiredTarget.y) / cosPolar;
    return THREE.MathUtils.clamp(distance, Math.max(1.8, minDist), maxDist);
  }

  private setActiveSectionId(nextId: string | null): void {
    if (this.activeSectionId === nextId) return;
    this.activeSectionId = nextId;
    for (const cb of this.focusListeners) {
      cb(nextId);
    }
  }

  private checkManualFocusRelease(): void {
    if (!this.activeSectionId) return;

    const desiredHeight = this.desiredTarget.y + this.desiredDistance * Math.cos(this.desiredPolar);
    const panDist = Math.hypot(
      this.desiredTarget.x - this.focusedCenter.x,
      this.desiredTarget.z - this.focusedCenter.z,
    );

    if (desiredHeight >= FOCUS_RELEASE_HEIGHT || panDist >= FOCUS_RELEASE_PAN_DIST) {
      this.setActiveSectionId(null);
    }
  }

  // ---------------------------------------------------------------------------
  // Pointer & Wheel Event Handlers
  // ---------------------------------------------------------------------------

  private bindEvents(): void {
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    this.domElement.addEventListener('wheel', this.handleWheel, { passive: false });
    this.domElement.addEventListener('dblclick', this.handleDoubleClick);
    this.domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (!this.interactiveUnlocked) return;
    if (e.button !== 0 && e.button !== 2) return;

    this.isDragging = true;
    this.activePointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.dragDistanceAccum = 0;

    if (e.button === 2 || (e.button === 0 && e.shiftKey)) {
      this.dragMode = 'orbit';
    } else {
      this.dragMode = 'pan';
    }

    this.domElement.classList.add('cursor-grabbing');
    try {
      this.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture
    }
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDragging || !this.interactiveUnlocked) return;
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;

    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.dragDistanceAccum += Math.hypot(dx, dy);

    const viewportHeight = Math.max(1, this.domElement.clientHeight || window.innerHeight);

    if (this.dragMode === 'pan') {
      const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
      const worldPerPixel = (2 * this.desiredDistance * Math.tan(vFovRad * 0.5)) / viewportHeight;

      const cosAz = Math.cos(this.desiredAzimuth);
      const sinAz = Math.sin(this.desiredAzimuth);

      const panRight = -dx * worldPerPixel;
      const panForward = (-dy * worldPerPixel) / Math.max(0.45, Math.cos(this.desiredPolar));

      this.desiredTarget.x = THREE.MathUtils.clamp(
        this.desiredTarget.x + panRight * cosAz + panForward * sinAz,
        PAN_X_MIN,
        PAN_X_MAX,
      );
      this.desiredTarget.z = THREE.MathUtils.clamp(
        this.desiredTarget.z - panRight * sinAz + panForward * cosAz,
        PAN_Z_MIN,
        PAN_Z_MAX,
      );

      this.checkManualFocusRelease();
    } else if (this.dragMode === 'orbit') {
      const orbitSensitivity = 0.0042;
      this.desiredAzimuth = THREE.MathUtils.clamp(
        this.desiredAzimuth - dx * orbitSensitivity,
        -MAX_AZIMUTH_ANGLE,
        MAX_AZIMUTH_ANGLE,
      );
      this.desiredPolar = THREE.MathUtils.clamp(
        this.desiredPolar - dy * orbitSensitivity,
        MIN_POLAR_ANGLE,
        MAX_POLAR_ANGLE,
      );
      this.desiredDistance = this.clampDistanceToHeightBounds(
        this.desiredDistance,
        this.desiredPolar,
      );
    }
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;

    this.isDragging = false;
    this.dragMode = null;
    this.activePointerId = null;
    this.domElement.classList.remove('cursor-grabbing');
    try {
      if (this.domElement.hasPointerCapture(e.pointerId)) {
        this.domElement.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  private readonly handleWheel = (e: WheelEvent): void => {
    if (!this.interactiveUnlocked) return;
    e.preventDefault();

    let delta = e.deltaY;
    if (e.deltaMode === 1) delta *= 24;
    else if (e.deltaMode === 2) delta *= 240;

    const zoomFactor = Math.exp(delta * 0.00115);
    this.desiredDistance = this.clampDistanceToHeightBounds(
      this.desiredDistance * zoomFactor,
      this.desiredPolar,
    );

    this.checkManualFocusRelease();
  };

  private readonly handleDoubleClick = (): void => {
    if (!this.interactiveUnlocked) return;
    if (this.dragDistanceAccum > 12) return;
    this.resetOverview();
  };

  private readonly handleContextMenu = (e: MouseEvent): void => {
    if (this.interactiveUnlocked) {
      e.preventDefault();
    }
  };
}
