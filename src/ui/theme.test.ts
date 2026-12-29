import { describe, expect, it } from 'vitest';
import {
  COMPLETE_THEME,
  GEOMETRIES,
  IDLE_THEME,
  PHASE_THEMES,
  easeInOutSine,
  getOrbLevel,
  getOrbRadius,
  getPhaseTheme,
  getPointOnSide,
} from './theme';

describe('breathing geometry', () => {
  it('builds a closed square with four sides for Box', () => {
    const square = GEOMETRIES.square;
    expect(square.vertices).toHaveLength(4);
    expect(square.closedPath.endsWith('Z')).toBe(true);
    expect(square.closedPath.match(/L /g)).toHaveLength(3);

    // Side 0 is the top edge, traversed left to right.
    expect(getPointOnSide(square, 0, 0)).toEqual({ x: 98, y: 98 });
    expect(getPointOnSide(square, 0, 0.5)).toEqual({ x: 280, y: 98 });
    // Side 3 wraps back to the start vertex, closing the square.
    expect(getPointOnSide(square, 3, 1)).toEqual({ x: 98, y: 98 });
  });

  it('builds a closed triangle with three sides for Tactical', () => {
    const triangle = GEOMETRIES.triangle;
    expect(triangle.vertices).toHaveLength(3);
    expect(triangle.closedPath.endsWith('Z')).toBe(true);
    expect(triangle.closedPath.match(/L /g)).toHaveLength(2);

    // Side 0 descends from the apex to the bottom-right vertex.
    expect(getPointOnSide(triangle, 0, 0)).toEqual({ x: 280, y: 40 });
    expect(getPointOnSide(triangle, 2, 1)).toEqual({ x: 280, y: 40 });
  });

  it('moves the marker linearly along each side', () => {
    const square = GEOMETRIES.square;
    const quarter = getPointOnSide(square, 1, 0.25);
    const half = getPointOnSide(square, 1, 0.5);
    expect(quarter).toEqual({ x: 462, y: 189 });
    expect(half).toEqual({ x: 462, y: 280 });

    // Clamps out-of-range progress to the side's endpoints.
    expect(getPointOnSide(square, 1, -2)).toEqual({ x: 462, y: 98 });
    expect(getPointOnSide(square, 1, 5)).toEqual({ x: 462, y: 462 });
  });
});

describe('breathing guide behaviour', () => {
  it('expands on Inhale, stays expanded on Hold Full, contracts on Exhale and stays contracted on Hold Empty', () => {
    expect(easeInOutSine(0)).toBe(0);
    expect(easeInOutSine(0.5)).toBeCloseTo(0.5);
    expect(easeInOutSine(1)).toBe(1);

    expect(getOrbLevel('inhale', 0)).toBe(0);
    expect(getOrbLevel('inhale', 0.25)).toBeLessThan(getOrbLevel('inhale', 0.5));
    expect(getOrbLevel('inhale', 0.5)).toBeLessThan(getOrbLevel('inhale', 0.75));
    expect(getOrbLevel('inhale', 1)).toBeCloseTo(1);

    for (const progress of [0, 0.1, 0.5, 0.99, 1]) {
      expect(getOrbLevel('hold-full', progress)).toBe(1);
      expect(getOrbLevel('hold-empty', progress)).toBe(0);
    }

    expect(getOrbLevel('exhale', 0)).toBeCloseTo(1);
    expect(getOrbLevel('exhale', 0.5)).toBeCloseTo(0.5);
    expect(getOrbLevel('exhale', 1)).toBeCloseTo(0);
  });

  it('maps orb level between the contracted and expanded radius bounds', () => {
    const square = GEOMETRIES.square;
    expect(getOrbRadius(square, 0)).toBe(square.orbMin);
    expect(getOrbRadius(square, 1)).toBe(square.orbMax);
    expect(getOrbRadius(square, 0.5)).toBe((square.orbMin + square.orbMax) / 2);
    // Clamps outside 0..1.
    expect(getOrbRadius(square, -3)).toBe(square.orbMin);
    expect(getOrbRadius(square, 4)).toBe(square.orbMax);
  });

  it('picks idle / phase / completion themes only in the right status', () => {
    expect(getPhaseTheme(null, 'idle')).toEqual(IDLE_THEME);
    expect(getPhaseTheme('inhale', 'idle')).toEqual(IDLE_THEME);
    expect(getPhaseTheme('inhale', 'running')).toEqual(PHASE_THEMES.inhale);
    expect(getPhaseTheme('exhale', 'paused')).toEqual(PHASE_THEMES.exhale);
    expect(getPhaseTheme('hold-full', 'completed')).toEqual(COMPLETE_THEME);
  });
});
