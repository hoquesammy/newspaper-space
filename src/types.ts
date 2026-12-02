export type PageSide = 'left' | 'right';

export interface NormalizedRect {
  u: number;
  v: number;
  w: number;
  h: number;
}

export type IllustrationType =
  | 'wall-silhouettes'
  | 'checkpoint-map'
  | 'crowd-celebration'
  | 'timeline-strip'
  | 'press-camera'
  | 'europe-map';

export interface NewspaperSection {
  id: string;
  order: number;
  page: PageSide;
  kicker: string;
  headline: string;
  byline: string;
  lead: string;
  paragraphs: string[];
  pullQuote?: string;
  caption?: string;
  illustrationType?: IllustrationType;
  rect: NormalizedRect;
  dotAnchor: { u: number; v: number };
}

export interface NewspaperEdition {
  masthead: string;
  subMasthead: string;
  editionLine: string;
  dateLine: string;
  priceBox: string;
  bannerHeadline: string;
  bannerSubhead: string;
  frontCoverHeadline: string;
  frontCoverSubhead: string;
  frontCoverDeck: string;
  sections: NewspaperSection[];
  floatingPhrases: string[];
}

export type PresentationStage =
  | 'flyIn'
  | 'closedReady'
  | 'opening'
  | 'openInteractive'
  | 'closing';

export type AnimationPhase = PresentationStage;

export type OpenSubPhase = 'none' | 'sweep' | 'settle' | 'reveal' | 'done';

export interface TimelineState {
  /** Phase-local or cumulative presentation clock in seconds */
  time: number;
  /** Elapsed seconds inside the active stage */
  stageTime: number;
  phase: AnimationPhase;
  /** Two-shot camera choreography: Shot 1 (Fly-In) -> Hard Cut -> Shot 2 (Readable Presentation) */
  cameraShot: 1 | 2;
  /** Brief subtle editorial shutter gleam on the Shot 1 -> Shot 2 hard cut (0..1) */
  cutFlash: number;
  /** 0..1 progress of the kinetic fly-in */
  flyInProgress: number;
  /** 0 (closed cover) -> 1 (wide open spread); reverses 1 -> 0 during 'closing' */
  openCoverProgress: number;
  /** 0..1 page sweep progress during 'opening' */
  sweepProgress: number;
  /** 0..1 instantaneous page sweep speed (drives motion blur & floating text) */
  sweepVelocity: number;
  /** 0..1 settle progress during 'opening' */
  settleProgress: number;
  /** 0..1 slight graceful zoom-out into the wide open overview */
  zoomOutProgress: number;
  /** 0..1 sequential ink reveal of masthead & banner */
  mastheadReveal: number;
  /** 0..1 sequential ink reveal per section block */
  sectionReveals: number[];
  /** 0..1 visibility of the 6 red corner attract dots */
  dotsProgress: number;
  /** 0..1 reverse fold progress during 'closing' */
  closeProgress: number;
  /** Sub-stage within 'opening' */
  openSubPhase: OpenSubPhase;
  /** True when closed & ready for presenter to click the left-side "Open" button */
  canOpen: boolean;
  /** True when open & interactive (presenter can click the right-side "Close" button in overview) */
  canClose: boolean;
  /** True when open spread free-roam & red-dot selection are active */
  isInteractive: boolean;
}

export interface CameraFocusTarget {
  sectionId: string;
  worldCenter: { x: number; y: number; z: number };
  worldWidth: number;
  worldHeight: number;
}
