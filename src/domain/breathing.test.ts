import { describe, expect, it } from 'vitest';
import {
  CYCLE_OPTIONS,
  DEFAULT_CONFIG,
  PATTERNS,
  PHASES,
  PHASE_DURATION_OPTIONS,
  TIME_OPTIONS_MINUTES,
  buildTimeline,
  createSession,
  formatTime,
  getPrimaryAction,
  getRhythmLabel,
  getSnapshot,
  getStatusLabel,
  makeGoal,
  pauseSession,
  quantizeProgress,
  resetSession,
  resumeSession,
  startSession,
  tickSession,
  type CycleCount,
  type PhaseKind,
  type PhaseSeconds,
  type SessionConfig,
  type SessionGoal,
  type TimeMinutes,
} from './breathing';

const T0 = 1_000;

function cyclesGoal(cycles: CycleCount): SessionGoal {
  return { type: 'cycles', cycles };
}

function timeGoal(minutes: TimeMinutes): SessionGoal {
  return { type: 'time', minutes };
}

function makeConfig(
  pattern: SessionConfig['pattern'],
  phaseSeconds: PhaseSeconds,
  goal: SessionGoal,
): SessionConfig {
  return { pattern, phaseSeconds, goal };
}

describe('pattern phase sequences', () => {
  it('defines 4-Part Box as Inhale → Hold Full → Exhale → Hold Empty on a closed square', () => {
    const pattern = PATTERNS.box;
    expect(pattern.name).toBe('4-Part Box');
    expect(pattern.geometry).toBe('square');
    expect(pattern.phaseKinds).toEqual(['inhale', 'hold-full', 'exhale', 'hold-empty']);

    const timeline = buildTimeline(makeConfig('box', 4, cyclesGoal(4)));
    const kinds = ['inhale', 'hold-full', 'exhale', 'hold-empty'];
    const labels = ['Inhale', 'Hold Full', 'Exhale', 'Hold Empty'];
    expect(timeline.steps).toHaveLength(16);
    expect(timeline.steps.map((step) => step.kind)).toEqual([...kinds, ...kinds, ...kinds, ...kinds]);
    expect(timeline.steps.map((step) => step.label)).toEqual([
      ...labels,
      ...labels,
      ...labels,
      ...labels,
    ]);
    // One side of the square per phase, clockwise.
    expect(timeline.steps.map((step) => step.sideIndex)).toEqual([
      0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3,
    ]);
    expect(timeline.steps.map((step) => step.cycle)).toEqual([
      1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4,
    ]);
    expect(timeline.steps[4]).toMatchObject({ startMs: 16_000, endMs: 20_000 });
    expect(timeline.totalMs).toBe(64_000);
  });

  it('defines 3-Part Tactical as Inhale → Hold Full → Exhale on a closed triangle, skipping the empty hold', () => {
    const pattern = PATTERNS.tactical;
    expect(pattern.name).toBe('3-Part Tactical');
    expect(pattern.geometry).toBe('triangle');
    expect(pattern.phaseKinds).toEqual(['inhale', 'hold-full', 'exhale']);
    expect(pattern.phaseKinds).not.toContain('hold-empty');

    const timeline = buildTimeline(makeConfig('tactical', 4, cyclesGoal(4)));
    const kinds = ['inhale', 'hold-full', 'exhale'];
    expect(timeline.steps).toHaveLength(12);
    expect(timeline.steps.map((step) => step.kind)).toEqual([...kinds, ...kinds, ...kinds, ...kinds]);
    expect(timeline.steps.map((step) => step.kind)).not.toContain('hold-empty');
    expect(timeline.steps.map((step) => step.sideIndex)).toEqual([0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2]);
    expect(timeline.steps.map((step) => step.cycle)).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]);
    expect(timeline.steps[3]).toMatchObject({ startMs: 12_000, endMs: 16_000 });
    expect(timeline.totalMs).toBe(48_000);
  });

  it('exposes a label and comfort cue for every phase', () => {
    const kinds: PhaseKind[] = ['inhale', 'hold-full', 'exhale', 'hold-empty'];
    for (const kind of kinds) {
      expect(PHASES[kind].label.length).toBeGreaterThan(0);
      expect(PHASES[kind].cue.length).toBeGreaterThan(0);
    }
  });

  it('ships safe defaults: Box, 4 second phases, 6 cycles', () => {
    expect(DEFAULT_CONFIG).toEqual({
      pattern: 'box',
      phaseSeconds: 4,
      goal: { type: 'cycles', cycles: 6 },
    });
    expect(buildTimeline(DEFAULT_CONFIG).totalMs).toBe(96_000);
  });
});

describe.each(PHASE_DURATION_OPTIONS)('phase duration: %i seconds', (phaseSeconds) => {
  it('gives every phase in a cycle-based session exactly the chosen duration', () => {
    for (const pattern of ['box', 'tactical'] as const) {
      const timeline = buildTimeline(makeConfig(pattern, phaseSeconds, cyclesGoal(4)));
      const expectedPhases = pattern === 'box' ? 16 : 12;
      expect(timeline.steps).toHaveLength(expectedPhases);
      for (const step of timeline.steps) {
        expect(step.fullDurationMs).toBe(phaseSeconds * 1000);
        expect(step.durationMs).toBe(phaseSeconds * 1000);
        expect(step.truncated).toBe(false);
        expect(step.endMs - step.startMs).toBe(phaseSeconds * 1000);
      }
    }
  });

  it('counts down from the phase length to 1 and then advances to the next phase', () => {
    const state = startSession(createSession(makeConfig('box', phaseSeconds, cyclesGoal(4))), T0);

    const atStart = getSnapshot(state, T0);
    expect(atStart.step?.kind).toBe('inhale');
    expect(atStart.phaseSecondsRemaining).toBe(phaseSeconds);
    expect(atStart.phaseProgress).toBe(0);

    // Exactly one second in: the displayed count drops by one (except for a 1s edge, not offered).
    const afterOne = getSnapshot(state, T0 + 1000);
    expect(afterOne.phaseSecondsRemaining).toBe(phaseSeconds - 1);

    // During the final second of the phase the count is exactly 1.
    const finalSecondStart = T0 + (phaseSeconds - 1) * 1000;
    expect(getSnapshot(state, finalSecondStart).phaseSecondsRemaining).toBe(1);
    expect(getSnapshot(state, finalSecondStart + 500).phaseSecondsRemaining).toBe(1);

    // Just before the boundary we are still in Inhale; at the boundary we enter Hold Full.
    expect(getSnapshot(state, T0 + phaseSeconds * 1000 - 1).step?.kind).toBe('inhale');
    expect(getSnapshot(state, T0 + phaseSeconds * 1000 - 1).phaseSecondsRemaining).toBe(1);

    const boundary = getSnapshot(state, T0 + phaseSeconds * 1000);
    expect(boundary.step?.kind).toBe('hold-full');
    expect(boundary.phaseSecondsRemaining).toBe(phaseSeconds);
    expect(boundary.phaseProgress).toBe(0);
    expect(boundary.cycle).toBe(1);
  });

  it('never displays a second count outside 1..phaseSeconds while active', () => {
    const timeline = buildTimeline(makeConfig('tactical', phaseSeconds, timeGoal(1)));
    const state = startSession(createSession(timeline.config), 0);
    for (let elapsed = 0; elapsed < timeline.totalMs - 1; elapsed += 137) {
      const snapshot = getSnapshot(state, elapsed);
      expect(snapshot.phaseSecondsRemaining).not.toBeNull();
      expect(snapshot.phaseSecondsRemaining ?? 0).toBeGreaterThanOrEqual(1);
      expect(snapshot.phaseSecondsRemaining ?? 99).toBeLessThanOrEqual(phaseSeconds);
      expect(snapshot.phaseProgress).toBeGreaterThanOrEqual(0);
      expect(snapshot.phaseProgress).toBeLessThan(1);
    }
  });
});

describe.each(CYCLE_OPTIONS)('cycle-based session length: %i cycles', (cycles) => {
  it('builds whole cycles and finishes at the exact final cycle boundary', () => {
    for (const pattern of ['box', 'tactical'] as const) {
      for (const phaseSeconds of PHASE_DURATION_OPTIONS) {
        const phasesPerCycle = PATTERNS[pattern].phaseKinds.length;
        const timeline = buildTimeline(makeConfig(pattern, phaseSeconds, cyclesGoal(cycles)));
        const expectedTotal = cycles * phasesPerCycle * phaseSeconds * 1000;

        expect(timeline.totalMs).toBe(expectedTotal);
        expect(timeline.totalCycles).toBe(cycles);
        expect(timeline.steps).toHaveLength(cycles * phasesPerCycle);
        expect(timeline.hasPartialFinalCycle).toBe(false);
        expect(timeline.steps.at(-1)?.cycle).toBe(cycles);

        const state = startSession(createSession(timeline.config), T0);

        // Still running one millisecond before the end.
        const almost = tickSession(state, T0 + expectedTotal - 1);
        expect(almost.status).toBe('running');
        const beforeEnd = getSnapshot(almost, T0 + expectedTotal - 1);
        expect(beforeEnd.status).toBe('running');
        expect(beforeEnd.cycle).toBe(cycles);
        expect(beforeEnd.timeRemainingMs).toBe(1);
        expect(beforeEnd.step?.cycle).toBe(cycles);

        // Completed exactly at the end.
        const finished = tickSession(state, T0 + expectedTotal);
        expect(finished.status).toBe('completed');
        const snapshot = getSnapshot(finished, T0 + expectedTotal);
        expect(snapshot.status).toBe('completed');
        expect(snapshot.elapsedMs).toBe(expectedTotal);
        expect(snapshot.cycle).toBe(cycles);
        expect(snapshot.totalCycles).toBe(cycles);
        expect(snapshot.timeRemainingMs).toBe(0);
        expect(snapshot.sessionProgress).toBe(1);
        expect(snapshot.step).toBeNull();
        expect(snapshot.phaseSecondsRemaining).toBeNull();
        expect(snapshot.locked).toBe(false);

        // Extra ticks after completion are inert.
        expect(tickSession(finished, T0 + expectedTotal + 99_999)).toBe(finished);
      }
    }
  });
});

describe.each(TIME_OPTIONS_MINUTES)('time-based session length: %i minute(s)', (minutes) => {
  it.each(PHASE_DURATION_OPTIONS)(
    'ends at exactly %i minute(s) regardless of phase length (%i s phases)',
    (phaseSeconds) => {
      for (const pattern of ['box', 'tactical'] as const) {
        const phasesPerCycle = PATTERNS[pattern].phaseKinds.length;
        const cycleMs = phasesPerCycle * phaseSeconds * 1000;
        const totalMs = minutes * 60_000;
        const timeline = buildTimeline(makeConfig(pattern, phaseSeconds, timeGoal(minutes)));

        expect(timeline.totalMs).toBe(totalMs);
        expect(timeline.steps).toHaveLength(Math.ceil(totalMs / (phaseSeconds * 1000)));
        expect(timeline.totalCycles).toBe(Math.ceil(totalMs / cycleMs));
        expect(timeline.hasPartialFinalCycle).toBe(totalMs % cycleMs !== 0);

        const state = startSession(createSession(timeline.config), 0);

        const before = tickSession(state, totalMs - 1);
        expect(before.status).toBe('running');
        expect(getSnapshot(before, totalMs - 1).timeRemainingMs).toBe(1);

        const finished = tickSession(state, totalMs);
        expect(finished.status).toBe('completed');

        const snapshot = getSnapshot(finished, totalMs);
        expect(snapshot.status).toBe('completed');
        expect(snapshot.elapsedMs).toBe(totalMs);
        expect(snapshot.timeRemainingMs).toBe(0);
        expect(snapshot.cycle).toBe(timeline.totalCycles);

        // Way past the end it is still simply complete, never overrun.
        const later = getSnapshot(finished, totalMs * 10);
        expect(later.status).toBe('completed');
        expect(later.timeRemainingMs).toBe(0);
      }
    },
  );

  it('keeps exact time across durations 3s, 4s and 5s', () => {
    for (const phaseSeconds of PHASE_DURATION_OPTIONS) {
      const timeline = buildTimeline(makeConfig('box', phaseSeconds, timeGoal(minutes)));
      expect(timeline.totalMs).toBe(minutes * 60_000);
    }
  });
});

describe('time-based partial final cycles', () => {
  it('runs a 1 minute Box session as 3 full cycles plus Inhale → Hold Full → Exhale', () => {
    const timeline = buildTimeline(makeConfig('box', 4, timeGoal(1)));
    expect(timeline.steps).toHaveLength(15);
    expect(timeline.totalCycles).toBe(4);
    expect(timeline.hasPartialFinalCycle).toBe(true);
    expect(timeline.steps.slice(-3).map((step) => step.kind)).toEqual([
      'inhale',
      'hold-full',
      'exhale',
    ]);
    expect(timeline.steps.at(-1)).toMatchObject({
      cycle: 4,
      startMs: 56_000,
      endMs: 60_000,
    });
  });

  it('runs a 2 minute Box session as 7 full cycles plus Inhale → Hold Full', () => {
    const timeline = buildTimeline(makeConfig('box', 4, timeGoal(2)));
    expect(timeline.steps).toHaveLength(30);
    expect(timeline.totalCycles).toBe(8);
    expect(timeline.steps.slice(-2).map((step) => step.kind)).toEqual(['inhale', 'hold-full']);
    expect(timeline.steps.at(-1)).toMatchObject({
      cycle: 8,
      startMs: 116_000,
      endMs: 120_000,
    });
    expect(getSnapshot(startSession(createSession(timeline.config), 0), 117_000).cycle).toBe(8);
  });

  it('finishes whole-cycle time sessions cleanly (Tactical 1 min, 4 s phases = 5 cycles)', () => {
    const timeline = buildTimeline(makeConfig('tactical', 4, timeGoal(1)));
    expect(timeline.steps).toHaveLength(15);
    expect(timeline.totalCycles).toBe(5);
    expect(timeline.hasPartialFinalCycle).toBe(false);
    expect(timeline.steps.at(-1)).toMatchObject({ cycle: 5, kind: 'exhale', endMs: 60_000 });
  });

  it('reports correct cycle progress across the timeline', () => {
    const state = startSession(createSession(makeConfig('box', 4, cyclesGoal(4))), 0);
    expect(getSnapshot(state, 0)).toMatchObject({ cycle: 1, totalCycles: 4 });
    expect(getSnapshot(state, 15_999).cycle).toBe(1);
    expect(getSnapshot(state, 16_000).cycle).toBe(2);
    expect(getSnapshot(state, 32_000).cycle).toBe(3);
    expect(getSnapshot(state, 48_000).cycle).toBe(4);
    expect(getSnapshot(state, 63_999).cycle).toBe(4);
  });
});

describe('pause and resume', () => {
  const config = makeConfig('box', 4, cyclesGoal(4)); // 64 s total

  it('freezes phase, countdown, and remaining time while paused', () => {
    let state = startSession(createSession(config), 10_000);
    state = pauseSession(state, 12_500);

    expect(state.status).toBe('paused');
    expect(state.accumulatedMs).toBe(2500);
    expect(state.runStartedAt).toBeNull();

    const frozen = getSnapshot(state, 999_999);
    expect(frozen.status).toBe('paused');
    expect(frozen.elapsedMs).toBe(2500);
    expect(frozen.step?.kind).toBe('inhale');
    expect(frozen.phaseProgress).toBeCloseTo(0.625);
    expect(frozen.phaseSecondsRemaining).toBe(2);
    expect(frozen.timeRemainingMs).toBe(61_500);
    expect(frozen.cycle).toBe(1);
    expect(frozen.locked).toBe(true);

    // Nothing advances while paused, no matter how late we read the clock.
    expect(tickSession(state, 999_999)).toBe(state);
    expect(pauseSession(state, 500_000)).toBe(state);
    expect(getSnapshot(state, 500_000)).toEqual(frozen);
  });

  it('resumes from banked elapsed time using a fresh anchor (no jump, no drift)', () => {
    let state = startSession(createSession(config), 10_000);
    state = pauseSession(state, 12_500); // bank 2.5 s
    state = resumeSession(state, 50_000);

    expect(state.status).toBe('running');
    expect(state.runStartedAt).toBe(50_000);
    expect(state.accumulatedMs).toBe(2500);

    // Immediately after resuming, the display picks up where it left off.
    const atResume = getSnapshot(state, 50_000);
    expect(atResume.elapsedMs).toBe(2500);
    expect(atResume.step?.kind).toBe('inhale');
    expect(atResume.phaseSecondsRemaining).toBe(2);

    // 2 s of fresh running time → 4.5 s active total → Hold Full.
    const afterResume = getSnapshot(state, 52_000);
    expect(afterResume.elapsedMs).toBe(4500);
    expect(afterResume.step?.kind).toBe('hold-full');
    expect(afterResume.phaseSecondsRemaining).toBe(4);
    expect(afterResume.cycle).toBe(1);

    // Pausing again banks 4.5 s.
    const secondPause = pauseSession(state, 52_000);
    expect(secondPause.accumulatedMs).toBe(4500);

    // Resume much later; completion must occur after exactly 64 s of *active* time.
    const resumed = resumeSession(secondPause, 62_000);
    const completesAt = 62_000 + (64_000 - 4500);
    expect(tickSession(resumed, completesAt - 1).status).toBe('running');
    expect(tickSession(resumed, completesAt).status).toBe('completed');

    const snapshot = getSnapshot(tickSession(resumed, completesAt), completesAt);
    expect(snapshot.status).toBe('completed');
    expect(snapshot.elapsedMs).toBe(64_000);
    expect(snapshot.cycle).toBe(4);
  });

  it('completes if paused at or after the session end boundary', () => {
    const state = startSession(createSession(config), 1000);
    const atEnd = pauseSession(state, 1000 + 64_000);
    expect(atEnd.status).toBe('completed');
    expect(atEnd.accumulatedMs).toBe(64_000);
    expect(atEnd.runStartedAt).toBeNull();
    expect(getSnapshot(atEnd, 0).status).toBe('completed');
  });

  it('handles rapid pause/resume cycles without losing or duplicating time', () => {
    let state = startSession(createSession(makeConfig('tactical', 3, cyclesGoal(4))), 0);
    let clock = 0;
    // Four bursts of 700 ms of active time, with long idle gaps between them.
    for (let i = 0; i < 4; i += 1) {
      clock += 700;
      state = pauseSession(state, clock);
      clock += 5000;
      state = resumeSession(state, clock);
    }
    clock += 700;
    const snapshot = getSnapshot(state, clock);
    expect(snapshot.elapsedMs).toBe(3500);
    // 3 s phases on Tactical: 3.5 s is 0.5 s into Hold Full.
    expect(snapshot.step?.kind).toBe('hold-full');
    expect(snapshot.phaseProgress).toBeCloseTo(0.5 / 3);
    expect(snapshot.phaseSecondsRemaining).toBe(3);
  });

  it('ignores invalid transitions (start while active, resume while not paused)', () => {
    const idle = createSession(config);
    expect(pauseSession(idle, 100)).toBe(idle);
    expect(resumeSession(idle, 100)).toBe(idle);

    const running = startSession(idle, 1000);
    expect(startSession(running, 2000)).toBe(running);
    expect(resumeSession(running, 2000)).toBe(running);

    const paused = pauseSession(running, 2000);
    expect(startSession(paused, 3000)).toBe(paused);
    expect(pauseSession(paused, 3000)).toBe(paused);
  });

  it('derives a completed snapshot even before the next animation frame ticks the state', () => {
    const running = startSession(createSession(config), 0);
    // No tick() call here — the clock has already passed the end.
    const snapshot = getSnapshot(running, 70_000);
    expect(snapshot.status).toBe('completed');
    expect(snapshot.timeRemainingMs).toBe(0);
    expect(tickSession(running, 70_000).status).toBe('completed');
  });
});

describe('reset', () => {
  const config = makeConfig('tactical', 3, cyclesGoal(4)); // 36 s total

  it('returns a running session to idle at zero, keeping the configuration', () => {
    const started = startSession(createSession(config), 0);
    expect(getSnapshot(started, 5000).step?.kind).toBe('hold-full');

    const reset = resetSession(started);
    expect(reset.status).toBe('idle');
    expect(reset.accumulatedMs).toBe(0);
    expect(reset.runStartedAt).toBeNull();
    expect(reset.timeline).toBe(started.timeline);

    const snapshot = getSnapshot(reset, 500_000);
    expect(snapshot).toMatchObject({
      status: 'idle',
      elapsedMs: 0,
      step: null,
      phaseIndex: null,
      phaseProgress: 0,
      phaseSecondsRemaining: null,
      cycle: 1,
      totalCycles: 4,
      timeRemainingMs: 36_000,
      sessionProgress: 0,
      locked: false,
    });
  });

  it('starts fresh from zero at a new anchor time after reset', () => {
    const started = startSession(createSession(config), 0);
    const reset = resetSession(started);
    const restarted = startSession(reset, 200_000);

    expect(restarted.runStartedAt).toBe(200_000);
    expect(getSnapshot(restarted, 201_000)).toMatchObject({
      status: 'running',
      elapsedMs: 1000,
      cycle: 1,
      step: { kind: 'inhale' },
      phaseSecondsRemaining: 2,
    });
  });

  it('resets paused and completed sessions back to idle', () => {
    const paused = pauseSession(startSession(createSession(config), 0), 5000);
    expect(resetSession(paused).status).toBe('idle');
    expect(resetSession(paused).accumulatedMs).toBe(0);

    const completed = tickSession(startSession(createSession(config), 0), 36_000);
    const afterReset = resetSession(completed);
    expect(afterReset.status).toBe('idle');
    expect(afterReset.accumulatedMs).toBe(0);
    expect(getSnapshot(afterReset, 0).timeRemainingMs).toBe(36_000);
  });

  it('is a no-op when already idle', () => {
    const idle = createSession(config);
    expect(resetSession(idle)).toBe(idle);
  });
});

describe('derived helpers', () => {
  it('quantises phase progress to whole seconds for reduced motion', () => {
    expect(quantizeProgress(0, 4)).toBe(0);
    expect(quantizeProgress(0.24, 4)).toBe(0);
    expect(quantizeProgress(0.25, 4)).toBe(0.25);
    expect(quantizeProgress(0.49, 4)).toBe(0.25);
    expect(quantizeProgress(0.5, 4)).toBe(0.5);
    expect(quantizeProgress(0.99, 4)).toBe(0.75);
    expect(quantizeProgress(1, 4)).toBe(1);
    expect(quantizeProgress(-2, 4)).toBe(0);
    expect(quantizeProgress(3, 4)).toBe(1);
    expect(quantizeProgress(0.6, 5)).toBe(0.6);
    expect(quantizeProgress(0.9, 3)).toBeCloseTo(2 / 3);
    expect(quantizeProgress(0.5, 0)).toBe(0);
  });

  it('formats countdown time as MM:SS, rounding partial seconds up', () => {
    expect(formatTime(64_000)).toBe('01:04');
    expect(formatTime(96_000)).toBe('01:36');
    expect(formatTime(300_000)).toBe('05:00');
    expect(formatTime(60_000)).toBe('01:00');
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(-5000)).toBe('00:00');
    expect(formatTime(1)).toBe('00:01');
    expect(formatTime(59_000)).toBe('00:59');
    expect(formatTime(59_001)).toBe('01:00');
  });

  it('builds the compact idle rhythm label for both patterns', () => {
    expect(getRhythmLabel('box', 4)).toBe('4 · 4 · 4 · 4');
    expect(getRhythmLabel('box', 3)).toBe('3 · 3 · 3 · 3');
    expect(getRhythmLabel('tactical', 5)).toBe('5 · 5 · 5');
  });

  it('maps statuses to primary action labels and status pills', () => {
    expect(getPrimaryAction('idle')).toEqual({ action: 'start', label: 'Start' });
    expect(getPrimaryAction('running')).toEqual({ action: 'pause', label: 'Pause' });
    expect(getPrimaryAction('paused')).toEqual({ action: 'resume', label: 'Resume' });
    expect(getPrimaryAction('completed')).toEqual({ action: 'restart', label: 'Start again' });

    expect(getStatusLabel('idle')).toBe('Ready');
    expect(getStatusLabel('running')).toBe('Breathing');
    expect(getStatusLabel('paused')).toBe('Paused');
    expect(getStatusLabel('completed')).toBe('Complete');
  });

  it('creates goals from the UI mode, cycles, and minutes values', () => {
    expect(makeGoal('cycles', 10, 2)).toEqual({ type: 'cycles', cycles: 10 });
    expect(makeGoal('time', 4, 5)).toEqual({ type: 'time', minutes: 5 });
  });
});
