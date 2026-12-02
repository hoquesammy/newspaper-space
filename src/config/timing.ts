import type { OpenSubPhase, PresentationStage, TimelineState } from '../types';

export const TIMING = {
  /** Shot 1: Low-angle kinetic newspaper fly-in before HARD CUT to Shot 2 */
  flyInDuration: 2.2,
  /** Brief subtle editorial gleam right after Shot 1 -> Shot 2 hard cut */
  cutFlashDuration: 0.28,
  /** Inside 'opening': front cover opens cleanly */
  coverOpenDuration: 0.85,
  /** Inside 'opening': 5 crisp curved page turns */
  sweepDuration: 3.1,
  /** Inside 'opening': deceleration & slight zoom-out to wide readable spread */
  settleDuration: 1.3,
  /** Inside 'opening': sequential magic ink reveal start & duration */
  revealStart: 3.8,
  revealDuration: 1.75,
  /** Inside 'opening': 6 red corner attract dots pop in */
  dotsStart: 5.4,
  dotsDuration: 0.55,
  /** Total duration of 'opening' before entering 'openInteractive' */
  openingTotalDuration: 5.95,
  /** Duration of smooth 'closing' fold back to closed front cover */
  closingDuration: 1.45,
} as const;

export function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeInOutQuart(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
}

export function easeOutQuart(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 4);
}

/**
 * Pure deterministic evaluator for the presenter-controlled state machine:
 *   flyIn (Shot 1) --[HARD CUT]--> closedReady (Shot 2, Left "Open" button)
 *   --[click Open]--> opening (5-leaf sweep -> settle -> magic ink reveal -> red dots)
 *   --> openInteractive (Wide spread, Right "Close" button, target-directed per-section unblur)
 *   --[click Close]--> closing (smooth reverse fold) --> closedReady
 */
export function evaluateStageTimeline(
  stage: PresentationStage,
  rawStageTime: number,
  totalClock: number,
  sectionCount = 6,
): TimelineState {
  const stageTime = Math.max(0, rawStageTime);
  const time = Math.max(0, totalClock);
  const count = Math.max(1, sectionCount);

  if (stage === 'flyIn') {
    const flyInProgress = clamp01(stageTime / TIMING.flyInDuration);
    return {
      time,
      stageTime,
      phase: 'flyIn',
      cameraShot: 1,
      cutFlash: 0,
      flyInProgress,
      openCoverProgress: 0,
      sweepProgress: 0,
      sweepVelocity: 0,
      settleProgress: 0,
      zoomOutProgress: 0,
      mastheadReveal: 0,
      sectionReveals: new Array(count).fill(0),
      dotsProgress: 0,
      closeProgress: 0,
      openSubPhase: 'none',
      canOpen: false,
      canClose: false,
      isInteractive: false,
    };
  }

  if (stage === 'closedReady') {
    // Crisp editorial shutter flash decays quickly right after the hard cut from Shot 1 -> Shot 2
    const flashT = clamp01(stageTime / TIMING.cutFlashDuration);
    const cutFlash = Math.pow(1 - flashT, 2.2);
    return {
      time,
      stageTime,
      phase: 'closedReady',
      cameraShot: 2,
      cutFlash,
      flyInProgress: 1,
      openCoverProgress: 0,
      sweepProgress: 0,
      sweepVelocity: 0,
      settleProgress: 0,
      zoomOutProgress: 0,
      mastheadReveal: 0,
      sectionReveals: new Array(count).fill(0),
      dotsProgress: 0,
      closeProgress: 0,
      openSubPhase: 'none',
      canOpen: true,
      canClose: false,
      isInteractive: false,
    };
  }

  if (stage === 'opening') {
    const t = stageTime;
    const sweepEnd = TIMING.sweepDuration;
    const settleEnd = sweepEnd + TIMING.settleDuration;

    const openCoverProgress = easeInOutQuart(t / TIMING.coverOpenDuration);
    const rawSweep = clamp01(t / TIMING.sweepDuration);
    const sweepProgress = easeInOutCubic(rawSweep);

    let sweepVelocity = 0;
    if (t > 0 && t < settleEnd) {
      if (t <= sweepEnd) {
        const rampUp = easeOutCubic(t / 0.7);
        const wave = 0.84 + 0.16 * Math.sin(rawSweep * Math.PI);
        sweepVelocity = clamp01(rampUp * wave);
      } else {
        const decelT = clamp01((t - sweepEnd) / TIMING.settleDuration);
        sweepVelocity = 0.84 * (1 - easeOutQuart(decelT));
      }
    }

    const settleProgress = easeInOutQuart((t - sweepEnd) / TIMING.settleDuration);
    const zoomOutProgress = settleProgress;

    const mastheadReveal = easeOutCubic((t - TIMING.revealStart) / 0.5);

    const sectionReveals: number[] = [];
    const sectionWindow = Math.max(0.45, TIMING.revealDuration / (count * 0.65));
    const staggerSpan = Math.max(0, TIMING.revealDuration - sectionWindow);
    const staggerStep = count > 1 ? staggerSpan / (count - 1) : 0;
    for (let i = 0; i < count; i++) {
      const start = TIMING.revealStart + i * staggerStep;
      sectionReveals.push(easeOutCubic((t - start) / sectionWindow));
    }

    const dotsProgress = easeOutCubic((t - TIMING.dotsStart) / TIMING.dotsDuration);

    let openSubPhase: OpenSubPhase = 'sweep';
    if (t >= TIMING.openingTotalDuration) {
      openSubPhase = 'done';
    } else if (t >= TIMING.revealStart) {
      openSubPhase = 'reveal';
    } else if (t >= sweepEnd) {
      openSubPhase = 'settle';
    }

    return {
      time,
      stageTime,
      phase: 'opening',
      cameraShot: 2,
      cutFlash: 0,
      flyInProgress: 1,
      openCoverProgress,
      sweepProgress,
      sweepVelocity,
      settleProgress,
      zoomOutProgress,
      mastheadReveal,
      sectionReveals,
      dotsProgress,
      closeProgress: 0,
      openSubPhase,
      canOpen: false,
      canClose: false,
      isInteractive: false,
    };
  }

  if (stage === 'closing') {
    const closeProgress = clamp01(stageTime / TIMING.closingDuration);
    // Smoothly fold front cover right-over-left from 1.0 -> 0.0
    const openCoverProgress = 1 - easeInOutQuart(closeProgress);
    const dotsProgress = 1 - easeOutCubic(closeProgress / 0.22);
    const fadeText = 1 - easeOutCubic((closeProgress - 0.1) / 0.45);
    return {
      time,
      stageTime,
      phase: 'closing',
      cameraShot: 2,
      cutFlash: 0,
      flyInProgress: 1,
      openCoverProgress,
      sweepProgress: 0,
      sweepVelocity: 0,
      settleProgress: 0,
      zoomOutProgress: 1 - easeInOutQuart(closeProgress),
      mastheadReveal: fadeText,
      sectionReveals: new Array(count).fill(fadeText),
      dotsProgress,
      closeProgress,
      openSubPhase: 'none',
      canOpen: false,
      canClose: false,
      isInteractive: false,
    };
  }

  // stage === 'openInteractive'
  return {
    time,
    stageTime,
    phase: 'openInteractive',
    cameraShot: 2,
    cutFlash: 0,
    flyInProgress: 1,
    openCoverProgress: 1,
    sweepProgress: 1,
    sweepVelocity: 0,
    settleProgress: 1,
    zoomOutProgress: 1,
    mastheadReveal: 1,
    sectionReveals: new Array(count).fill(1),
    dotsProgress: 1,
    closeProgress: 0,
    openSubPhase: 'done',
    canOpen: false,
    canClose: true,
    isInteractive: true,
  };
}
