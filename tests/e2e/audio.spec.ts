import { expect, test, type Page } from '@playwright/test';
import type { PhaseKind } from '../../src/domain/breathing';
import { BreathingApp } from './pages/BreathingApp';
import {
  installFakeAudio,
  installRealAudioSpy,
  readAudioLog,
  readRealAudioSpy,
} from './support/audio';
import { advanceClock, installVirtualClock } from './support/clock';

/**
 * Transition-tone suite. TonePlayer is exercised unmodified in the browser:
 * most tests swap `window.AudioContext` for an instrumented fake so every
 * scheduled note can be asserted exactly; one test spies on the real Web Audio
 * implementation to prove the production path works without any audio files.
 */

const PHASE_NOTES: Record<PhaseKind, readonly [number, number]> = {
  inhale: [392.0, 587.33],
  'hold-full': [493.88, 739.99],
  exhale: [329.63, 440.0],
  'hold-empty': [261.63, 329.63],
};

const COMPLETE_NOTES = [261.63, 329.63, 392.0, 523.25] as const;

const PHASE_LABEL: Record<PhaseKind, string> = {
  inhale: 'Inhale',
  'hold-full': 'Hold Full',
  exhale: 'Exhale',
  'hold-empty': 'Hold Empty',
};

const PHASE_DURATION_SECONDS: Record<PhaseKind | 'complete', number> = {
  inhale: 1.15,
  'hold-full': 1.0,
  exhale: 1.3,
  'hold-empty': 1.1,
  complete: 2.6,
};

/** Lets React flush passive effects / any async work without touching the virtual clock. */
async function settleEffects(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, 40);
      }),
  );
}

async function expectOscillatorCount(page: Page, count: number): Promise<void> {
  await expect
    .poll(async () => (await readAudioLog(page)).oscillators.length)
    .toBe(count);
}

test.describe('Reset Breathing — transition tone', () => {
  test('stays silent until Start, plays one soft cue per phase, pauses without replay, and ends with a chord', async ({
    page,
  }) => {
    await installVirtualClock(page, { keepTonePreference: true });
    await installFakeAudio(page);

    const app = new BreathingApp(page);
    await app.goto();

    await expect(app.toneSwitch).toHaveAttribute('aria-checked', 'true');

    // AudioContext creation is lazy: loading the page makes no audio nodes.
    let log = await readAudioLog(page);
    expect(log.contexts).toBe(0);
    expect(log.oscillators).toHaveLength(0);

    await app.selectCycles(4); // 4 cycles × 4 phases × 4 s = 64 s
    await app.start();
    await expectOscillatorCount(page, 2);

    // ------------------------------------------------ context and graph setup
    log = await readAudioLog(page);
    expect(log.contexts).toBe(1);
    expect(log.resumes).toBe(1);
    expect(log.filters).toBe(1);
    expect(log.filterType).toBe('lowpass');
    expect(log.filterCutoff).toBe(2400);
    expect(log.filterQ).toBeCloseTo(0.4, 5);
    expect(log.filterConnectedToDestination).toBe(true);
    expect(log.gains).toBe(2);
    expect(log.gainTimeSets).toBe(2);
    expect(log.envelopeRamps).toBe(4);
    expect(log.gainsConnectedToFilter).toEqual([true, true]);

    // Inhale cue: G4 + D5, 50 ms soft attack and release to near-silence.
    expect(log.oscillators.map((osc) => osc.hz)).toEqual([...PHASE_NOTES.inhale]);
    for (const osc of log.oscillators) {
      expect(osc.type).toBe('sine');
      expect(osc.connectedToGain).toBe(true);
      expect(osc.startAt).toBeCloseTo(0.01, 5);
      expect(osc.stopAt - osc.startAt).toBeCloseTo(
        PHASE_DURATION_SECONDS.inhale + 0.05,
        5,
      );
    }

    // ---------------------------------------- every phase of all 16 transitions
    const expectedKinds: PhaseKind[] = [];
    for (let cycle = 0; cycle < 4; cycle += 1) {
      expectedKinds.push('inhale', 'hold-full', 'exhale', 'hold-empty');
    }
    expect(expectedKinds).toHaveLength(16);

    let expectedOscillators = 2; // the opening Inhale cue is already verified
    for (let phaseIndex = 1; phaseIndex < expectedKinds.length; phaseIndex += 1) {
      const kind = expectedKinds[phaseIndex];
      if (kind === undefined) {
        throw new Error('missing expected phase');
      }
      await advanceClock(page, 4000);
      expectedOscillators += 2;
      await expectOscillatorCount(page, expectedOscillators);
      await expect(app.phaseLabel).toHaveText(PHASE_LABEL[kind]);

      log = await readAudioLog(page);
      const added = log.oscillators.slice(-2);
      expect(added.map((osc) => osc.hz)).toEqual([...PHASE_NOTES[kind]]);
      for (const osc of added) {
        expect(osc.type).toBe('sine');
        expect(osc.connectedToGain).toBe(true);
        expect(osc.stopAt - osc.startAt).toBeCloseTo(
          PHASE_DURATION_SECONDS[kind] + 0.05,
          5,
        );
      }

      // One shared context and lowpass filter serve the whole session.
      expect(log.contexts).toBe(1);
      expect(log.filters).toBe(1);
      expect(log.resumes).toBe(1);
    }

    // Cycle 4's Hold Empty is on screen; the next tick completes the session.
    await app.expectPhase('hold-empty', 'Hold Empty', 4, '00:04', '4 / 4');
    await advanceClock(page, 4000);
    await expect(app.sessionStatus).toHaveText('Complete');
    await expectOscillatorCount(page, 32 + COMPLETE_NOTES.length);

    log = await readAudioLog(page);
    expect(log.oscillators.slice(-4).map((osc) => osc.hz)).toEqual([...COMPLETE_NOTES]);
    for (const osc of log.oscillators.slice(-4)) {
      expect(osc.type).toBe('sine');
      expect(osc.connectedToGain).toBe(true);
      expect(osc.stopAt - osc.startAt).toBeCloseTo(
        PHASE_DURATION_SECONDS.complete + 0.05,
        5,
      );
    }

    // Every note ever scheduled is a sine routed through its own gain envelope
    // and the shared filter.
    expect(log.oscillators).toHaveLength(36);
    expect(log.oscillators.every((osc) => osc.type === 'sine')).toBe(true);
    expect(log.oscillators.every((osc) => osc.connectedToGain)).toBe(true);
    expect(log.gains).toBe(36);
    expect(log.gainTimeSets).toBe(36);
    expect(log.envelopeRamps).toBe(72);
    expect(log.gainsConnectedToFilter).toHaveLength(36);
    expect(log.gainsConnectedToFilter.every(Boolean)).toBe(true);
    expect(log.contexts).toBe(1);
    expect(log.filters).toBe(1);
    expect(log.resumes).toBe(1);
    expect(log.closes).toBe(0);

    // Completed sessions never re-trigger the chord as time passes.
    await advanceClock(page, 8000);
    await settleEffects(page);
    await expect(app.sessionStatus).toHaveText('Complete');
    await expectOscillatorCount(page, 36);

    // "Start again" plays the opening Inhale cue once more.
    await app.startAgain();
    await expectOscillatorCount(page, 38);
    log = await readAudioLog(page);
    expect(log.oscillators.slice(-2).map((osc) => osc.hz)).toEqual([...PHASE_NOTES.inhale]);
    expect(log.contexts).toBe(1);

    // Reset silences nothing extra, then Start cues Inhale again.
    await advanceClock(page, 1500);
    await app.pause();
    await settleEffects(page);
    await expectOscillatorCount(page, 38);
    await app.resume();
    await settleEffects(page);
    await expectOscillatorCount(page, 38);
    await app.reset();
    await settleEffects(page);
    await expectOscillatorCount(page, 38);
    await app.start();
    await expectOscillatorCount(page, 40);
    log = await readAudioLog(page);
    expect(log.oscillators.slice(-2).map((osc) => osc.hz)).toEqual([...PHASE_NOTES.inhale]);
    expect(log.gainsConnectedToFilter).toHaveLength(40);
    expect(log.gainsConnectedToFilter.every(Boolean)).toBe(true);
    expect(log.contexts).toBe(1);
  });

  test('honours the tone switch: off is completely silent, on unlocks on gesture, pausing never replays a cue', async ({
    page,
  }) => {
    // The default helper preloads tone=false, mirroring a returning user who
    // switched the tone off before this visit.
    await installVirtualClock(page);
    await installFakeAudio(page);

    const app = new BreathingApp(page);
    await app.goto();

    await expect(app.toneSwitch).toHaveAttribute('aria-checked', 'false');

    // ---------------------------------------------- tone off for the first run
    await app.start();
    await advanceClock(page, 4000);
    await expect(app.phaseLabel).toHaveText('Hold Full');
    await advanceClock(page, 4000);
    await expect(app.phaseLabel).toHaveText('Exhale');

    await app.pause();
    await advanceClock(page, 5000);
    await app.resume();
    await advanceClock(page, 500);
    await settleEffects(page);

    let log = await readAudioLog(page);
    expect(log.contexts).toBe(0);
    expect(log.filters).toBe(0);
    expect(log.gains).toBe(0);
    expect(log.oscillators).toHaveLength(0);
    expect(log.resumes).toBe(0);

    // Even finishing the whole session makes no sound when the tone is off.
    await advanceClock(page, 96_000 - 8500);
    await expect(app.sessionStatus).toHaveText('Complete');
    await settleEffects(page);
    log = await readAudioLog(page);
    expect(log.contexts).toBe(0);
    expect(log.oscillators).toHaveLength(0);

    // ------------------------------------------ turning the tone on is lazy too
    await app.reset();
    await app.toneSwitch.click();
    await expect(app.toneSwitch).toHaveAttribute('aria-checked', 'true');
    await settleEffects(page);
    log = await readAudioLog(page);
    expect(log.contexts).toBe(0);
    expect(log.oscillators).toHaveLength(0);

    // Start creates the context once and cues Inhale.
    await app.start();
    await expectOscillatorCount(page, 2);
    log = await readAudioLog(page);
    expect(log.contexts).toBe(1);
    expect(log.filters).toBe(1);
    expect(log.resumes).toBe(1);
    expect(log.oscillators.map((osc) => osc.hz)).toEqual([...PHASE_NOTES.inhale]);

    // ---------------------------------------- pause / resume never replays cues
    await advanceClock(page, 1500);
    await app.pause();
    await advanceClock(page, 5000);
    await app.resume();
    await settleEffects(page);
    await expectOscillatorCount(page, 2);
    log = await readAudioLog(page);
    expect(log.resumes).toBe(1);
    expect(log.contexts).toBe(1);

    await advanceClock(page, 500);
    await expect(app.phaseLabel).toHaveText('Inhale');

    // Active elapsed reaches 4 s: Hold Full triggers its own cue.
    await advanceClock(page, 2000);
    await expect(app.phaseLabel).toHaveText('Hold Full');
    await expectOscillatorCount(page, 4);
    log = await readAudioLog(page);
    expect(log.oscillators.slice(-2).map((osc) => osc.hz)).toEqual([
      ...PHASE_NOTES['hold-full'],
    ]);

    // ------------------------------------------------ switching off mid-session
    await app.toneSwitch.click();
    await expect(app.toneSwitch).toHaveAttribute('aria-checked', 'false');
    await settleEffects(page);
    await advanceClock(page, 4000);
    await expect(app.phaseLabel).toHaveText('Exhale');
    await settleEffects(page);
    await expectOscillatorCount(page, 4);

    // Switching back on mid-phase unlocks (already running) and waits for the
    // next phase change; it does not blip in the middle of Exhale.
    await app.toneSwitch.click();
    await expect(app.toneSwitch).toHaveAttribute('aria-checked', 'true');
    await settleEffects(page);
    await expectOscillatorCount(page, 4);
    log = await readAudioLog(page);
    expect(log.contexts).toBe(1);
    expect(log.resumes).toBe(1);

    await advanceClock(page, 4000);
    await expect(app.phaseLabel).toHaveText('Hold Empty');
    await expectOscillatorCount(page, 6);
    log = await readAudioLog(page);
    expect(log.oscillators.slice(-2).map((osc) => osc.hz)).toEqual([
      ...PHASE_NOTES['hold-empty'],
    ]);

    await advanceClock(page, 4000);
    await expect(app.phaseLabel).toHaveText('Inhale');
    await expect(app.cycleProgress).toHaveText('2 / 6');
    await expectOscillatorCount(page, 8);
    log = await readAudioLog(page);
    expect(log.oscillators.slice(-2).map((osc) => osc.hz)).toEqual([...PHASE_NOTES.inhale]);

    // Switching off for the rest of the session also suppresses the final chord.
    await app.toneSwitch.click();
    await expect(app.toneSwitch).toHaveAttribute('aria-checked', 'false');
    await settleEffects(page);
    await advanceClock(page, 96_000 - 16_000);
    await expect(app.sessionStatus).toHaveText('Complete');
    await settleEffects(page);
    log = await readAudioLog(page);
    expect(log.oscillators).toHaveLength(8);
    expect(log.contexts).toBe(1);
    expect(log.closes).toBe(0);
  });

  test('uses the browser’s real Web Audio implementation and requests no audio files', async ({
    page,
  }) => {
    await installRealAudioSpy(page);

    const requests: string[] = [];
    page.on('request', (request) => {
      requests.push(request.url());
    });

    const app = new BreathingApp(page);
    await app.goto();

    // The spy is installed even before any audio context exists.
    const before = await readRealAudioSpy(page);
    expect(before.contexts).toBe(0);
    expect(before.oscillators).toBe(0);

    // Keep the first phase comfortably long for this real-clock smoke test.
    await app.selectDuration(5);
    await app.start();

    await expect
      .poll(async () => (await readRealAudioSpy(page)).oscillators)
      .toBe(2);

    const spy = await readRealAudioSpy(page);
    expect(spy.contexts).toBe(1);
    expect(spy.gains).toBe(2);
    // The context is created inside the Start click, so Chromium may already
    // report it as running (0 resumes) or let unlock() resume it once.
    expect(spy.resumes).toBeLessThanOrEqual(1);
    // Only the first Inhale cue has been scheduled; no retries or loops.
    await settleEffects(page);
    expect((await readRealAudioSpy(page)).oscillators).toBe(2);

    await expect(app.phaseLabel).toHaveText('Inhale');
    await expect(app.phaseCount).toHaveText(/^[1-5]$/);

    await app.pause();
    await settleEffects(page);
    expect((await readRealAudioSpy(page)).oscillators).toBe(2);

    // No HTML media elements and no audio network requests.
    expect(await page.locator('audio, video, source[src]').count()).toBe(0);
    const audioExtensions = /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|weba|mid|midi)(\?|#|$)/i;
    expect(requests.filter((url) => audioExtensions.test(new URL(url).pathname))).toEqual([]);
    expect(
      await page.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .map((entry) => entry.name)
          .filter((url) => /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|weba)(\?|#|$)/i.test(url)),
      ),
    ).toEqual([]);
  });

  test('fails soft when Web Audio is unavailable: pacing still runs to completion with no page errors', async ({
    page,
  }) => {
    await installVirtualClock(page, { keepTonePreference: true });

    // Simulate a locked-down browser / broken audio stack: constructing an
    // AudioContext throws synchronously.
    await page.addInitScript(() => {
      class UnavailableAudioContext {
        constructor() {
          throw new Error('Audio device unavailable');
        }
      }
      (window as unknown as { AudioContext: unknown }).AudioContext = UnavailableAudioContext;
    });

    const pageErrors: string[] = [];
    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    const app = new BreathingApp(page);
    await app.goto();
    await expect(app.toneSwitch).toHaveAttribute('aria-checked', 'true');

    await app.selectCycles(4);
    await app.start();

    await app.expectPhase('inhale', 'Inhale', 4, '01:04', '1 / 4');
    await advanceClock(page, 4000);
    await app.expectPhase('hold-full', 'Hold Full', 4, '01:00', '1 / 4');
    await advanceClock(page, 4000);
    await app.expectPhase('exhale', 'Exhale', 4, '00:56', '1 / 4');
    await advanceClock(page, 4000);
    await app.expectPhase('hold-empty', 'Hold Empty', 4, '00:52', '1 / 4');

    await advanceClock(page, 52_000);
    await expect(app.sessionStatus).toHaveText('Complete');
    await expect(app.centerTitle).toHaveText('You’re reset.');
    await expect(app.primaryButton).toHaveText('Start again');
    await expect(app.timeRemaining).toHaveText('00:00');
    await settleEffects(page);

    // Starting again with broken audio still works.
    await app.startAgain();
    await app.expectPhase('inhale', 'Inhale', 4, '01:04', '1 / 4');
    expect(pageErrors).toEqual([]);
  });
});
