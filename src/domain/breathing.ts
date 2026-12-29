/**
 * Reset Breathing — pure pacing domain.
 *
 * Everything in this file is deterministic and side-effect free. The React layer
 * owns wall-clock reads (performance.now) and animation frames; this module owns
 * the rules. Elapsed time is always derived from anchored timestamps, never from
 * accumulated interval callbacks, so throttled frames or slow renders cannot
 * make a session drift.
 */

export type PatternId = 'box' | 'tactical';
export type GeometryId = 'square' | 'triangle';
export type PhaseKind = 'inhale' | 'hold-full' | 'exhale' | 'hold-empty';
export type TimerStatus = 'idle' | 'running' | 'paused' | 'completed';
export type GoalMode = 'cycles' | 'time';

export const PHASE_DURATION_OPTIONS = [3, 4, 5] as const;
export type PhaseSeconds = (typeof PHASE_DURATION_OPTIONS)[number];

export const CYCLE_OPTIONS = [4, 6, 10] as const;
export type CycleCount = (typeof CYCLE_OPTIONS)[number];

export const TIME_OPTIONS_MINUTES = [1, 2, 5] as const;
export type TimeMinutes = (typeof TIME_OPTIONS_MINUTES)[number];

export const DEFAULT_CYCLE_COUNT: CycleCount = 6;
export const DEFAULT_TIME_MINUTES: TimeMinutes = 1;
export const DEFAULT_PHASE_SECONDS: PhaseSeconds = 4;

export interface PatternDefinition {
  readonly id: PatternId;
  readonly name: string;
  readonly blurb: string;
  readonly geometry: GeometryId;
  readonly phaseKinds: readonly PhaseKind[];
}

export const PATTERNS: Record<PatternId, PatternDefinition> = {
  box: {
    id: 'box',
    name: '4-Part Box',
    blurb: 'Inhale · Hold Full · Exhale · Hold Empty',
    geometry: 'square',
    phaseKinds: ['inhale', 'hold-full', 'exhale', 'hold-empty'],
  },
  tactical: {
    id: 'tactical',
    name: '3-Part Tactical',
    blurb: 'Inhale · Hold Full · Exhale',
    geometry: 'triangle',
    phaseKinds: ['inhale', 'hold-full', 'exhale'],
  },
};

export interface PhaseDefinition {
  readonly label: string;
  readonly cue: string;
}

export const PHASES: Record<PhaseKind, PhaseDefinition> = {
  inhale: { label: 'Inhale', cue: 'Breathe in slowly' },
  'hold-full': { label: 'Hold Full', cue: 'Stay soft and still' },
  exhale: { label: 'Exhale', cue: 'Let it go slowly' },
  'hold-empty': { label: 'Hold Empty', cue: 'Rest in the stillness' },
};

export type SessionGoal =
  | { readonly type: 'cycles'; readonly cycles: CycleCount }
  | { readonly type: 'time'; readonly minutes: TimeMinutes };

export interface SessionConfig {
  readonly pattern: PatternId;
  readonly phaseSeconds: PhaseSeconds;
  readonly goal: SessionGoal;
}

export const DEFAULT_CONFIG: SessionConfig = {
  pattern: 'box',
  phaseSeconds: DEFAULT_PHASE_SECONDS,
  goal: { type: 'cycles', cycles: DEFAULT_CYCLE_COUNT },
};

export function makeGoal(mode: GoalMode, cycles: CycleCount, minutes: TimeMinutes): SessionGoal {
  return mode === 'cycles' ? { type: 'cycles', cycles } : { type: 'time', minutes };
}

export interface PhaseStep {
  /** Zero-based index across the whole session. */
  readonly index: number;
  /** One-based cycle number. */
  readonly cycle: number;
  /** Zero-based side of the geometric shape (also the phase slot inside a cycle). */
  readonly sideIndex: number;
  readonly kind: PhaseKind;
  readonly label: string;
  readonly startMs: number;
  readonly endMs: number;
  readonly durationMs: number;
  readonly fullDurationMs: number;
  readonly truncated: boolean;
}

export interface SessionTimeline {
  readonly config: SessionConfig;
  readonly steps: readonly PhaseStep[];
  readonly cycleMs: number;
  readonly totalMs: number;
  readonly totalCycles: number;
  readonly hasPartialFinalCycle: boolean;
}

/**
 * Builds the complete session schedule up front.
 *
 * Cycle goals always contain whole cycles. Time goals run until the exact time
 * boundary; because 1/2/5 minutes divide evenly by 3/4/5 second phases, only the
 * final *cycle* can be partial, but the builder still tolerates a truncated
 * final phase defensively.
 */
export function buildTimeline(config: SessionConfig): SessionTimeline {
  const pattern = PATTERNS[config.pattern];
  const phaseKinds = pattern.phaseKinds;
  const phaseMs = config.phaseSeconds * 1000;
  const cycleMs = phaseMs * phaseKinds.length;
  const totalMs =
    config.goal.type === 'cycles' ? cycleMs * config.goal.cycles : config.goal.minutes * 60_000;

  const totalCycles =
    config.goal.type === 'cycles' ? config.goal.cycles : Math.ceil(totalMs / cycleMs);
  const stepCount = Math.ceil(totalMs / phaseMs);
  const steps: PhaseStep[] = [];

  for (let index = 0; index < stepCount; index += 1) {
    const startMs = index * phaseMs;
    const endMs = Math.min(startMs + phaseMs, totalMs);
    const sideIndex = index % phaseKinds.length;
    const kind = phaseKinds[sideIndex];
    if (kind === undefined) {
      throw new Error(`Pattern ${config.pattern} has no phase at side ${sideIndex}`);
    }
    steps.push({
      index,
      cycle: Math.floor(index / phaseKinds.length) + 1,
      sideIndex,
      kind,
      label: PHASES[kind].label,
      startMs,
      endMs,
      durationMs: endMs - startMs,
      fullDurationMs: phaseMs,
      truncated: endMs - startMs < phaseMs,
    });
  }

  return {
    config,
    steps,
    cycleMs,
    totalMs,
    totalCycles,
    hasPartialFinalCycle: config.goal.type === 'time' && totalMs % cycleMs !== 0,
  };
}

export interface SessionState {
  readonly timeline: SessionTimeline;
  readonly status: TimerStatus;
  /**
   * Active (unpaused) elapsed time banked before the current run segment.
   * In `paused` and `completed` states this is the authoritative elapsed time.
   */
  readonly accumulatedMs: number;
  /** Monotonic clock reading when the current running segment began. */
  readonly runStartedAt: number | null;
}

export function createSession(config: SessionConfig): SessionState {
  return {
    timeline: buildTimeline(config),
    status: 'idle',
    accumulatedMs: 0,
    runStartedAt: null,
  };
}

/** Raw active elapsed time; may exceed totalMs if the frame loop was throttled. */
export function getRawElapsedMs(state: SessionState, now: number): number {
  if (state.status !== 'running' || state.runStartedAt === null) {
    return state.accumulatedMs;
  }
  const segment = Math.max(0, now - state.runStartedAt);
  return state.accumulatedMs + segment;
}

/** Active elapsed time clamped to the session bounds. */
export function getElapsedMs(state: SessionState, now: number): number {
  return Math.min(Math.max(0, getRawElapsedMs(state, now)), state.timeline.totalMs);
}

function completedState(state: SessionState): SessionState {
  return {
    ...state,
    status: 'completed',
    accumulatedMs: state.timeline.totalMs,
    runStartedAt: null,
  };
}

/** Starts a fresh run from idle or completed. No-op while running or paused. */
export function startSession(state: SessionState, now: number): SessionState {
  if (state.status === 'running' || state.status === 'paused') {
    return state;
  }
  return {
    ...state,
    status: 'running',
    accumulatedMs: 0,
    runStartedAt: now,
  };
}

/** Pauses a running session, banking elapsed time at the exact pause instant. */
export function pauseSession(state: SessionState, now: number): SessionState {
  if (state.status !== 'running') {
    return state;
  }
  const elapsedMs = getRawElapsedMs(state, now);
  if (elapsedMs >= state.timeline.totalMs) {
    return completedState(state);
  }
  return {
    ...state,
    status: 'paused',
    accumulatedMs: elapsedMs,
    runStartedAt: null,
  };
}

/** Resumes a paused session from its banked elapsed time. */
export function resumeSession(state: SessionState, now: number): SessionState {
  if (state.status !== 'paused') {
    return state;
  }
  if (state.accumulatedMs >= state.timeline.totalMs) {
    return completedState(state);
  }
  return {
    ...state,
    status: 'running',
    runStartedAt: now,
  };
}

/** Returns to idle at zero elapsed while keeping the selected configuration. */
export function resetSession(state: SessionState): SessionState {
  if (state.status === 'idle') {
    return state;
  }
  return {
    ...state,
    status: 'idle',
    accumulatedMs: 0,
    runStartedAt: null,
  };
}

/**
 * Normalises a running session at `now`. Only completion changes state; all
 * intermediate progress is derived on demand, so tick frequency is irrelevant
 * to timing accuracy.
 */
export function tickSession(state: SessionState, now: number): SessionState {
  if (state.status !== 'running') {
    return state;
  }
  if (getRawElapsedMs(state, now) >= state.timeline.totalMs) {
    return completedState(state);
  }
  return state;
}

export interface SessionSnapshot {
  readonly status: TimerStatus;
  readonly elapsedMs: number;
  readonly step: PhaseStep | null;
  readonly phaseIndex: number | null;
  /** One-based cycle currently in progress (1 while idle, totalCycles when complete). */
  readonly cycle: number;
  readonly totalCycles: number;
  /** Linear 0..1 progress through the current phase (0 when no phase is active). */
  readonly phaseProgress: number;
  /** Countdown shown in the centre, from phase length down to 1. Null when inactive. */
  readonly phaseSecondsRemaining: number | null;
  readonly timeRemainingMs: number;
  readonly sessionProgress: number;
  /** True while settings should be locked (running or paused). */
  readonly locked: boolean;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function findStepIndex(timeline: SessionTimeline, elapsedMs: number): number {
  const { steps } = timeline;
  for (let index = steps.length - 1; index >= 0; index -= 1) {
    const step = steps[index];
    if (step !== undefined && elapsedMs >= step.startMs) {
      return index;
    }
  }
  return 0;
}

/** Derives everything the UI needs from the state and a monotonic clock reading. */
export function getSnapshot(state: SessionState, now: number): SessionSnapshot {
  const { timeline } = state;
  const elapsedMs = getElapsedMs(state, now);
  const isComplete = state.status === 'completed' || elapsedMs >= timeline.totalMs;

  if (isComplete) {
    return {
      status: 'completed',
      elapsedMs: timeline.totalMs,
      step: null,
      phaseIndex: null,
      cycle: timeline.totalCycles,
      totalCycles: timeline.totalCycles,
      phaseProgress: 0,
      phaseSecondsRemaining: null,
      timeRemainingMs: 0,
      sessionProgress: 1,
      locked: false,
    };
  }

  if (state.status === 'idle') {
    return {
      status: 'idle',
      elapsedMs: 0,
      step: null,
      phaseIndex: null,
      cycle: 1,
      totalCycles: timeline.totalCycles,
      phaseProgress: 0,
      phaseSecondsRemaining: null,
      timeRemainingMs: timeline.totalMs,
      sessionProgress: 0,
      locked: false,
    };
  }

  const phaseIndex = findStepIndex(timeline, elapsedMs);
  const step = timeline.steps[phaseIndex];
  if (step === undefined) {
    throw new Error('Session timeline has no phases');
  }

  const rawProgress = step.durationMs > 0 ? (elapsedMs - step.startMs) / step.durationMs : 0;
  const phaseProgress = clamp01(rawProgress);
  const remainingInPhaseMs = Math.max(0, step.endMs - elapsedMs);
  const rawSeconds = Math.ceil(remainingInPhaseMs / 1000);
  const phaseSecondsRemaining = Math.min(
    timeline.config.phaseSeconds,
    Math.max(1, rawSeconds),
  );

  return {
    status: state.status,
    elapsedMs,
    step,
    phaseIndex,
    cycle: step.cycle,
    totalCycles: timeline.totalCycles,
    phaseProgress,
    phaseSecondsRemaining,
    timeRemainingMs: Math.max(0, timeline.totalMs - elapsedMs),
    sessionProgress: clamp01(elapsedMs / timeline.totalMs),
    locked: true,
  };
}

/**
 * Quantises phase progress into whole-second steps. Used by the reduced-motion
 * visual mode so the marker and breathing guide advance gently once per second
 * instead of flowing continuously.
 */
export function quantizeProgress(progress: number, steps: number): number {
  const safeProgress = clamp01(progress);
  if (steps <= 0) {
    return 0;
  }
  return Math.floor(safeProgress * steps) / steps;
}

/** Formats a millisecond duration as a countdown clock (MM:SS, rounding seconds up). */
export function formatTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** The compact rhythm shown while idle, e.g. "4 · 4 · 4 · 4". */
export function getRhythmLabel(pattern: PatternId, phaseSeconds: PhaseSeconds): string {
  return PATTERNS[pattern].phaseKinds.map(() => phaseSeconds).join(' · ');
}

/** Human label for the current primary action. */
export type PrimaryAction = 'start' | 'pause' | 'resume' | 'restart';

export function getPrimaryAction(status: TimerStatus): {
  readonly action: PrimaryAction;
  readonly label: string;
} {
  switch (status) {
    case 'idle':
      return { action: 'start', label: 'Start' };
    case 'running':
      return { action: 'pause', label: 'Pause' };
    case 'paused':
      return { action: 'resume', label: 'Resume' };
    case 'completed':
      return { action: 'restart', label: 'Start again' };
  }
}

/** Human label for the session status pill. */
export function getStatusLabel(status: TimerStatus): string {
  switch (status) {
    case 'idle':
      return 'Ready';
    case 'running':
      return 'Breathing';
    case 'paused':
      return 'Paused';
    case 'completed':
      return 'Complete';
  }
}
