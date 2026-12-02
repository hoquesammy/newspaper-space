import type { CameraFocusTarget, NewspaperSection, PageSide } from '../types';

export const TABLE_TOP_Y = 0;
export const TABLE_WIDTH = 16.0;
export const TABLE_DEPTH = 11.0;
export const TABLE_THICKNESS = 0.24;

export const PAGE_WIDTH = 4.4;
export const PAGE_HEIGHT = 7.2;
export const SPREAD_WIDTH = 8.8;
export const PAPER_REST_Y = 0.018;

/**
 * High-contrast, moody ambient lighting palette driven by twin top directional
 * point lights (saturated brown-amber + golden-yellow) casting dramatic warmth
 * across crisp white newsprint stock.
 */
export const LIGHTING_CONFIG = {
  background: 0x07060a,
  fogColor: 0x0a080c,
  fogNear: 14,
  fogFar: 38,
  ambientColor: 0x261d17,
  ambientIntensity: 0.14,
  hemiSkyColor: 0x3b2c20,
  hemiGroundColor: 0x160f0a,
  hemiIntensity: 0.2,
  brownLampColor: 0xd96e1c,
  brownLampIntensity: 115,
  brownLampPosition: { x: -5.4, y: 7.8, z: 3.6 },
  yellowLampColor: 0xf5b824,
  yellowLampIntensity: 105,
  yellowLampPosition: { x: 5.6, y: 7.4, z: -2.4 },
  toneMappingExposure: 0.96,
} as const;

/**
 * Crisp white archival newsprint stock + deep carbon ink.
 * The warm brown/yellow antique patina is physically imparted by the
 * saturated twin top point lights rather than painted brown onto the paper.
 */
export const PAPER_COLORS = {
  base: '#f7f6f1',
  warmTint: '#f1efe8',
  agedEdge: '#e6e3da',
  gutterShadow: '#c7c3b8',
  inkPrimary: '#111110',
  inkSecondary: '#22211e',
  inkMuted: '#4a4741',
  accentGold: '#a66a1e',
  accentBlue: '#263a52',
  ruleLine: '#1a1917',
  halftoneDark: '#161513',
  halftoneLight: '#eeede7',
} as const;

export const CARDBOARD_COLORS = {
  base: '#9c7c52',
  highlight: '#b49367',
  shadow: '#6e5435',
  corrugation: '#584128',
  fiberSpeck: '#7d6240',
  edgeCut: '#846642',
} as const;

/**
 * Maps normalized page UV coordinates (u ∈ [0,1], v ∈ [0,1]) to 3D world coordinates
 * on the open newspaper spread.
 * - Left page: u ∈ [0,1] -> x ∈ [-PAGE_WIDTH, 0]
 * - Right page: u ∈ [0,1] -> x ∈ [0, PAGE_WIDTH]
 * - Both pages: v ∈ [0,1] -> z ∈ [-PAGE_HEIGHT/2, +PAGE_HEIGHT/2]
 */
export function pageUVToWorld(
  page: PageSide,
  u: number,
  v: number,
  y: number = PAPER_REST_Y,
): { x: number; y: number; z: number } {
  const x = page === 'left' ? -PAGE_WIDTH + u * PAGE_WIDTH : u * PAGE_WIDTH;
  const z = -PAGE_HEIGHT / 2 + v * PAGE_HEIGHT;
  return { x, y, z };
}

/**
 * Converts a NewspaperSection's normalized UV rectangle into a world-space
 * CameraFocusTarget centered on that section.
 */
export function sectionToFocusTarget(section: NewspaperSection): CameraFocusTarget {
  const centerU = section.rect.u + section.rect.w * 0.5;
  const centerV = section.rect.v + section.rect.h * 0.5;
  const worldCenter = pageUVToWorld(section.page, centerU, centerV, PAPER_REST_Y);

  return {
    sectionId: section.id,
    worldCenter,
    worldWidth: section.rect.w * PAGE_WIDTH,
    worldHeight: section.rect.h * PAGE_HEIGHT,
  };
}
