import type { AnimationPhase, TimelineState } from '../types';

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

const PHASE_LABELS: Record<AnimationPhase, string> = {
  flyIn: 'Shot 1 · Fly-In',
  closedReady: 'Ready · Click Open',
  opening: 'Opening Spread',
  openInteractive: 'Present · Click Red Dots',
  closing: 'Closing Edition',
};

const PACE_OPTIONS = [0.75, 1, 1.25, 1.5] as const;

const ICONS = {
  openBook: `<svg viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M9 4.5C7.3 3.4 4.8 3.2 2.5 3.8v9.9c2.3-.6 4.8-.4 6.5.7m0-9.9c1.7-1.1 4.2-1.3 6.5-.7v9.9c-2.3-.6-4.8-.4-6.5.7m0-9.9v9.9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  closeBook: `<svg viewBox="0 0 18 18" fill="none" aria-hidden="true"><rect x="4" y="3" width="10" height="12" rx="1.4" stroke="currentColor" stroke-width="1.5"/><path d="M6.8 3v12" stroke="currentColor" stroke-width="1.35"/><path d="M9.4 6.7h2.4M9.4 9.2h2.4" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>`,
  replay: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.4-3.48L3 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 2.75V6h3.25" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  skip: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 3.75L9.25 8L3.5 12.25V3.75Z" fill="currentColor"/><path d="M11.5 3.75V12.25" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  overview: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2.25" y="3.5" width="11.5" height="9" rx="1.2" stroke="currentColor" stroke-width="1.5"/><path d="M8 3.5V12.5" stroke="currentColor" stroke-width="1.3"/></svg>`,
  prev: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M10 3.5L5.5 8L10 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  next: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6 3.5L10.5 8L6 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  hideHud: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.2 8s2.2-3.8 5.8-3.8S13.8 8 13.8 8s-2.2 3.8-5.8 3.8S2.2 8 2.2 8Z" stroke="currentColor" stroke-width="1.45"/><path d="M2.5 13.5L13.5 2.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  showHud: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.2 8s2.2-3.8 5.8-3.8S13.8 8 13.8 8s-2.2 3.8-5.8 3.8S2.2 8 2.2 8Z" stroke="currentColor" stroke-width="1.45"/><circle cx="8" cy="8" r="1.8" fill="currentColor"/></svg>`,
} as const;

export class PresentationHUD {
  private readonly container: HTMLElement;
  private readonly callbacks: PresentationHUDCallbacks;

  private readonly root: HTMLDivElement;
  private readonly filmGrainOverlay: HTMLDivElement;
  private readonly cutFlashOverlay: HTMLDivElement;
  private readonly openStageBtn: HTMLButtonElement;
  private readonly closeStageBtn: HTMLButtonElement;
  private readonly bar: HTMLElement;
  private readonly phaseDot: HTMLSpanElement;
  private readonly phaseLabelEl: HTMLSpanElement;
  private readonly clockEl: HTMLSpanElement;
  private readonly skipBtn: HTMLButtonElement;
  private readonly overviewBtn: HTMLButtonElement;
  private readonly prevBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly sectionBadgeEl: HTMLSpanElement;
  private readonly paceButtons = new Map<number, HTMLButtonElement>();
  private readonly showHudBtn: HTMLButtonElement;
  private readonly hintPill: HTMLDivElement;

  private hudHidden = false;
  private currentSpeed: number;
  private hintDismissed = false;
  private isInteractiveNow = false;
  private canOpenNow = false;

  // Cached render values to avoid redundant DOM writes at 60fps
  private lastPhase: AnimationPhase | null = null;
  private lastClockText = '';
  private lastInteractive: boolean | null = null;
  private lastSectionBadge = '';
  private lastCanOpen: boolean | null = null;
  private lastCanCloseVisible: boolean | null = null;
  private lastCutFlash = -1;

  constructor(
    container: HTMLElement,
    callbacks: PresentationHUDCallbacks,
    initialSpeed = 1,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.currentSpeed = initialSpeed;

    this.root = document.createElement('div');
    this.root.className = 'hud-root';

    // 0. Non-interactive subtle archival 35mm film grain & Shot 1 -> Shot 2 shutter gleam
    this.filmGrainOverlay = document.createElement('div');
    this.filmGrainOverlay.className = 'cinema-film-grain';
    this.filmGrainOverlay.setAttribute('aria-hidden', 'true');

    this.cutFlashOverlay = document.createElement('div');
    this.cutFlashOverlay.className = 'cinema-cut-flash';
    this.cutFlashOverlay.setAttribute('aria-hidden', 'true');

    // 1. Left-side "Open" stage action button (visible in closedReady)
    this.openStageBtn = document.createElement('button');
    this.openStageBtn.type = 'button';
    this.openStageBtn.className = 'stage-action-btn stage-open-btn';
    this.openStageBtn.setAttribute('aria-label', 'Open newspaper spread (Space or Enter)');
    this.openStageBtn.setAttribute('aria-hidden', 'true');
    this.openStageBtn.tabIndex = -1;
    this.openStageBtn.innerHTML = `<span class="stage-action-icon" aria-hidden="true">${ICONS.openBook}</span><span class="stage-action-label">Open</span>`;
    this.openStageBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.canOpenNow) {
        this.callbacks.onOpenNewspaper();
      }
    });
    this.openStageBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.openStageBtn.addEventListener('dblclick', (e) => e.stopPropagation());

    // 2. Right-side "Close" stage action button (visible in openInteractive global overview)
    this.closeStageBtn = document.createElement('button');
    this.closeStageBtn.type = 'button';
    this.closeStageBtn.className = 'stage-action-btn stage-close-btn';
    this.closeStageBtn.setAttribute('aria-label', 'Close newspaper spread');
    this.closeStageBtn.setAttribute('aria-hidden', 'true');
    this.closeStageBtn.tabIndex = -1;
    this.closeStageBtn.innerHTML = `<span class="stage-action-label">Close</span><span class="stage-action-icon" aria-hidden="true">${ICONS.closeBook}</span>`;
    this.closeStageBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCloseNewspaper();
    });
    this.closeStageBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.closeStageBtn.addEventListener('dblclick', (e) => e.stopPropagation());

    // 3. Subtle centered interaction hint pill (shown in openInteractive before first section click)
    this.hintPill = document.createElement('div');
    this.hintPill.className = 'hud-hint';
    this.hintPill.setAttribute('role', 'status');
    this.hintPill.innerHTML = `<span class="hud-hint-dot" aria-hidden="true"></span><span>Click any red dot to reveal &amp; read · Drag to pan · Scroll to zoom</span>`;

    // 4. Main floating glass presentation bar
    this.bar = document.createElement('nav');
    this.bar.className = 'hud-bar';
    this.bar.setAttribute('aria-label', 'Presentation controls');

    // Phase + live clock group
    const statusGroup = document.createElement('div');
    statusGroup.className = 'hud-group hud-status';

    this.phaseDot = document.createElement('span');
    this.phaseDot.className = 'hud-phase-dot';
    this.phaseDot.setAttribute('aria-hidden', 'true');

    this.phaseLabelEl = document.createElement('span');
    this.phaseLabelEl.className = 'hud-phase-label';
    this.phaseLabelEl.textContent = PHASE_LABELS.flyIn;

    this.clockEl = document.createElement('span');
    this.clockEl.className = 'hud-clock';
    this.clockEl.textContent = '00.0s';

    statusGroup.append(this.phaseDot, this.phaseLabelEl, this.clockEl);

    // Playback & camera actions group
    const playbackGroup = document.createElement('div');
    playbackGroup.className = 'hud-group';

    this.skipBtn = this.createIconButton(
      ICONS.skip,
      'Skip Intro',
      'Skip intro animation to interactive view',
      () => {
        this.callbacks.onSkipIntro();
      },
      'hud-btn hud-btn-accent',
    );

    const replayBtn = this.createIconButton(
      ICONS.replay,
      'Replay',
      'Replay full intro animation (R)',
      () => {
        this.hintDismissed = false;
        this.hintPill.classList.remove('is-dismissed');
        this.callbacks.onReplay();
      },
      'hud-btn',
    );

    this.overviewBtn = this.createIconButton(
      ICONS.overview,
      'Overview',
      'Reset camera to full newspaper overview (0)',
      () => {
        this.callbacks.onResetView();
      },
      'hud-btn',
    );

    playbackGroup.append(this.skipBtn, replayBtn, this.overviewBtn);

    // Section navigation group
    const navGroup = document.createElement('div');
    navGroup.className = 'hud-group hud-stepper';

    this.prevBtn = this.createIconButton(
      ICONS.prev,
      '',
      'Previous newspaper section (Left Arrow)',
      () => {
        this.dismissHint();
        this.callbacks.onPrevSection();
      },
      'hud-btn hud-btn-icon',
    );

    this.sectionBadgeEl = document.createElement('span');
    this.sectionBadgeEl.className = 'hud-section-badge';
    this.sectionBadgeEl.textContent = '–/6';
    this.sectionBadgeEl.setAttribute('aria-live', 'polite');

    this.nextBtn = this.createIconButton(
      ICONS.next,
      '',
      'Next newspaper section (Right Arrow)',
      () => {
        this.dismissHint();
        this.callbacks.onNextSection();
      },
      'hud-btn hud-btn-icon',
    );

    navGroup.append(this.prevBtn, this.sectionBadgeEl, this.nextBtn);

    // Pace selector group
    const paceGroup = document.createElement('div');
    paceGroup.className = 'hud-group hud-pace';
    paceGroup.setAttribute('role', 'group');
    paceGroup.setAttribute('aria-label', 'Animation playback speed');

    for (const speed of PACE_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hud-pace-btn';
      btn.textContent = `${speed}×`;
      btn.setAttribute('aria-label', `Set playback speed to ${speed}x`);
      btn.setAttribute('aria-pressed', speed === this.currentSpeed ? 'true' : 'false');
      if (speed === this.currentSpeed) {
        btn.classList.add('is-active');
      }
      btn.addEventListener('click', () => {
        this.setSpeed(speed);
        this.callbacks.onSpeedChange(speed);
      });
      this.paceButtons.set(speed, btn);
      paceGroup.appendChild(btn);
    }

    // Hide HUD button
    const hideBtn = this.createIconButton(
      ICONS.hideHud,
      '',
      'Hide controls for presentation (H)',
      () => this.toggleHudVisibility(),
      'hud-btn hud-btn-icon hud-btn-ghost',
    );

    this.bar.append(
      statusGroup,
      this.createDivider(),
      playbackGroup,
      this.createDivider(),
      navGroup,
      this.createDivider(),
      paceGroup,
      this.createDivider(),
      hideBtn,
    );

    // 5. Discreet floating restore pill when HUD is hidden
    this.showHudBtn = this.createIconButton(
      ICONS.showHud,
      'Controls',
      'Show presentation controls (H)',
      () => this.toggleHudVisibility(),
      'hud-restore-btn',
    );
    this.showHudBtn.hidden = true;

    this.root.append(
      this.filmGrainOverlay,
      this.cutFlashOverlay,
      this.openStageBtn,
      this.closeStageBtn,
      this.hintPill,
      this.bar,
      this.showHudBtn,
    );
    this.container.appendChild(this.root);

    window.addEventListener('keydown', this.handleKeyDown);
  }

  public update(
    timeline: TimelineState,
    activeSectionOrder: number | null,
    totalSections: number,
  ): void {
    this.isInteractiveNow = timeline.isInteractive;
    this.canOpenNow = timeline.canOpen;

    // 1. Subtle hard-cut film shutter gleam (max opacity 0.22)
    const flashOpacity = Math.min(0.22, Math.max(0, timeline.cutFlash * 0.22));
    const roundedFlash = Math.round(flashOpacity * 1000) / 1000;
    if (this.lastCutFlash !== roundedFlash) {
      this.lastCutFlash = roundedFlash;
      this.cutFlashOverlay.style.opacity = roundedFlash > 0.001 ? roundedFlash.toFixed(3) : '0';
    }

    // 2. Left-side Open button visibility (only in closedReady when canOpen is true)
    if (this.lastCanOpen !== timeline.canOpen) {
      this.lastCanOpen = timeline.canOpen;
      this.openStageBtn.classList.toggle('is-visible', timeline.canOpen);
      this.openStageBtn.setAttribute('aria-hidden', timeline.canOpen ? 'false' : 'true');
      this.openStageBtn.tabIndex = timeline.canOpen ? 0 : -1;
    }

    // 3. Right-side Close button visibility (only in openInteractive global overview)
    const canCloseVisible = timeline.canClose && activeSectionOrder === null;
    if (this.lastCanCloseVisible !== canCloseVisible) {
      this.lastCanCloseVisible = canCloseVisible;
      this.closeStageBtn.classList.toggle('is-visible', canCloseVisible);
      this.closeStageBtn.setAttribute('aria-hidden', canCloseVisible ? 'false' : 'true');
      this.closeStageBtn.tabIndex = canCloseVisible ? 0 : -1;
    }

    // 4. Phase label & indicator dot
    if (this.lastPhase !== timeline.phase) {
      this.lastPhase = timeline.phase;
      this.phaseLabelEl.textContent = PHASE_LABELS[timeline.phase];
      this.phaseDot.classList.toggle('is-interactive', timeline.phase === 'openInteractive');
      this.phaseDot.classList.toggle('is-ready', timeline.phase === 'closedReady');
      this.skipBtn.hidden = timeline.isInteractive || timeline.phase === 'closing';
    }

    // 5. Clock text
    const clampedTime = Math.min(timeline.time, 999.9);
    const clockText = `${clampedTime < 10 ? '0' : ''}${clampedTime.toFixed(1)}s`;
    if (this.lastClockText !== clockText) {
      this.lastClockText = clockText;
      this.clockEl.textContent = clockText;
    }

    // 6. Interactive controls enablement & hint pill
    if (this.lastInteractive !== timeline.isInteractive) {
      this.lastInteractive = timeline.isInteractive;
      this.overviewBtn.disabled = !timeline.isInteractive;
      this.prevBtn.disabled = !timeline.isInteractive;
      this.nextBtn.disabled = !timeline.isInteractive;
      this.syncHintVisibility(activeSectionOrder);
    }

    if (activeSectionOrder !== null && !this.hintDismissed) {
      this.dismissHint();
    }

    // 7. Section stepper badge
    const badgeText =
      activeSectionOrder !== null ? `${activeSectionOrder}/${totalSections}` : `–/${totalSections}`;
    if (this.lastSectionBadge !== badgeText) {
      this.lastSectionBadge = badgeText;
      this.sectionBadgeEl.textContent = badgeText;
      this.sectionBadgeEl.classList.toggle('is-active', activeSectionOrder !== null);
    }
  }

  public setSpeed(speed: number): void {
    this.currentSpeed = speed;
    for (const [val, btn] of this.paceButtons) {
      const active = Math.abs(val - speed) < 0.001;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  public toggleHudVisibility(): void {
    this.hudHidden = !this.hudHidden;
    this.bar.classList.toggle('is-hidden', this.hudHidden);
    this.showHudBtn.hidden = !this.hudHidden;
    this.syncHintVisibility(null);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    this.root.remove();
  }

  private syncHintVisibility(activeSectionOrder: number | null): void {
    const show =
      this.isInteractiveNow &&
      activeSectionOrder === null &&
      !this.hintDismissed &&
      !this.hudHidden;
    this.hintPill.classList.toggle('is-visible', show);
  }

  private dismissHint(): void {
    if (this.hintDismissed) return;
    this.hintDismissed = true;
    this.hintPill.classList.remove('is-visible');
    this.hintPill.classList.add('is-dismissed');
  }

  private createIconButton(
    svgMarkup: string,
    label: string,
    ariaLabel: string,
    onClick: () => void,
    className: string,
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.setAttribute('aria-label', ariaLabel);
    btn.title = ariaLabel;
    btn.innerHTML = label
      ? `<span class="hud-btn-svg" aria-hidden="true">${svgMarkup}</span><span class="hud-btn-label">${label}</span>`
      : `<span class="hud-btn-svg" aria-hidden="true">${svgMarkup}</span>`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    return btn;
  }

  private createDivider(): HTMLSpanElement {
    const div = document.createElement('span');
    div.className = 'hud-divider';
    div.setAttribute('aria-hidden', 'true');
    return div;
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }

    switch (e.key) {
      case ' ':
      case 'Enter':
        if (this.canOpenNow && (!target || target.tagName !== 'BUTTON')) {
          e.preventDefault();
          this.callbacks.onOpenNewspaper();
        }
        break;
      case 'Escape':
        if (this.callbacks.onExitFocus) {
          this.callbacks.onExitFocus();
        } else {
          this.callbacks.onResetView();
        }
        break;
      case 'ArrowRight':
        if (this.isInteractiveNow) {
          e.preventDefault();
          this.dismissHint();
          this.callbacks.onNextSection();
        }
        break;
      case 'ArrowLeft':
        if (this.isInteractiveNow) {
          e.preventDefault();
          this.dismissHint();
          this.callbacks.onPrevSection();
        }
        break;
      case 'r':
      case 'R':
        this.hintDismissed = false;
        this.hintPill.classList.remove('is-dismissed');
        this.callbacks.onReplay();
        break;
      case '0':
        if (this.isInteractiveNow) {
          this.callbacks.onResetView();
        }
        break;
      case 'h':
      case 'H':
        this.toggleHudVisibility();
        break;
    }
  };
}
