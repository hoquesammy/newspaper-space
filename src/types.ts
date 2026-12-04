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
  | 'europe-map'
  | 'art-nouveau-mucha';

export interface DialogueExchange {
  question: string;
  answer: string;
}

export interface ArchivalPhotoItem {
  url: string;
  caption: string;
  /** Vertical focal bias when cropping ('cover' mode): 0 = top, 0.5 = center, 1 = bottom */
  cropYBias?: number;
  /** Image framing mode: default 'cover', or 'contain' for jewelry/objects on dark ground */
  fit?: 'cover' | 'contain';
}

export interface ArticleParagraphBlock {
  heading?: string;
  text: string;
}

export interface SplitArticlePart {
  images: ArchivalPhotoItem[];
  blocks: ArticleParagraphBlock[];
  closingNote?: string;
}

export interface HorizontalGalleryArticle {
  images: ArchivalPhotoItem[];
  partOneBlocks: ArticleParagraphBlock[];
  partTwoBlocks: ArticleParagraphBlock[];
}

export interface ChronicleColumnPart {
  title: string;
  deck: string;
  body: string;
  images: ArchivalPhotoItem[];
}

export interface ChronicleNoteItem {
  label: string;
  text: string;
}

export interface ThreePartChronicle {
  parts: [ChronicleColumnPart, ChronicleColumnPart, ChronicleColumnPart];
  rubricaTitle: string;
  rubricaItems: ChronicleNoteItem[];
}

export interface NewspaperSection {
  id: string;
  order: number;
  page: PageSide;
  kicker?: string;
  headline: string;
  subtitle?: string;
  byline?: string;
  lead: string;
  paragraphs: string[];
  dialogue?: DialogueExchange[];
  splitParts?: [SplitArticlePart, SplitArticlePart];
  horizontalGallery?: HorizontalGalleryArticle;
  threePartChronicle?: ThreePartChronicle;
  subDescription?: string;
  pullQuote?: string;
  caption?: string;
  illustrationType?: IllustrationType;
  /** Optional external/local image URL to replace the procedural demo illustration later */
  imageUrl?: string;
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
  frontCoverImageUrl?: string;
  frontCoverCaptionTitle?: string;
  frontCoverCaptionNote?: string;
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
  /** Camera stage indicator */
  cameraShot: 1 | 2;
  /** Optional shutter gleam value (0 in smooth flow) */
  cutFlash: number;
  /** 0..1 progress of the smooth flowing fly-in */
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
  /** 0..1 visibility of the red corner attract dots */
  dotsProgress: number;
  /** 0..1 reverse fold progress during 'closing' */
  closeProgress: number;
  /** Sub-stage within 'opening' */
  openSubPhase: OpenSubPhase;
  /** True when closed & ready for presenter to click the left-side "Apri" button */
  canOpen: boolean;
  /** True when open & interactive (presenter can click the right-side "Chiudi" button in overview) */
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
