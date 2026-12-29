import { expect, test } from '@playwright/test';
import { COMFORT_NOTE_TEXT } from '../../src/content';
import { BreathingApp } from './pages/BreathingApp';
import { horizontalOverflow } from './support/visual';

const VIEWPORTS = [
  { label: 'small phone', width: 320, height: 640 },
  { label: 'phone', width: 390, height: 844 },
  { label: 'large phone', width: 430, height: 932 },
  { label: 'tablet', width: 768, height: 1024 },
  { label: 'small laptop', width: 1024, height: 768 },
  { label: 'laptop', width: 1280, height: 800 },
  { label: 'desktop', width: 1440, height: 900 },
] as const;

test.describe('Reset Breathing — defaults, setup and comfort', () => {
  test('opens idle with 4-Part Box, 4-second phases, 6 cycles and one quiet comfort note', async ({
    page,
  }) => {
    const app = new BreathingApp(page);
    await app.goto();

    await expect(page).toHaveTitle('Reset — Paced Breathing');
    await expect(page.getByText('RESET', { exact: true })).toBeVisible();
    await expect(page.getByText('Paced Breathing', { exact: true })).toBeVisible();

    // Pattern, phase length and session length defaults.
    await expect(app.patternRadio('4-Part Box')).toBeChecked();
    await expect(app.patternRadio('3-Part Tactical')).not.toBeChecked();
    await expect(app.durationRadio(4)).toBeChecked();
    await expect(app.modeRadio('By cycles')).toBeChecked();
    await expect(app.cycleRadio(6)).toBeChecked();
    await expect(app.minutesRadio(1)).toHaveCount(0);

    // HUD and centre display while idle.
    await expect(app.patternSummary).toHaveText('4-Part Box');
    await expect(app.cycleProgress).toHaveText('1 / 6');
    await expect(app.timeRemaining).toHaveText('01:36');
    await expect(app.sessionTotal).toHaveText('01:36 total');
    await expect(app.sessionStatus).toHaveText('Ready');
    await expect(app.centerTitle).toHaveText('Ready');
    await expect(app.phaseLabel).toHaveCount(0);
    await expect(app.stage).toHaveAttribute('data-status', 'idle');
    await expect(app.liveAnnouncement).toHaveText('Ready. 4-Part Box, 4 seconds per phase.');

    // Closed square, contracted guide, marker parked at the top-left corner.
    await expect(app.breathSvg).toHaveAttribute('data-geometry', 'square');
    await expect(app.shapeBase).toHaveAttribute('d', 'M 98 98 L 462 98 L 462 462 L 98 462 Z');
    await expect(app.shapeBase).toHaveAttribute('d', /Z$/);
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '46.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-x', '98.00');
    await expect(app.breathMarker).toHaveAttribute('data-marker-y', '98.00');

    // Four phases in Box order, each shown with its phase length.
    await expect(app.phaseSteps).toHaveCount(4);
    expect(
      await app.phaseSteps.evaluateAll((steps) => steps.map((step) => step.getAttribute('data-kind'))),
    ).toEqual(['inhale', 'hold-full', 'exhale', 'hold-empty']);
    for (const step of await app.phaseSteps.all()) {
      await expect(step).toContainText('4s');
    }

    // Controls.
    await expect(app.primaryButton).toHaveText('Start');
    await expect(app.primaryButton).toBeEnabled();
    await expect(app.resetButton).toBeDisabled();
    await expect(app.patternFieldset).not.toHaveAttribute('disabled', '');

    // Exactly one quiet, dismissible comfort note with the required copy.
    await expect(page.getByRole('note')).toHaveCount(1);
    await app.expectComfortNoteVisible();
    await expect(app.comfortNoteText).toHaveText(COMFORT_NOTE_TEXT);
    await expect(app.dismissNoteButton).toBeVisible();
    await expect(app.dismissNoteButton).toBeEnabled();

    // Comfort switches.
    await expect(app.motionSwitch).toHaveAttribute('aria-checked', 'false');
    await expect(app.toneSwitch).toHaveAttribute('aria-checked', 'true');

    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  test('3-Part Tactical draws a triangle with three phases and no empty hold', async ({ page }) => {
    const app = new BreathingApp(page);
    await app.goto();

    await app.selectPattern('3-Part Tactical');

    await expect(app.patternSummary).toHaveText('3-Part Tactical');
    await expect(app.breathSvg).toHaveAttribute('data-geometry', 'triangle');
    await expect(app.shapeBase).toHaveAttribute('d', 'M 280 40 L 487.85 400 L 72.15 400 Z');
    await expect(app.patternFieldset).toContainText('Triangle path');

    await expect(app.phaseSteps).toHaveCount(3);
    expect(
      await app.phaseSteps.evaluateAll((steps) => steps.map((step) => step.getAttribute('data-kind'))),
    ).toEqual(['inhale', 'hold-full', 'exhale']);
    await expect(app.phaseSequence).not.toContainText('Hold Empty');
    await expect(app.phaseSequence).not.toContainText('3-Part Tactical');

    // 6 cycles × 3 phases × 4 s = 72 s.
    await expect(app.timeRemaining).toHaveText('01:12');
    await expect(app.sessionTotal).toHaveText('01:12 total');
    await expect(app.cycleProgress).toHaveText('1 / 6');
    await expect(app.breathOrb).toHaveAttribute('data-orb-radius', '38.00');

    // Switching back restores the four-part square.
    await app.selectPattern('4-Part Box');
    await expect(app.patternSummary).toHaveText('4-Part Box');
    await expect(app.breathSvg).toHaveAttribute('data-geometry', 'square');
    await expect(app.phaseSteps).toHaveCount(4);
    await expect(app.phaseSequence).toContainText('Hold Empty');
    await expect(app.timeRemaining).toHaveText('01:36');
  });

  test('phase length 3s / 4s / 5s recomputes totals for both patterns', async ({ page }) => {
    const app = new BreathingApp(page);
    await app.goto();

    await expect(app.sessionTotal).toHaveText('01:36 total');

    await app.selectDuration(3);
    await expect(app.sessionTotal).toHaveText('01:12 total');
    await expect(app.timeRemaining).toHaveText('01:12');
    for (const step of await app.phaseSteps.all()) {
      await expect(step).toContainText('3s');
    }

    await app.selectDuration(5);
    await expect(app.sessionTotal).toHaveText('02:00 total');
    await expect(app.timeRemaining).toHaveText('02:00');
    for (const step of await app.phaseSteps.all()) {
      await expect(step).toContainText('5s');
    }

    await app.selectPattern('3-Part Tactical');
    await expect(app.durationRadio(5)).toBeChecked();
    // 6 cycles × 3 phases × 5 s = 90 s.
    await expect(app.sessionTotal).toHaveText('01:30 total');
    await expect(app.timeRemaining).toHaveText('01:30');

    await app.selectDuration(4);
    // 6 cycles × 3 phases × 4 s = 72 s.
    await expect(app.sessionTotal).toHaveText('01:12 total');

    await app.selectDuration(3);
    // 6 cycles × 3 phases × 3 s = 54 s.
    await expect(app.sessionTotal).toHaveText('00:54 total');
    await expect(app.timeRemaining).toHaveText('00:54');
  });

  test('cycle goals 4, 6 and 10 update the cycle counter and remaining time', async ({ page }) => {
    const app = new BreathingApp(page);
    await app.goto();

    await app.selectCycles(4);
    await expect(app.cycleProgress).toHaveText('1 / 4');
    await expect(app.timeRemaining).toHaveText('01:04');

    await app.selectCycles(10);
    await expect(app.cycleProgress).toHaveText('1 / 10');
    await expect(app.timeRemaining).toHaveText('02:40');

    await app.selectCycles(6);
    await expect(app.cycleProgress).toHaveText('1 / 6');
    await expect(app.timeRemaining).toHaveText('01:36');

    // 10 tactical cycles at 5s = 150 s = 02:30.
    await app.selectPattern('3-Part Tactical');
    await app.selectDuration(5);
    await app.selectCycles(10);
    await expect(app.cycleProgress).toHaveText('1 / 10');
    await expect(app.timeRemaining).toHaveText('02:30');
  });

  test('time goals 1, 2 and 5 minutes run to the exact boundary and restore cycle choices', async ({
    page,
  }) => {
    const app = new BreathingApp(page);
    await app.goto();

    await app.selectMode('By time');
    await expect(app.minutesRadio(1)).toBeChecked();
    await expect(app.sessionTotal).toHaveText('01:00 total');
    await expect(app.timeRemaining).toHaveText('01:00');
    // Box 4s: 16 s per cycle → 60 s = 3 full cycles + 12 s → 4 displayed cycles.
    await expect(app.cycleProgress).toHaveText('1 / 4');
    await expect(app.cycleRadio(6)).toHaveCount(0);

    await app.selectMinutes(2);
    await expect(app.sessionTotal).toHaveText('02:00 total');
    await expect(app.timeRemaining).toHaveText('02:00');
    await expect(app.cycleProgress).toHaveText('1 / 8');

    await app.selectMinutes(5);
    await expect(app.sessionTotal).toHaveText('05:00 total');
    await expect(app.timeRemaining).toHaveText('05:00');
    // 300 s / 16 s = 18.75 → 19 cycles.
    await expect(app.cycleProgress).toHaveText('1 / 19');

    // Tactical 5s: 15 s per cycle → 5 minutes is exactly 20 cycles.
    await app.selectPattern('3-Part Tactical');
    await app.selectDuration(5);
    await expect(app.timeRemaining).toHaveText('05:00');
    await expect(app.cycleProgress).toHaveText('1 / 20');

    // Box 3s: 12 s per cycle → 1 minute is exactly 5 cycles.
    await app.selectPattern('4-Part Box');
    await app.selectDuration(3);
    await app.selectMinutes(1);
    await expect(app.timeRemaining).toHaveText('01:00');
    await expect(app.cycleProgress).toHaveText('1 / 5');

    // Choosing 2 minutes again then returning to cycles keeps both selections.
    await app.selectMinutes(2);
    await app.selectMode('By cycles');
    await expect(app.cycleRadio(6)).toBeChecked();
    // 6 cycles × 4 phases × 3 s = 72 s.
    await expect(app.timeRemaining).toHaveText('01:12');
    await expect(app.cycleProgress).toHaveText('1 / 6');

    await app.selectMode('By time');
    await expect(app.minutesRadio(2)).toBeChecked();
    await expect(app.timeRemaining).toHaveText('02:00');
  });

  test('Start, Pause, Resume and Reset drive the guide and lock settings while active', async ({
    page,
  }) => {
    const app = new BreathingApp(page);
    await app.goto();

    // Keep audio hardware out of this UI lifecycle test and use 5-second phases
    // so the real-time clicks below always stay inside the first Inhale.
    await app.toneSwitch.click();
    await expect(app.toneSwitch).toHaveAttribute('aria-checked', 'false');
    await app.selectDuration(5);
    await expect(app.timeRemaining).toHaveText('02:00');

    // ---------------------------------------------------------------- Start
    await app.start();

    await expect(app.sessionStatus).toHaveText('Breathing');
    await expect(app.primaryButton).toHaveText('Pause');
    await expect(app.resetButton).toBeEnabled();
    await expect(app.stage).toHaveAttribute('data-status', 'running');
    await expect(app.phaseLabel).toHaveText('Inhale');
    await expect(app.phaseCount).toHaveText(/^[1-5]$/);
    await expect(app.phaseCue).toHaveText('Breathe in slowly');
    await expect(app.activePhaseStep).toHaveAttribute('data-kind', 'inhale');
    await expect(app.activePhaseStep).toHaveAttribute('aria-current', 'step');
    await expect(app.liveAnnouncement).toHaveText('Inhale. Cycle 1 of 6.');

    // Setup locks while breathing.
    await expect(app.patternFieldset).toHaveAttribute('disabled', '');
    await expect(app.durationFieldset).toHaveAttribute('disabled', '');
    await expect(app.sessionFieldset).toHaveAttribute('disabled', '');
    await expect(app.patternRadio('4-Part Box')).toBeDisabled();
    await expect(app.patternRadio('3-Part Tactical')).toBeDisabled();
    await expect(app.durationRadio(3)).toBeDisabled();
    await expect(app.modeRadio('By time')).toBeDisabled();
    await expect(app.cycleRadio(4)).toBeDisabled();

    // ---------------------------------------------------------------- Pause
    await app.pause();
    const pausedCount = await app.phaseCount.textContent();

    await expect(app.sessionStatus).toHaveText('Paused');
    await expect(app.primaryButton).toHaveText('Resume');
    await expect(app.stage).toHaveAttribute('data-status', 'paused');
    await expect(app.phaseLabel).toHaveText('Inhale');
    await expect(app.phaseCount).toHaveText(pausedCount ?? '');
    await expect(app.phaseCue).toHaveText('Paused · resume when ready');
    await expect(app.liveAnnouncement).toHaveText('Paused in Inhale.');
    await expect(app.patternFieldset).toHaveAttribute('disabled', '');
    await expect(app.resetButton).toBeEnabled();

    // --------------------------------------------------------------- Resume
    await app.resume();

    await expect(app.sessionStatus).toHaveText('Breathing');
    await expect(app.primaryButton).toHaveText('Pause');
    await expect(app.stage).toHaveAttribute('data-status', 'running');
    await expect(app.phaseLabel).toHaveText('Inhale');
    await expect(app.phaseCue).toHaveText('Breathe in slowly');
    await expect(app.liveAnnouncement).toHaveText('Inhale. Cycle 1 of 6.');
    await expect(app.patternFieldset).toHaveAttribute('disabled', '');

    // ---------------------------------------------------------------- Reset
    await app.reset();

    await expect(app.sessionStatus).toHaveText('Ready');
    await expect(app.primaryButton).toHaveText('Start');
    await expect(app.resetButton).toBeDisabled();
    await expect(app.stage).toHaveAttribute('data-status', 'idle');
    await app.expectIdle('Ready');
    await expect(app.cycleProgress).toHaveText('1 / 6');
    await expect(app.timeRemaining).toHaveText('02:00');
    await expect(app.phaseCue).toHaveCount(0);
    await expect(app.patternFieldset).not.toHaveAttribute('disabled', '');
    await expect(app.patternRadio('4-Part Box')).toBeEnabled();
    await expect(app.durationRadio(3)).toBeEnabled();
    await expect(app.modeRadio('By time')).toBeEnabled();
    // The 5-second phase choice survives the reset.
    await expect(app.durationRadio(5)).toBeChecked();
    await expect(app.liveAnnouncement).toHaveText('Ready. 4-Part Box, 5 seconds per phase.');
  });

  test('dismisses the comfort note and remembers the choice across reloads', async ({ page }) => {
    const app = new BreathingApp(page);
    await app.goto();

    await expect(page.getByRole('note')).toHaveCount(1);
    await app.expectComfortNoteVisible();

    await app.dismissNote();

    await expect(page.getByRole('note')).toHaveCount(0);
    await expect(app.comfortNoteText).toHaveCount(0);
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('reset-breathing:comfort-note-dismissed'),
      ),
    ).toBe('true');

    await app.reload();

    await expect(app.stage).toBeVisible();
    await expect(page.getByRole('note')).toHaveCount(0);
    await expect(app.comfortNoteText).toHaveCount(0);
    // Nothing else was disturbed by dismissing the note.
    await expect(app.patternSummary).toHaveText('4-Part Box');
    await expect(app.primaryButton).toHaveText('Start');
  });

  test('reduced-motion and transition-tone switches persist and reduced motion quiets CSS animation', async ({
    page,
  }) => {
    const app = new BreathingApp(page);
    await app.goto();

    const ambientAnimation = () =>
      page.evaluate(() => {
        const orb = document.querySelector('.ambient__orb--one');
        return orb ? getComputedStyle(orb).animationName : 'missing';
      });

    await expect(app.motionSwitch).toHaveAttribute('aria-checked', 'false');
    await expect(app.toneSwitch).toHaveAttribute('aria-checked', 'true');
    await expect(app.app).toHaveAttribute('data-reduced-motion', 'false');
    await expect(app.stage).toHaveAttribute('data-reduced-motion', 'false');
    expect(await ambientAnimation()).toBe('drift-one');

    // Turn reduced motion on.
    await app.motionSwitch.click();
    await expect(app.motionSwitch).toHaveAttribute('aria-checked', 'true');
    await expect(app.app).toHaveAttribute('data-reduced-motion', 'true');
    await expect(app.stage).toHaveAttribute('data-reduced-motion', 'true');
    expect(await ambientAnimation()).toBe('none');
    expect(
      await page.evaluate(() => window.localStorage.getItem('reset-breathing:reduced-motion')),
    ).toBe('true');

    // Turn the transition tone off.
    await app.toneSwitch.click();
    await expect(app.toneSwitch).toHaveAttribute('aria-checked', 'false');
    expect(await page.evaluate(() => window.localStorage.getItem('reset-breathing:tone'))).toBe(
      'false',
    );

    // Both survive a reload.
    await app.reload();
    await expect(app.motionSwitch).toHaveAttribute('aria-checked', 'true');
    await expect(app.toneSwitch).toHaveAttribute('aria-checked', 'false');
    await expect(app.app).toHaveAttribute('data-reduced-motion', 'true');
    await expect(app.stage).toHaveAttribute('data-reduced-motion', 'true');
    expect(await ambientAnimation()).toBe('none');

    // Switching motion back off persists too.
    await app.motionSwitch.click();
    await expect(app.motionSwitch).toHaveAttribute('aria-checked', 'false');
    await expect(app.app).toHaveAttribute('data-reduced-motion', 'false');
    expect(await ambientAnimation()).toBe('drift-one');

    await app.reload();
    await expect(app.motionSwitch).toHaveAttribute('aria-checked', 'false');
    await expect(app.app).toHaveAttribute('data-reduced-motion', 'false');
    await expect(app.toneSwitch).toHaveAttribute('aria-checked', 'false');
  });

  test('is operable by keyboard alone', async ({ page }) => {
    const app = new BreathingApp(page);
    await app.goto();

    // Radio cards respond to Space when focused.
    await app.patternRadio('3-Part Tactical').focus();
    await page.keyboard.press('Space');
    await expect(app.patternRadio('3-Part Tactical')).toBeChecked();
    await expect(app.patternSummary).toHaveText('3-Part Tactical');

    await app.durationRadio(5).focus();
    await page.keyboard.press('Space');
    await expect(app.durationRadio(5)).toBeChecked();
    await expect(app.sessionTotal).toHaveText('01:30 total');

    await app.cycleRadio(4).focus();
    await page.keyboard.press('Space');
    await expect(app.cycleRadio(4)).toBeChecked();
    await expect(app.cycleProgress).toHaveText('1 / 4');

    // Switches toggle with Enter / Space.
    await app.toneSwitch.focus();
    await page.keyboard.press('Enter');
    await expect(app.toneSwitch).toHaveAttribute('aria-checked', 'false');

    await app.motionSwitch.focus();
    await page.keyboard.press('Space');
    await expect(app.motionSwitch).toHaveAttribute('aria-checked', 'true');

    // Primary and Reset buttons work with Enter.
    await app.primaryButton.focus();
    await page.keyboard.press('Enter');
    await expect(app.primaryButton).toHaveText('Pause');
    await expect(app.sessionStatus).toHaveText('Breathing');
    await expect(app.phaseLabel).toHaveText('Inhale');

    await page.keyboard.press('Space');
    await expect(app.primaryButton).toHaveText('Resume');
    await expect(app.sessionStatus).toHaveText('Paused');

    await app.resetButton.focus();
    await page.keyboard.press('Enter');
    await expect(app.primaryButton).toHaveText('Start');
    await expect(app.sessionStatus).toHaveText('Ready');
  });
});

test.describe('Reset Breathing — responsive layout', () => {
  for (const viewport of VIEWPORTS) {
    test(`fits ${viewport.label} (${viewport.width}×${viewport.height}) without clipping or sideways scroll`, async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, 'Viewport matrix runs once in the desktop project.');
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      const app = new BreathingApp(page);
      await app.goto();

      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

      const stageBox = await app.stage.boundingBox();
      const panelBox = await app.controlPanel.boundingBox();
      expect(stageBox, 'stage box').not.toBeNull();
      expect(panelBox, 'panel box').not.toBeNull();
      if (stageBox === null || panelBox === null) {
        return;
      }

      expect(stageBox.x).toBeGreaterThanOrEqual(-0.5);
      expect(stageBox.x + stageBox.width).toBeLessThanOrEqual(viewport.width + 0.5);
      expect(panelBox.x).toBeGreaterThanOrEqual(-0.5);
      expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(viewport.width + 0.5);

      // Keep the switches, brand and actions inside the viewport horizontally.
      for (const locator of [app.motionSwitch, app.toneSwitch, app.primaryButton, app.resetButton]) {
        const box = await locator.boundingBox();
        expect(box, 'control box').not.toBeNull();
        if (box === null) {
          continue;
        }
        expect(box.x).toBeGreaterThanOrEqual(-0.5);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 0.5);
        expect(box.height).toBeGreaterThanOrEqual(38);
      }

      // Primary action is a comfortable tap target.
      const primaryBox = await app.primaryButton.boundingBox();
      expect(primaryBox?.height ?? 0).toBeGreaterThanOrEqual(44);

      if (viewport.width > 980) {
        // Desktop / laptop: guide and controls sit side by side.
        expect(panelBox.x).toBeGreaterThanOrEqual(stageBox.x + stageBox.width - 1);
        expect(Math.abs(panelBox.y - stageBox.y)).toBeLessThanOrEqual(2);
        const svgBox = await app.breathSvg.boundingBox();
        expect(svgBox?.width ?? 0).toBeGreaterThan(300);
      } else {
        // Tablet / phone: guide first, controls stacked directly below.
        expect(panelBox.y).toBeGreaterThanOrEqual(stageBox.y + stageBox.height - 1);
        expect(panelBox.x).toBeCloseTo(stageBox.x, 0);
        const svgBox = await app.breathSvg.boundingBox();
        expect(svgBox?.width ?? 0).toBeGreaterThan(200);
      }

      // The guide is the first thing seen, and the controls remain reachable.
      await expect(app.breathSvg).toBeInViewport();
      await app.primaryButton.scrollIntoViewIfNeeded();
      await expect(app.primaryButton).toBeInViewport();
      await app.primaryButton.click();
      await expect(app.primaryButton).toHaveText('Pause');
    });
  }

  test('phone-sized screens bring the guide back into view on Start and Resume', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Runs once in the desktop project with a phone viewport.');
    await page.setViewportSize({ width: 390, height: 844 });

    const app = new BreathingApp(page);
    await app.goto();
    // Keep audio out of this scrolling test and use long phases so the
    // real-time Pause / Resume steps below stay inside the first Inhale.
    await app.toneSwitch.click();
    await app.selectDuration(5);

    // A phone user scrolls down past the guide to reach Start.
    await app.primaryButton.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);

    await app.start();
    // The guide is scrolled fully into view rather than left above the fold.
    await expect(app.stage).toBeInViewport({ ratio: 0.95 });
    await expect(app.phaseLabel).toHaveText('Inhale');

    // Pause leaves the user at the controls; Resume brings the guide back.
    await app.primaryButton.scrollIntoViewIfNeeded();
    await app.pause();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    await app.resume();
    await expect(app.stage).toBeInViewport({ ratio: 0.95 });
    await expect(app.phaseLabel).toHaveText('Inhale');
  });
});
