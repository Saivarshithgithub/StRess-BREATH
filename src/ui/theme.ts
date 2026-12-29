import type { GeometryId, PhaseKind, TimerStatus } from '../domain/breathing';

export interface PhaseTheme {
  readonly accent: string;
  readonly rgb: string;
}

/** Calm, low-saturation phase hues that stay legible over the deep navy surface. */
export const PHASE_THEMES: Record<PhaseKind, PhaseTheme> = {
  inhale: { accent: '#74ebdd', rgb: '116, 235, 221' },
  'hold-full': { accent: '#90bcff', rgb: '144, 188, 255' },
  exhale: { accent: '#f2c97d', rgb: '242, 201, 125' },
  'hold-empty': { accent: '#b7a5ff', rgb: '183, 165, 255' },
};

export const IDLE_THEME: PhaseTheme = { accent: '#74ebdd', rgb: '116, 235, 221' };
export const COMPLETE_THEME: PhaseTheme = { accent: '#9af2e7', rgb: '154, 242, 231' };

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Geometry {
  readonly id: GeometryId;
  readonly vertices: readonly Point[];
  readonly closedPath: string;
  readonly orbMin: number;
  readonly orbMax: number;
  readonly guideRadius: number;
  readonly haloRadius: number;
}

const CENTER = 280;

/** Closed square: one side per Box phase, clockwise from top-left. */
const SQUARE_VERTICES: readonly Point[] = [
  { x: 98, y: 98 },
  { x: 462, y: 98 },
  { x: 462, y: 462 },
  { x: 98, y: 462 },
];

/** Closed equilateral triangle: one side per Tactical phase, clockwise from the apex. */
const TRIANGLE_VERTICES: readonly Point[] = [
  { x: CENTER, y: 40 },
  { x: 487.85, y: 400 },
  { x: 72.15, y: 400 },
];

function toClosedPath(vertices: readonly Point[]): string {
  const [first, ...rest] = vertices;
  if (first === undefined) {
    return '';
  }
  const moves = rest.map((point) => `L ${point.x} ${point.y}`).join(' ');
  return `M ${first.x} ${first.y} ${moves} Z`;
}

export const GEOMETRIES: Record<GeometryId, Geometry> = {
  square: {
    id: 'square',
    vertices: SQUARE_VERTICES,
    closedPath: toClosedPath(SQUARE_VERTICES),
    orbMin: 46,
    orbMax: 122,
    guideRadius: 137,
    haloRadius: 174,
  },
  triangle: {
    id: 'triangle',
    vertices: TRIANGLE_VERTICES,
    closedPath: toClosedPath(TRIANGLE_VERTICES),
    orbMin: 38,
    orbMax: 90,
    guideRadius: 104,
    haloRadius: 128,
  },
};

export function getPhaseTheme(phase: PhaseKind | null, status: TimerStatus): PhaseTheme {
  if (status === 'completed') {
    return COMPLETE_THEME;
  }
  if (phase !== null && (status === 'running' || status === 'paused')) {
    return PHASE_THEMES[phase];
  }
  return IDLE_THEME;
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/** Gentle sine ease for the breathing guide; the marker stays linear and steady. */
export function easeInOutSine(t: number): number {
  const clamped = clamp01(t);
  return (1 - Math.cos(Math.PI * clamped)) / 2;
}

/**
 * 0 = fully contracted, 1 = fully expanded.
 * Inhale expands, Hold Full stays expanded, Exhale contracts, Hold Empty stays contracted.
 */
export function getOrbLevel(kind: PhaseKind, progress: number): number {
  switch (kind) {
    case 'inhale':
      return easeInOutSine(progress);
    case 'hold-full':
      return 1;
    case 'exhale':
      return 1 - easeInOutSine(progress);
    case 'hold-empty':
      return 0;
  }
}

export function getOrbRadius(geometry: Geometry, level: number): number {
  return lerp(geometry.orbMin, geometry.orbMax, clamp01(level));
}

/** Linear point along a side of the closed shape: t=0 at the start vertex, t=1 at the end. */
export function getPointOnSide(geometry: Geometry, sideIndex: number, t: number): Point {
  const count = geometry.vertices.length;
  const startIndex = ((sideIndex % count) + count) % count;
  const start = geometry.vertices[startIndex];
  const end = geometry.vertices[(startIndex + 1) % count];
  if (start === undefined || end === undefined) {
    return { x: CENTER, y: CENTER };
  }
  const progress = clamp01(t);
  return {
    x: lerp(start.x, end.x, progress),
    y: lerp(start.y, end.y, progress),
  };
}
