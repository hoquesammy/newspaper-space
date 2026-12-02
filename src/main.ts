import './ui/styles.css';

import { NEWSPAPER_EDITION } from './data/newspaperContent';
import { TIMING, evaluateStageTimeline } from './config/timing';
import { createPaperTextures } from './textures/paperTexture';
import { createNewspaperPrintAssets } from './textures/newspaperCanvas';
import { SceneManager } from './scene/SceneManager';
import { NewspaperRig } from './scene/NewspaperRig';
import { FloatingHistoryText } from './scene/FloatingHistoryText';
import { Atmosphere } from './scene/Atmosphere';
import { SpaceCamera } from './interaction/SpaceCamera';
import { HotspotOverlay } from './interaction/HotspotOverlay';
import { PresentationHUD } from './ui/PresentationHUD';
import type { NewspaperSection, PresentationStage, TimelineState } from './types';

interface NewspaperSpaceDebugAPI {
  setStage: (stage: PresentationStage, stageSeconds?: number) => void;
  open: () => void;
  close: () => void;
  pause: () => void;
  play: () => void;
  setSpeed: (speed: number) => void;
  focusSection: (id: string) => void;
  exitFocus: () => void;
  resetOverview: () => void;
  replay: () => void;
  getState: () => {
    stage: PresentationStage;
    stageTime: number;
    time: number;
    cameraShot: 1 | 2;
    paused: boolean;
    speed: number;
    activeSectionId: string | null;
    sectionClarities: number[];
    cameraPosition: [number, number, number];
  };
}

declare global {
  interface Window {
    __newspaperSpace?: NewspaperSpaceDebugAPI;
  }
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('webgl-canvas') as HTMLCanvasElement | null;
  const hotspotLayer = document.getElementById('hotspot-layer');
  const hudLayer = document.getElementById('hud-layer');

  if (!canvas || !hotspotLayer || !hudLayer) {
    throw new Error('Required mount containers (#webgl-canvas, #hotspot-layer, #hud-layer) not found.');
  }

  const orderedSections = [...NEWSPAPER_EDITION.sections].sort((a, b) => a.order - b.order);
  const sectionById = new Map<string, NewspaperSection>(
    orderedSections.map((section) => [section.id, section]),
  );

  // 1. Core renderer, twin brown/yellow point-light rig & two-shot spatial camera
  const sceneManager = new SceneManager({
    canvas,
    width: window.innerWidth,
    height: window.innerHeight,
  });
  const spaceCamera = new SpaceCamera(canvas);
  spaceCamera.resize(window.innerWidth, window.innerHeight);

  // 2. Crisp white archival newsprint textures & bold "The Daily News" print canvases
  const maxAnisotropy = Math.min(sceneManager.renderer.capabilities.getMaxAnisotropy(), 16);
  const paperTextures = createPaperTextures();
  const printAssets = await createNewspaperPrintAssets(NEWSPAPER_EDITION, maxAnisotropy);

  // 3. 3D scene assemblies (pure atmospheric space — twin lamps & volumetric cones)
  const newspaperRig = new NewspaperRig({
    edition: NEWSPAPER_EDITION,
    paperTextures,
    printAssets,
  });
  const floatingText = new FloatingHistoryText({
    phrases: NEWSPAPER_EDITION.floatingPhrases,
    aroundCount: 22,
    underCount: 14,
  });
  const atmosphere = new Atmosphere(160);

  sceneManager.add(
    newspaperRig.group,
    floatingText.group,
    atmosphere.group,
  );

  // 4. Presenter-controlled stage state machine
  let stage: PresentationStage = 'flyIn';
  let stageTime = 0;
  let totalClock = 0;
  let elapsedRealTime = 0;
  let playbackSpeed = 1;
  let isPaused = false;
  let latestTimeline: TimelineState = evaluateStageTimeline(
    stage,
    stageTime,
    totalClock,
    orderedSections.length,
  );

  // Per-section target-directed clarity array (0 = blurred, 1 = razor-sharp)
  // Ordered to match edition.sections index (0..2 left page, 3..5 right page)
  const sectionClarities: number[] = new Array(NEWSPAPER_EDITION.sections.length).fill(0);

  // Subtle interactive twin-lamp parallax driven by desktop pointer movement
  let targetParallaxX = 0;
  let targetParallaxY = 0;
  let currentParallaxX = 0;
  let currentParallaxY = 0;

  const handlePointerMove = (e: PointerEvent): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    targetParallaxX = (e.clientX / w) * 2 - 1;
    targetParallaxY = -((e.clientY / h) * 2 - 1);
  };
  window.addEventListener('pointermove', handlePointerMove, { passive: true });

  const openNewspaper = (): void => {
    if (stage === 'opening' || stage === 'openInteractive') return;
    stage = 'opening';
    stageTime = 0;
    isPaused = false;
  };

  const closeNewspaper = (): void => {
    if (stage !== 'openInteractive') return;
    spaceCamera.exitFocus();
    stage = 'closing';
    stageTime = 0;
    isPaused = false;
  };

  const skipToOpenInteractive = (): void => {
    stage = 'openInteractive';
    stageTime = 0;
    isPaused = false;
    spaceCamera.resetOverview();
  };

  const replayIntro = (): void => {
    stage = 'flyIn';
    stageTime = 0;
    totalClock = 0;
    isPaused = false;
    sectionClarities.fill(0);
    spaceCamera.resetForReplay();
  };

  const stepSection = (delta: 1 | -1): void => {
    if (stage !== 'openInteractive') {
      skipToOpenInteractive();
    }
    const activeId = spaceCamera.getActiveSectionId();
    if (!activeId) {
      const target = delta > 0 ? orderedSections[0] : orderedSections[orderedSections.length - 1];
      if (target) spaceCamera.focusSection(target);
      return;
    }
    const idx = orderedSections.findIndex((s) => s.id === activeId);
    if (idx === -1) {
      if (orderedSections[0]) spaceCamera.focusSection(orderedSections[0]);
      return;
    }
    const nextIdx = (idx + delta + orderedSections.length) % orderedSections.length;
    const nextSection = orderedSections[nextIdx];
    if (nextSection) spaceCamera.focusSection(nextSection);
  };

  // 5. Red-dot hotspot overlay (with on-section Next button) & presenter HUD (with Open/Close buttons)
  const hotspotOverlay = new HotspotOverlay(hotspotLayer, orderedSections, {
    onSelect: (section) => {
      if (stage !== 'openInteractive') {
        skipToOpenInteractive();
      }
      spaceCamera.focusSection(section);
    },
    onExit: () => {
      spaceCamera.exitFocus();
    },
    onNext: () => {
      stepSection(1);
    },
  });

  const hud = new PresentationHUD(
    hudLayer,
    {
      onOpenNewspaper: openNewspaper,
      onCloseNewspaper: closeNewspaper,
      onReplay: replayIntro,
      onSkipIntro: skipToOpenInteractive,
      onResetView: () => {
        if (stage !== 'openInteractive') {
          skipToOpenInteractive();
        } else {
          spaceCamera.resetOverview();
        }
      },
      onExitFocus: () => {
        spaceCamera.exitFocus();
      },
      onPrevSection: () => stepSection(-1),
      onNextSection: () => stepSection(1),
      onSpeedChange: (speed) => {
        playbackSpeed = speed;
      },
    },
    playbackSpeed,
  );

  // 6. Resize handling
  const handleResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    sceneManager.resize(w, h);
    spaceCamera.resize(w, h);
    atmosphere.resize();
  };
  window.addEventListener('resize', handleResize);

  // 7. Deterministic single-frame render & state step
  const renderStep = (dt: number): void => {
    if (!isPaused) {
      const scaledDt = dt * playbackSpeed;
      stageTime += scaledDt;
      totalClock += scaledDt;

      // Stage transitions
      if (stage === 'flyIn' && stageTime >= TIMING.flyInDuration) {
        // HARD CUT from Shot 1 (Fly-In) -> Shot 2 (Closed Ready)
        stage = 'closedReady';
        stageTime = 0;
      } else if (stage === 'opening' && stageTime >= TIMING.openingTotalDuration) {
        stage = 'openInteractive';
        stageTime = 0;
      } else if (stage === 'closing' && stageTime >= TIMING.closingDuration) {
        // Return cleanly to closedReady without re-triggering the Shot 1 -> Shot 2 cut flash
        stage = 'closedReady';
        stageTime = TIMING.cutFlashDuration + 0.05;
      }
    }
    elapsedRealTime += dt;

    // Smooth twin-lamp micro-parallax
    const parallaxAlpha = 1 - Math.exp(-4.5 * dt);
    currentParallaxX += (targetParallaxX - currentParallaxX) * parallaxAlpha;
    currentParallaxY += (targetParallaxY - currentParallaxY) * parallaxAlpha;
    sceneManager.setLampParallax(currentParallaxX, currentParallaxY);
    const lampPositions = sceneManager.getLampPositions();

    latestTimeline = evaluateStageTimeline(
      stage,
      stageTime,
      totalClock,
      orderedSections.length,
    );

    // Update two-shot & interactive spatial camera
    spaceCamera.update(dt, latestTimeline);

    const activeId = stage === 'openInteractive' ? spaceCamera.getActiveSectionId() : null;
    const activeSection = activeId ? (sectionById.get(activeId) ?? null) : null;

    // Target-directed per-section clarity: ONLY the actively selected section unblurs!
    const clarityAlpha = 1 - Math.exp(-7.5 * dt);
    for (let i = 0; i < NEWSPAPER_EDITION.sections.length; i++) {
      const sec = NEWSPAPER_EDITION.sections[i];
      const targetClarity = activeId !== null && sec.id === activeId ? 1.0 : 0.0;
      sectionClarities[i] += (targetClarity - sectionClarities[i]) * clarityAlpha;
      if (sectionClarities[i] < 0.001) sectionClarities[i] = 0;
      if (sectionClarities[i] > 0.999) sectionClarities[i] = 1;
    }

    newspaperRig.update(
      latestTimeline,
      sectionClarities,
      activeSection ? { page: activeSection.page, rect: activeSection.rect } : null,
      lampPositions,
    );
    floatingText.update(latestTimeline);
    atmosphere.update(elapsedRealTime, latestTimeline, lampPositions);

    sceneManager.render(spaceCamera.camera);

    hotspotOverlay.update(spaceCamera.camera, latestTimeline, activeId);
    hud.update(latestTimeline, activeSection ? activeSection.order : null, orderedSections.length);
  };

  // Expose director / verification API on window
  window.__newspaperSpace = {
    setStage: (nextStage: PresentationStage, stageSeconds = 0) => {
      stage = nextStage;
      stageTime = Math.max(0, stageSeconds);
      if (nextStage === 'flyIn') {
        spaceCamera.resetForReplay();
        sectionClarities.fill(0);
      } else if (nextStage === 'openInteractive') {
        spaceCamera.resetOverview();
      }
      const wasPaused = isPaused;
      isPaused = true;
      for (let i = 0; i < 40; i++) {
        renderStep(1 / 60);
      }
      isPaused = wasPaused;
    },
    open: openNewspaper,
    close: closeNewspaper,
    pause: () => {
      isPaused = true;
    },
    play: () => {
      isPaused = false;
    },
    setSpeed: (speed: number) => {
      playbackSpeed = speed;
      hud.setSpeed(speed);
    },
    focusSection: (id: string) => {
      const section = sectionById.get(id);
      if (!section) return;
      if (stage !== 'openInteractive') skipToOpenInteractive();
      spaceCamera.focusSection(section);
    },
    exitFocus: () => {
      spaceCamera.exitFocus();
    },
    resetOverview: () => {
      if (stage !== 'openInteractive') skipToOpenInteractive();
      else spaceCamera.resetOverview();
    },
    replay: replayIntro,
    getState: () => ({
      stage,
      stageTime: Number(stageTime.toFixed(2)),
      time: Number(totalClock.toFixed(2)),
      cameraShot: latestTimeline.cameraShot,
      paused: isPaused,
      speed: playbackSpeed,
      activeSectionId: spaceCamera.getActiveSectionId(),
      sectionClarities: sectionClarities.map((v) => Number(v.toFixed(2))),
      cameraPosition: [
        Number(spaceCamera.camera.position.x.toFixed(2)),
        Number(spaceCamera.camera.position.y.toFixed(2)),
        Number(spaceCamera.camera.position.z.toFixed(2)),
      ],
    }),
  };

  // 8. Main animation loop
  let rafId = 0;
  let lastPerf = performance.now();

  const tick = (now: number): void => {
    rafId = window.requestAnimationFrame(tick);
    const dt = Math.min((now - lastPerf) / 1000, 0.05);
    lastPerf = now;
    renderStep(dt);
  };

  renderStep(1 / 60);
  rafId = window.requestAnimationFrame(tick);

  // Clean up on page unload
  window.addEventListener('beforeunload', () => {
    window.cancelAnimationFrame(rafId);
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('pointermove', handlePointerMove);
    hotspotOverlay.dispose();
    hud.dispose();
    spaceCamera.dispose();
    newspaperRig.dispose();
    floatingText.dispose();
    atmosphere.dispose();
    printAssets.dispose();
    paperTextures.dispose();
    sceneManager.dispose();
  });
}

bootstrap().catch((err) => {
  console.error('Failed to initialize The Daily News 3D Space:', err);
});
