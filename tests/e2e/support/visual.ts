import { expect } from '@playwright/test';
import type { GeometryId, PhaseKind } from '../../../src/domain/breathing';
import {
  GEOMETRIES,
  getOrbLevel,
  getOrbRadius,
  getPointOnSide,
} from '../../../src/ui/theme';
import type { BreathingApp } from '../pages/BreathingApp';

/**
 * Asserts the glowing marker is on the expected side at the expected linear
 * progress. Expected coordinates come from the same pure geometry helpers the
 * app uses; the specs also assert a few hand-computed landmark values so a
 * systematic geometry error cannot slip through.
 */
export async function expectMarkerAt(
  app: BreathingApp,
  geometry: GeometryId,
  side: number,
  progress: number,
): Promise<void> {
  const point = getPointOnSide(GEOMETRIES[geometry], side, progress);
  await expect(app.breathVisual).toHaveAttribute('data-marker-side', String(side));
  await expect(app.breathVisual).toHaveAttribute('data-marker-progress', progress.toFixed(3));
  await expect(app.breathMarker).toHaveAttribute('data-marker-x', point.x.toFixed(2));
  await expect(app.breathMarker).toHaveAttribute('data-marker-y', point.y.toFixed(2));
}

/** Asserts the central breathing guide's level and radius for a phase at a given progress. */
export async function expectOrbAt(
  app: BreathingApp,
  geometry: GeometryId,
  kind: PhaseKind,
  progress: number,
): Promise<void> {
  const geo = GEOMETRIES[geometry];
  const level = getOrbLevel(kind, progress);
  const radius = getOrbRadius(geo, level);
  await expect(app.breathOrb).toHaveAttribute('data-orb-level', level.toFixed(3));
  await expect(app.breathOrb).toHaveAttribute('data-orb-radius', radius.toFixed(2));
  await expect(app.breathVisual).toHaveAttribute('data-orb-level', level.toFixed(3));
}

/** Total scrollable width never exceeds the viewport (no sideways scrolling). */
export async function horizontalOverflow(page: BreathingApp['page']): Promise<number> {
  return page.evaluate(() => {
    const root = document.documentElement;
    return Math.max(root.scrollWidth - root.clientWidth, document.body.scrollWidth - window.innerWidth);
  });
}
