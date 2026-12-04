import * as THREE from 'three';
import { PAPER_REST_Y, pageUVToWorld } from '../config/theme';
import { clamp01 } from '../config/timing';
import type { NewspaperSection, TimelineState } from '../types';

export interface HotspotCallbacks {
  onSelect: (section: NewspaperSection) => void;
  onExit: () => void;
  onNext: () => void;
}

interface HotspotItem {
  section: NewspaperSection;
  worldAnchor: THREE.Vector3;
  worldNextAnchor: THREE.Vector3;
  button: HTMLButtonElement;
  tooltip: HTMLSpanElement;
  staggerDelay: number;
}

const EXIT_ICON_SVG = `<svg class="hotspot-exit-svg" viewBox="0 0 16 16" fill="none" aria-hidden="true">
  <path d="M4 4L12 12M12 4L4 12" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
</svg>`;

const NEXT_ARROW_SVG = `<svg class="hotspot-next-svg" viewBox="0 0 16 16" fill="none" aria-hidden="true">
  <path d="M3.25 8H12.25" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M8.75 4.25L12.5 8L8.75 11.75" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const OVERVIEW_RETURN_SVG = `<svg class="hotspot-next-svg hotspot-next-svg-return" viewBox="0 0 16 16" fill="none" aria-hidden="true">
  <path d="M3.2 8a4.8 4.8 0 1 0 1.35-3.35L3.2 6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M3.2 2.9V6h3.1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function formatOrder(order: number): string {
  return order < 10 ? `0${order}` : `${order}`;
}

export class HotspotOverlay {
  private readonly container: HTMLElement;
  private readonly callbacks: HotspotCallbacks;
  private readonly items: HotspotItem[] = [];
  private readonly itemsById = new Map<string, HotspotItem>();
  private readonly projected = new THREE.Vector3();
  private readonly totalSections: number;

  private readonly nextBtn: HTMLButtonElement;
  private readonly nextBtnLabel: HTMLSpanElement;
  private readonly nextBtnIcon: HTMLSpanElement;

  private lastActiveSectionId: string | null = null;
  private lastNextButtonSectionId: string | null = null;
  private activeIsFinalSection = false;

  constructor(
    container: HTMLElement,
    sections: NewspaperSection[],
    callbacks: HotspotCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;

    const count = Math.max(1, sections.length);
    this.totalSections = sections.reduce((max, s) => Math.max(max, s.order), sections.length);

    sections.forEach((section, index) => {
      const worldPos = pageUVToWorld(
        section.page,
        section.dotAnchor.u,
        section.dotAnchor.v,
        PAPER_REST_Y + 0.03,
      );

      const nextU = clamp01(section.rect.u + section.rect.w - 0.02);
      const nextV = clamp01(section.rect.v + section.rect.h - 0.015);
      const worldNextPos = pageUVToWorld(section.page, nextU, nextV, PAPER_REST_Y + 0.03);

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'hotspot-dot';
      button.dataset.sectionId = section.id;
      button.setAttribute(
        'aria-label',
        `Esplora sezione ${formatOrder(section.order)}: ${section.headline}`,
      );
      button.style.visibility = 'hidden';
      button.style.opacity = '0';

      const pulse = document.createElement('span');
      pulse.className = 'hotspot-pulse';
      pulse.setAttribute('aria-hidden', 'true');

      const core = document.createElement('span');
      core.className = 'hotspot-core';
      core.setAttribute('aria-hidden', 'true');
      core.innerHTML = EXIT_ICON_SVG;

      const tooltip = document.createElement('span');
      tooltip.className = 'hotspot-tooltip';
      tooltip.setAttribute('aria-hidden', 'true');

      const numSpan = document.createElement('span');
      numSpan.className = 'hotspot-tooltip-num';
      numSpan.textContent = formatOrder(section.order);

      const titleSpan = document.createElement('span');
      titleSpan.className = 'hotspot-tooltip-title';
      titleSpan.textContent = section.headline;

      tooltip.append(numSpan, titleSpan);
      button.append(pulse, core, tooltip);

      button.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.lastActiveSectionId === section.id) {
          this.callbacks.onExit();
        } else {
          this.callbacks.onSelect(section);
        }
      });

      // Prevent canvas drag/dblclick from firing when interacting with dots
      button.addEventListener('pointerdown', (e) => e.stopPropagation());
      button.addEventListener('dblclick', (e) => e.stopPropagation());

      this.container.appendChild(button);

      const staggerDelay = count > 1 ? (index / (count - 1)) * 0.34 : 0;
      const item: HotspotItem = {
        section,
        worldAnchor: new THREE.Vector3(worldPos.x, worldPos.y, worldPos.z),
        worldNextAnchor: new THREE.Vector3(worldNextPos.x, worldNextPos.y, worldNextPos.z),
        button,
        tooltip,
        staggerDelay,
      };
      this.items.push(item);
      this.itemsById.set(section.id, item);
    });

    // Dedicated floating target-directed "Avanti · 02 ->" / "Panoramica" button on active section
    this.nextBtn = document.createElement('button');
    this.nextBtn.type = 'button';
    this.nextBtn.className = 'hotspot-next-btn';
    this.nextBtn.setAttribute('aria-label', 'Vai alla sezione successiva');
    this.nextBtn.style.visibility = 'hidden';
    this.nextBtn.style.opacity = '0';
    this.nextBtn.style.pointerEvents = 'none';

    this.nextBtnLabel = document.createElement('span');
    this.nextBtnLabel.className = 'hotspot-next-label';

    this.nextBtnIcon = document.createElement('span');
    this.nextBtnIcon.className = 'hotspot-next-icon';
    this.nextBtnIcon.setAttribute('aria-hidden', 'true');
    this.nextBtnIcon.innerHTML = NEXT_ARROW_SVG;

    this.nextBtn.append(this.nextBtnLabel, this.nextBtnIcon);

    this.nextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.activeIsFinalSection) {
        this.callbacks.onExit();
      } else {
        this.callbacks.onNext();
      }
    });
    this.nextBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.nextBtn.addEventListener('dblclick', (e) => e.stopPropagation());

    this.container.appendChild(this.nextBtn);
  }

  public update(
    camera: THREE.PerspectiveCamera,
    timeline: TimelineState,
    activeSectionId: string | null,
  ): void {
    this.lastActiveSectionId = activeSectionId;

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const dotsProgress = timeline.dotsProgress;

    for (const item of this.items) {
      const { button, section, worldAnchor, staggerDelay } = item;

      if (dotsProgress <= 0.001) {
        if (button.style.visibility !== 'hidden') {
          button.style.visibility = 'hidden';
          button.style.opacity = '0';
          button.style.pointerEvents = 'none';
        }
        continue;
      }

      // Project 3D anchor to screen space
      this.projected.copy(worldAnchor).project(camera);

      const isOffscreen =
        this.projected.z > 1 ||
        this.projected.z < -1 ||
        this.projected.x < -1.15 ||
        this.projected.x > 1.15 ||
        this.projected.y < -1.15 ||
        this.projected.y > 1.15;

      if (isOffscreen) {
        if (button.style.visibility !== 'hidden') {
          button.style.visibility = 'hidden';
          button.style.pointerEvents = 'none';
        }
        continue;
      }

      const screenX = (this.projected.x * 0.5 + 0.5) * width;
      const screenY = (-this.projected.y * 0.5 + 0.5) * height;

      // Per-dot staggered pop-in
      const localRaw = clamp01((dotsProgress - staggerDelay) / Math.max(0.01, 1 - staggerDelay));
      const popScale = easeOutBack(localRaw);

      const isActive = activeSectionId === section.id;
      const isDimmed = activeSectionId !== null && !isActive;

      button.classList.toggle('is-active', isActive);
      button.classList.toggle('is-dimmed', isDimmed);

      // Keep ARIA label synchronized with active/exit state
      const expectedLabel = isActive
        ? 'Chiudi sezione'
        : `Esplora sezione ${formatOrder(section.order)}: ${section.headline}`;
      if (button.getAttribute('aria-label') !== expectedLabel) {
        button.setAttribute('aria-label', expectedLabel);
      }

      // Flip tooltip alignment near edges so it never clips off-screen
      button.dataset.tooltipAlign = screenX > width - 270 ? 'left' : 'right';
      button.dataset.tooltipPos = screenY < 96 ? 'bottom' : 'top';

      // Keep inactive red dots softly visible (0.35) & clickable for direct jumping
      const targetOpacity = localRaw * (isDimmed ? 0.35 : 1.0);
      button.style.visibility = localRaw > 0.01 ? 'visible' : 'hidden';
      button.style.opacity = targetOpacity.toFixed(3);
      button.style.pointerEvents = timeline.isInteractive && localRaw > 0.5 ? 'auto' : 'none';
      button.style.transform = `translate3d(${screenX.toFixed(1)}px, ${screenY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${popScale.toFixed(3)})`;
    }

    this.updateNextSectionButton(camera, timeline, activeSectionId, width, height);
  }

  public dispose(): void {
    for (const item of this.items) {
      item.button.remove();
    }
    this.items.length = 0;
    this.itemsById.clear();
    this.nextBtn.remove();
  }

  private updateNextSectionButton(
    camera: THREE.PerspectiveCamera,
    timeline: TimelineState,
    activeSectionId: string | null,
    viewportWidth: number,
    viewportHeight: number,
  ): void {
    const activeItem = activeSectionId ? this.itemsById.get(activeSectionId) : undefined;

    if (!timeline.isInteractive || !activeItem) {
      if (this.nextBtn.classList.contains('is-visible')) {
        this.nextBtn.classList.remove('is-visible');
      }
      if (this.nextBtn.style.visibility !== 'hidden') {
        this.nextBtn.style.visibility = 'hidden';
        this.nextBtn.style.opacity = '0';
        this.nextBtn.style.pointerEvents = 'none';
      }
      this.lastNextButtonSectionId = null;
      return;
    }

    const { section, worldNextAnchor } = activeItem;

    // Update label & icon only when active section changes
    if (this.lastNextButtonSectionId !== section.id) {
      this.lastNextButtonSectionId = section.id;
      const isFinal = section.order >= this.totalSections;
      this.activeIsFinalSection = isFinal;

      if (isFinal) {
        this.nextBtnLabel.textContent = 'Panoramica';
        this.nextBtnIcon.innerHTML = OVERVIEW_RETURN_SVG;
        this.nextBtn.setAttribute('aria-label', 'Torna alla panoramica del giornale');
        this.nextBtn.classList.add('is-overview');
      } else {
        const nextOrder = formatOrder(section.order + 1);
        this.nextBtnLabel.textContent = `Avanti · ${nextOrder}`;
        this.nextBtnIcon.innerHTML = NEXT_ARROW_SVG;
        this.nextBtn.setAttribute('aria-label', 'Vai alla sezione successiva');
        this.nextBtn.classList.remove('is-overview');
      }
    }

    // Project bottom-right corner of active focused section
    this.projected.copy(worldNextAnchor).project(camera);

    if (this.projected.z > 1 || this.projected.z < -1) {
      this.nextBtn.style.visibility = 'hidden';
      this.nextBtn.style.pointerEvents = 'none';
      return;
    }

    const rawX = (this.projected.x * 0.5 + 0.5) * viewportWidth;
    const rawY = (-this.projected.y * 0.5 + 0.5) * viewportHeight;

    // Clamp cleanly inside viewport and above the bottom HUD bar so it never clips
    const btnWidth = this.nextBtn.offsetWidth || 124;
    const btnHeight = this.nextBtn.offsetHeight || 36;
    const marginX = 20;
    const marginTop = 24;
    const bottomHudClearance = 84;

    const clampedX = THREE.MathUtils.clamp(
      rawX,
      marginX + btnWidth * 0.5,
      Math.max(marginX + btnWidth * 0.5, viewportWidth - marginX - btnWidth * 0.5),
    );
    const clampedY = THREE.MathUtils.clamp(
      rawY,
      marginTop + btnHeight * 0.5,
      Math.max(marginTop + btnHeight * 0.5, viewportHeight - bottomHudClearance - btnHeight * 0.5),
    );

    this.nextBtn.style.visibility = 'visible';
    this.nextBtn.style.opacity = '1';
    this.nextBtn.style.pointerEvents = 'auto';
    this.nextBtn.classList.add('is-visible');
    this.nextBtn.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -50%)`;
  }
}
