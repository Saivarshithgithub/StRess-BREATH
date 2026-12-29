import { expect, test, type Page } from '@playwright/test';
import { BreathingApp } from './pages/BreathingApp';
import { advanceClock, installVirtualClock } from './support/clock';
import { expectMarkerAt, expectOrbAt } from './support/visual';

/**
 * Deterministic pacing suite. A virtual clock (see support/clock.ts) advances
 * time exactly and delivers one animation frame per jump, so every second,
 * phase boundary and completion instant can be asserted to the millisecond.
 */

async function open(page: Page): Promise<BreathingApp> {
  await installVirtualClock(page); // mutes the tone so no audio hardware is touched
  const app = new BreathingApp(page);
  await app.goto();
  return app;
}

const CUE: Record<string, string> = {
  inhale: 'Breathe in slowly',
  'hold-full': 'Stay soft and still',
  exhale: 'Let it go slowly',
  'hold-empty': 'Rest in the stillness',
};

test.describe('Reset Breathing — pacing engine in the browser', () => {
  test('4-Part Box: every second counts down while the marker walks one side and the guide breathes', async ({
    page,
  }) => {
    const app = await open(page);
    const geometry = 'square' as const;

    await app.start();

    // t = 0 — Inhale begins at the top-left corner, guide fully contracted.
    await app.expectPhase('inhale', 'Inhale', 4, '01:36', '1 / 6');
    await expect(app.phaseCue).toHaveText(CUE.inhale ?? '');
    await expect(app.liveAnnouncement).toHaveText('Inhale. Cycle 1 of 6.');
    await expectMarkerAt(app, geometry, 0, 0);
    await expectOrbAt(app, geometry, 'inhale', 0);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '98.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '98.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '46.00');
    await expect(app.breathSvg.locator('.shape-progress')).toHaveCount(0);

    // Inhale 4 → 3 → 2 → 1 s across the top edge; guide expands.
    await advanceClock(page, 1000);
    await app.expectPhase('inhale', 'Inhale', 3, '01:35', '1 / 6');
    await expectMarkerAt(app, geometry, 0, 0.25);
    await expectOrbAt(app, geometry, 'inhale', 0.25);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '189.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '98.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '57.13');
    // Glowing trail runs from the side's start vertex to the marker.
    await expect(app.breathSvg.locator('.shape-progress')).toHaveAttribute('x1', '98');
    await expect(app.breathSvg.locator('.shape-progress')).toHaveAttribute('y1', '98');
    await expect(app.breathSvg.locator('.shape-progress')).toHaveAttribute('x2', '189');
    await expect(app.breathSvg.locator('.shape-progress')).toHaveAttribute('y2', '98');

    await advanceClock(page, 1000);
    await app.expectPhase('inhale', 'Inhale', 2, '01:34', '1 / 6');
    await expectMarkerAt(app, geometry, 0, 0.5);
    await expectOrbAt(app, geometry, 'inhale', 0.5);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '280.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '84.00');

    await advanceClock(page, 1000);
    await app.expectPhase('inhale', 'Inhale', 1, '01:33', '1 / 6');
    await expectMarkerAt(app, geometry, 0, 0.75);
    await expectOrbAt(app, geometry, 'inhale', 0.75);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '371.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '110.87');

    // Hold Full: top-right corner, guide stays fully expanded for all 4 seconds.
    await advanceClock(page, 1000);
    await app.expectPhase('hold-full', 'Hold Full', 4, '01:32', '1 / 6');
    await expect(app.phaseCue).toHaveText(CUE['hold-full'] ?? '');
    await expect(app.liveAnnouncement).toHaveText('Hold Full. Cycle 1 of 6.');
    await expectMarkerAt(app, geometry, 1, 0);
    await expectOrbAt(app, geometry, 'hold-full', 0);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '462.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '98.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '122.00');
    // Progress resets on a new side, so no trail has been drawn yet.
    await expect(app.breathSvg.locator('.shape-progress')).toHaveCount(0);

    await advanceClock(page, 2000);
    await app.expectPhase('hold-full', 'Hold Full', 2, '01:30', '1 / 6');
    await expectMarkerAt(app, geometry, 1, 0.5);
    await expectOrbAt(app, geometry, 'hold-full', 0.5);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '462.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '280.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-level', '1.000');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '122.00');
    await expect(app.breathSvg.locator('.shape-progress')).toHaveAttribute('x1', '462');
    await expect(app.breathSvg.locator('.shape-progress')).toHaveAttribute('y1', '98');
    await expect(app.breathSvg.locator('.shape-progress')).toHaveAttribute('x2', '462');
    await expect(app.breathSvg.locator('.shape-progress')).toHaveAttribute('y2', '280');

    // Exhale: bottom-right corner; guide starts expanded and contracts.
    await advanceClock(page, 2000);
    await app.expectPhase('exhale', 'Exhale', 4, '01:28', '1 / 6');
    await expect(app.phaseCue).toHaveText(CUE.exhale ?? '');
    await expect(app.liveAnnouncement).toHaveText('Exhale. Cycle 1 of 6.');
    await expectMarkerAt(app, geometry, 2, 0);
    await expectOrbAt(app, geometry, 'exhale', 0);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '462.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '462.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '122.00');

    await advanceClock(page, 1000);
    await app.expectPhase('exhale', 'Exhale', 3, '01:27', '1 / 6');
    await expectMarkerAt(app, geometry, 2, 0.25);
    await expectOrbAt(app, geometry, 'exhale', 0.25);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '371.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '462.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '110.87');

    await advanceClock(page, 2000);
    await app.expectPhase('exhale', 'Exhale', 1, '01:25', '1 / 6');
    await expectMarkerAt(app, geometry, 2, 0.75);
    await expectOrbAt(app, geometry, 'exhale', 0.75);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '189.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '462.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '57.13');

    // Hold Empty: bottom-left corner; guide stays fully contracted for 4 seconds.
    await advanceClock(page, 1000);
    await app.expectPhase('hold-empty', 'Hold Empty', 4, '01:24', '1 / 6');
    await expect(app.phaseCue).toHaveText(CUE['hold-empty'] ?? '');
    await expect(app.liveAnnouncement).toHaveText('Hold Empty. Cycle 1 of 6.');
    await expectMarkerAt(app, geometry, 3, 0);
    await expectOrbAt(app, geometry, 'hold-empty', 0);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '98.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '462.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '46.00');

    await advanceClock(page, 2000);
    await app.expectPhase('hold-empty', 'Hold Empty', 2, '01:22', '1 / 6');
    await expectMarkerAt(app, geometry, 3, 0.5);
    await expectOrbAt(app, geometry, 'hold-empty', 0.5);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '98.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '280.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-level', '0.000');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '46.00');

    // Cycle 2 begins: back at the top-left with the cycle counter advanced.
    await advanceClock(page, 2000);
    await app.expectPhase('inhale', 'Inhale', 4, '01:20', '2 / 6');
    await expect(app.liveAnnouncement).toHaveText('Inhale. Cycle 2 of 6.');
    await expectMarkerAt(app, geometry, 0, 0);
    await expectOrbAt(app, geometry, 'inhale', 0);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '98.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '98.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '46.00');
  });

  test('3-Part Tactical: three phases trace the triangle clockwise with no empty hold', async ({
    page,
  }) => {
    const app = await open(page);
    const geometry = 'triangle' as const;

    await app.selectPattern('3-Part Tactical');
    await app.selectCycles(6);
    await expect(app.timeRemaining).toHaveText('01:12');
    await expect(app.phaseSteps).toHaveCount(3);

    await app.start();

    // Inhale descends the right edge from the apex to the bottom-right vertex.
    await app.expectPhase('inhale', 'Inhale', 4, '01:12', '1 / 6');
    await expectMarkerAt(app, geometry, 0, 0);
    await expectOrbAt(app, geometry, 'inhale', 0);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '280.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '40.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '38.00');

    await advanceClock(page, 2000);
    await app.expectPhase('inhale', 'Inhale', 2, '01:10', '1 / 6');
    await expectMarkerAt(app, geometry, 0, 0.5);
    await expectOrbAt(app, geometry, 'inhale', 0.5);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '383.93');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '220.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '64.00');

    // Hold Full crosses the base from right to left at full expansion.
    await advanceClock(page, 2000);
    await app.expectPhase('hold-full', 'Hold Full', 4, '01:08', '1 / 6');
    await expectMarkerAt(app, geometry, 1, 0);
    await expectOrbAt(app, geometry, 'hold-full', 0);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '487.85');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '400.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '90.00');

    // Exhale returns from the bottom-left vertex to the apex, contracting.
    await advanceClock(page, 4000);
    await app.expectPhase('exhale', 'Exhale', 4, '01:04', '1 / 6');
    await expectMarkerAt(app, geometry, 2, 0);
    await expectOrbAt(app, geometry, 'exhale', 0);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '72.15');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '400.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '90.00');

    await advanceClock(page, 2000);
    await app.expectPhase('exhale', 'Exhale', 2, '01:02', '1 / 6');
    await expectMarkerAt(app, geometry, 2, 0.5);
    await expectOrbAt(app, geometry, 'exhale', 0.5);
    // Midpoint of (72.15, 400) → (280, 40): 176.075, which rounds to 176.07
    // in IEEE-754 double formatting.
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '176.07');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '220.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '64.00');

    // 12 s per cycle: cycle 2 starts straight back at Inhale — no Hold Empty.
    await advanceClock(page, 2000);
    await app.expectPhase('inhale', 'Inhale', 4, '01:00', '2 / 6');
    await expectMarkerAt(app, geometry, 0, 0);
    await expectOrbAt(app, geometry, 'inhale', 0);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '280.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '40.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '38.00');

    // No step in the sequence is an empty hold, and only Inhale/Hold Full/Exhale
    // ever become active. Walk a full second cycle to prove it.
    expect(
      await app.phaseSteps.evaluateAll((steps) => steps.map((step) => step.getAttribute('data-kind'))),
    ).toEqual(['inhale', 'hold-full', 'exhale']);
    await advanceClock(page, 4000);
    await expect(app.activePhaseStep).toHaveAttribute('data-kind', 'hold-full');
    await advanceClock(page, 4000);
    await expect(app.activePhaseStep).toHaveAttribute('data-kind', 'exhale');
    await advanceClock(page, 2000);
    await expect(app.activePhaseStep).toHaveAttribute('data-kind', 'exhale');
    await advanceClock(page, 2000);
    await app.expectPhase('inhale', 'Inhale', 4, '00:48', '3 / 6');
    await expect(app.activePhaseStep).toHaveAttribute('data-kind', 'inhale');
  });

  test('Pause freezes the marker, countdown and remaining time; Resume continues from the same instant', async ({
    page,
  }) => {
    const app = await open(page);

    await app.start();
    await advanceClock(page, 1500);

    // t = 1.5 s: Inhale 3 s left on the clock, marker 37.5 % along the top edge.
    await app.expectPhase('inhale', 'Inhale', 3, '01:35', '1 / 6');
    await expectMarkerAt(app, 'square', 0, 0.375);
    await expectOrbAt(app, 'square', 'inhale', 0.375);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '234.50');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '69.46');

    await app.pause();

    await expect(app.sessionStatus).toHaveText('Paused');
    await expect(app.stage).toHaveAttribute('data-status', 'paused');
    await expect(app.liveAnnouncement).toHaveText('Paused in Inhale.');
    await app.expectPhase('inhale', 'Inhale', 3, '01:35', '1 / 6');
    await expect(app.phaseCue).toHaveText('Paused · resume when ready');
    await expectMarkerAt(app, 'square', 0, 0.375);
    await expectOrbAt(app, 'square', 'inhale', 0.375);

    // Ten seconds pass while paused: nothing moves.
    await advanceClock(page, 10_000);
    await expect(app.sessionStatus).toHaveText('Paused');
    await expect(app.primaryButton).toHaveText('Resume');
    await expect(app.stage).toHaveAttribute('data-status', 'paused');
    await app.expectPhase('inhale', 'Inhale', 3, '01:35', '1 / 6');
    await expectMarkerAt(app, 'square', 0, 0.375);
    await expectOrbAt(app, 'square', 'inhale', 0.375);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '234.50');

    // Resume: still 1.5 s elapsed at the instant of resuming.
    await app.resume();
    await expect(app.sessionStatus).toHaveText('Breathing');
    await expect(app.stage).toHaveAttribute('data-status', 'running');
    await expect(app.phaseCue).toHaveText(CUE.inhale ?? '');
    await app.expectPhase('inhale', 'Inhale', 3, '01:35', '1 / 6');
    await expectMarkerAt(app, 'square', 0, 0.375);

    await advanceClock(page, 500);
    await app.expectPhase('inhale', 'Inhale', 2, '01:34', '1 / 6');
    await expectMarkerAt(app, 'square', 0, 0.5);
    await expectOrbAt(app, 'square', 'inhale', 0.5);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '280.00');

    // A full minute paused mid-phase must not count toward the session.
    await app.pause();
    await advanceClock(page, 60_000);
    await app.expectPhase('inhale', 'Inhale', 2, '01:34', '1 / 6');
    await expectMarkerAt(app, 'square', 0, 0.5);
    await expectOrbAt(app, 'square', 'inhale', 0.5);

    await app.resume();
    await advanceClock(page, 2000);

    // Active elapsed is exactly 1.5 + 0.5 + 2.0 = 4.0 s → Hold Full begins.
    await app.expectPhase('hold-full', 'Hold Full', 4, '01:32', '1 / 6');
    await expectMarkerAt(app, 'square', 1, 0);
    await expectOrbAt(app, 'square', 'hold-full', 0);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '462.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '98.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '122.00');
  });

  test('cycle goal completes on the exact final millisecond, offers Start again and resets cleanly', async ({
    page,
  }) => {
    const app = await open(page);
    const geometry = 'triangle' as const;

    // 4 tactical cycles at 3 s per phase = 36 s.
    await app.selectPattern('3-Part Tactical');
    await app.selectDuration(3);
    await app.selectCycles(4);
    await expect(app.cycleProgress).toHaveText('1 / 4');
    await expect(app.sessionTotal).toHaveText('00:36 total');
    await expect(app.timeRemaining).toHaveText('00:36');

    await app.start();

    await app.expectPhase('inhale', 'Inhale', 3, '00:36', '1 / 4');
    await expect(app.liveAnnouncement).toHaveText('Inhale. Cycle 1 of 4.');
    await expectMarkerAt(app, geometry, 0, 0);
    await expectOrbAt(app, geometry, 'inhale', 0);
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '38.00');

    await advanceClock(page, 3000);
    await app.expectPhase('hold-full', 'Hold Full', 3, '00:33', '1 / 4');
    await expectMarkerAt(app, geometry, 1, 0);

    await advanceClock(page, 6000);
    await app.expectPhase('inhale', 'Inhale', 3, '00:27', '2 / 4');
    await expectMarkerAt(app, geometry, 0, 0);

    // 35 s: last second of the final cycle (Exhale runs 6–9 s into the cycle).
    await advanceClock(page, 26_000);
    await app.expectPhase('exhale', 'Exhale', 1, '00:01', '4 / 4');
    await expect(app.liveAnnouncement).toHaveText('Exhale. Cycle 4 of 4.');
    await expectMarkerAt(app, geometry, 2, 2 / 3);
    await expectOrbAt(app, geometry, 'exhale', 2 / 3);
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '51.00');

    // One millisecond before the end: still breathing, still showing 00:01.
    await advanceClock(page, 999);
    await expect(app.sessionStatus).toHaveText('Breathing');
    await app.expectPhase('exhale', 'Exhale', 1, '00:01', '4 / 4');
    // 2999 / 3000 through the final Exhale: the marker is almost at the apex.
    await expectMarkerAt(app, geometry, 2, 2999 / 3000);
    await expectOrbAt(app, geometry, 'exhale', 2999 / 3000);

    // The exact end: completion, final HUD state, controls unlocked.
    await advanceClock(page, 1);
    await expect(app.sessionStatus).toHaveText('Complete');
    await expect(app.stage).toHaveAttribute('data-status', 'completed');
    await expect(app.centerTitle).toHaveText('You’re reset.');
    await expect(app.primaryButton).toHaveText('Start again');
    await expect(app.resetButton).toBeEnabled();
    await expect(app.phaseLabel).toHaveCount(0);
    await expect(app.phaseCount).toHaveCount(0);
    await expect(app.activePhaseStep).toHaveCount(0);
    await expect(app.timeRemaining).toHaveText('00:00');
    await expect(app.cycleProgress).toHaveText('4 / 4');
    await expect(app.liveAnnouncement).toHaveText('Session complete.');
    await expect(app.patternFieldset).not.toHaveAttribute('disabled', '');
    await expect(app.patternRadio('3-Part Tactical')).toBeEnabled();
    // The last phase (Exhale) ends at the apex; the guide settles contracted.
    await expectMarkerAt(app, geometry, 2, 1);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '280.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '40.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-level', '0.000');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '38.00');

    // Completed sessions stay completed no matter how much time passes.
    await advanceClock(page, 5000);
    await expect(app.sessionStatus).toHaveText('Complete');
    await expect(app.centerTitle).toHaveText('You’re reset.');
    await expect(app.timeRemaining).toHaveText('00:00');
    await expect(app.cycleProgress).toHaveText('4 / 4');

    // Start again restarts from zero with the same settings.
    await app.startAgain();
    await expect(app.stage).toHaveAttribute('data-status', 'running');
    await expect(app.sessionStatus).toHaveText('Breathing');
    await app.expectPhase('inhale', 'Inhale', 3, '00:36', '1 / 4');
    await expect(app.liveAnnouncement).toHaveText('Inhale. Cycle 1 of 4.');
    await expectMarkerAt(app, geometry, 0, 0);
    await expectOrbAt(app, geometry, 'inhale', 0);
    await expect(app.patternFieldset).toHaveAttribute('disabled', '');

    await advanceClock(page, 3000);
    await app.expectPhase('hold-full', 'Hold Full', 3, '00:33', '1 / 4');
    await expectMarkerAt(app, geometry, 1, 0);

    // Reset returns to idle with the chosen setup intact.
    await app.reset();
    await expect(app.sessionStatus).toHaveText('Ready');
    await expect(app.stage).toHaveAttribute('data-status', 'idle');
    await app.expectIdle('Ready');
    await expect(app.resetButton).toBeDisabled();
    await expect(app.timeRemaining).toHaveText('00:36');
    await expect(app.cycleProgress).toHaveText('1 / 4');
    await expect(app.liveAnnouncement).toHaveText(
      'Ready. 3-Part Tactical, 3 seconds per phase.',
    );
    await expect(app.patternFieldset).not.toHaveAttribute('disabled', '');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '38.00');
    await expectMarkerAt(app, geometry, 0, 0);
  });

  test('a 1-minute time goal runs to the exact boundary and ends with a partial final cycle', async ({
    page,
  }) => {
    const app = await open(page);
    const geometry = 'square' as const;

    await app.selectMode('By time');
    await app.selectMinutes(1);
    await expect(app.sessionTotal).toHaveText('01:00 total');
    await expect(app.cycleProgress).toHaveText('1 / 4');

    await app.start();
    await app.expectPhase('inhale', 'Inhale', 4, '01:00', '1 / 4');

    // 59 s: 3 full 16 s cycles (48 s) + 11 s → Exhale (8–12 s), 75 % through.
    await advanceClock(page, 59_000);
    await app.expectPhase('exhale', 'Exhale', 1, '00:01', '4 / 4');
    await expectMarkerAt(app, geometry, 2, 0.75);
    await expectOrbAt(app, geometry, 'exhale', 0.75);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '189.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '462.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '57.13');

    await advanceClock(page, 999);
    await expect(app.sessionStatus).toHaveText('Breathing');
    await app.expectPhase('exhale', 'Exhale', 1, '00:01', '4 / 4');
    // 3999 / 4000 through the final Exhale: the marker has nearly reached the corner.
    await expectMarkerAt(app, geometry, 2, 3999 / 4000);
    await expectOrbAt(app, geometry, 'exhale', 3999 / 4000);

    await advanceClock(page, 1);
    await expect(app.sessionStatus).toHaveText('Complete');
    await expect(app.stage).toHaveAttribute('data-status', 'completed');
    await expect(app.centerTitle).toHaveText('You’re reset.');
    await expect(app.primaryButton).toHaveText('Start again');
    await expect(app.timeRemaining).toHaveText('00:00');
    // 60 s never spills into a fifth cycle.
    await expect(app.cycleProgress).toHaveText('4 / 4');
    await expect(app.phaseLabel).toHaveCount(0);
    await expect(app.liveAnnouncement).toHaveText('Session complete.');
    await expect(app.patternFieldset).not.toHaveAttribute('disabled', '');
    // The truncated cycle ended after Exhale, at the bottom-left corner.
    await expectMarkerAt(app, geometry, 2, 1);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '98.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '462.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-level', '0.000');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '46.00');

    await app.reset();
    await expect(app.sessionStatus).toHaveText('Ready');
    await app.expectIdle('Ready');
    await expect(app.timeRemaining).toHaveText('01:00');
    await expect(app.sessionTotal).toHaveText('01:00 total');
    await expect(app.cycleProgress).toHaveText('1 / 4');
    await expect(app.modeRadio('By time')).toBeChecked();
    await expect(app.minutesRadio(1)).toBeChecked();
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '98.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '98.00');
  });

  test('reduced motion steps the marker and guide once per second while the timer stays exact', async ({
    page,
  }) => {
    const app = await open(page);
    const geometry = 'square' as const;

    const animationOf = (selector: string) =>
      page.evaluate((target) => {
        const element = document.querySelector(target);
        return element ? getComputedStyle(element).animationName : 'missing';
      }, selector);

    // ---------------------------------------------------- Motion allowed
    await app.start();
    await expect(await animationOf('.marker__halo')).toBe('marker-pulse');
    expect(await animationOf('.ambient__orb--one')).toBe('drift-one');

    await advanceClock(page, 1200);
    await app.expectPhase('inhale', 'Inhale', 3, '01:35', '1 / 6');
    // Continuous: 1.2 s / 4 s = 0.300.
    await expectMarkerAt(app, geometry, 0, 0.3);
    await expectOrbAt(app, geometry, 'inhale', 0.3);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '207.20');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '61.66');
    await expect(app.breathVisual).toHaveAttribute('data-marker-progress', '0.300');

    await app.reset();
    await app.expectIdle('Ready');

    // ---------------------------------------------------- Reduced motion on
    await app.motionSwitch.click();
    await expect(app.motionSwitch).toHaveAttribute('aria-checked', 'true');
    await expect(app.app).toHaveAttribute('data-reduced-motion', 'true');
    await expect(app.stage).toHaveAttribute('data-reduced-motion', 'true');
    expect(await animationOf('.ambient__orb--one')).toBe('none');
    expect(
      await page.evaluate(() => window.localStorage.getItem('reset-breathing:reduced-motion')),
    ).toBe('true');

    await app.start();
    expect(await animationOf('.marker__halo')).toBe('none');
    await expect(app.phaseCount).toHaveText('4');

    // 1.2 s → quantised to 0.25 (one step per whole second), timer still 3 s / 01:35.
    await advanceClock(page, 1200);
    await app.expectPhase('inhale', 'Inhale', 3, '01:35', '1 / 6');
    await expectMarkerAt(app, geometry, 0, 0.25);
    await expectOrbAt(app, geometry, 'inhale', 0.25);
    await expect(app.breathVisual).toHaveAttribute('data-marker-progress', '0.250');
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '189.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '57.13');

    // 1.9 s → still on the same step (0.25); the clock keeps counting down.
    await advanceClock(page, 700);
    await app.expectPhase('inhale', 'Inhale', 3, '01:35', '1 / 6');
    await expectMarkerAt(app, geometry, 0, 0.25);
    await expectOrbAt(app, geometry, 'inhale', 0.25);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '189.00');

    // 2.1 s → second step (0.50); 2 s left, 01:34 remaining.
    await advanceClock(page, 200);
    await app.expectPhase('inhale', 'Inhale', 2, '01:34', '1 / 6');
    await expectMarkerAt(app, geometry, 0, 0.5);
    await expectOrbAt(app, geometry, 'inhale', 0.5);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '280.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '84.00');

    // 3.0 s → third step (0.75); 1 s left, 01:33 remaining.
    await advanceClock(page, 900);
    await app.expectPhase('inhale', 'Inhale', 1, '01:33', '1 / 6');
    await expectMarkerAt(app, geometry, 0, 0.75);
    await expectOrbAt(app, geometry, 'inhale', 0.75);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '371.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '110.87');

    // 4.0 s → Hold Full starts at step 0 on the right edge, guide fully expanded.
    await advanceClock(page, 1000);
    await app.expectPhase('hold-full', 'Hold Full', 4, '01:32', '1 / 6');
    await expectMarkerAt(app, geometry, 1, 0);
    await expectOrbAt(app, geometry, 'hold-full', 0);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '462.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '98.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '122.00');

    // 5.5 s → marker steps to 0.25 of the right edge; guide stays fully expanded.
    await advanceClock(page, 1500);
    await app.expectPhase('hold-full', 'Hold Full', 3, '01:31', '1 / 6');
    await expectMarkerAt(app, geometry, 1, 0.25);
    await expectOrbAt(app, geometry, 'hold-full', 0.25);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '462.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '189.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-level', '1.000');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '122.00');

    // Switching motion back off mid-session resumes smooth movement immediately.
    await app.motionSwitch.click();
    await expect(app.motionSwitch).toHaveAttribute('aria-checked', 'false');
    await expect(app.app).toHaveAttribute('data-reduced-motion', 'false');
    expect(await animationOf('.marker__halo')).toBe('marker-pulse');

    await advanceClock(page, 500);
    await app.expectPhase('hold-full', 'Hold Full', 2, '01:30', '1 / 6');
    await expectMarkerAt(app, geometry, 1, 0.5);
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '462.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '280.00');
    await expect(app.breathOrb).toHaveAttribute('data-orb-level', '1.000');
  });
});
