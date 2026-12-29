import type { ReactNode } from 'react';
import {
  CYCLE_OPTIONS,
  PATTERNS,
  PHASE_DURATION_OPTIONS,
  TIME_OPTIONS_MINUTES,
  formatTime,
  type CycleCount,
  type GoalMode,
  type PatternId,
  type PhaseSeconds,
  type PrimaryAction,
  type SessionConfig,
  type TimeMinutes,
  type TimerStatus,
} from '../domain/breathing';
import { CheckIcon, PauseIcon, PatternGlyph, PlayIcon, ResetIcon } from './Icons';

const PATTERN_ORDER: readonly PatternId[] = ['box', 'tactical'];
const GOAL_MODES: readonly GoalMode[] = ['cycles', 'time'];

export interface ControlPanelProps {
  readonly config: SessionConfig;
  readonly goalMode: GoalMode;
  readonly cycles: CycleCount;
  readonly minutes: TimeMinutes;
  readonly totalMs: number;
  readonly status: TimerStatus;
  readonly statusLabel: string;
  readonly locked: boolean;
  readonly primaryAction: PrimaryAction;
  readonly primaryLabel: string;
  readonly onPatternChange: (pattern: PatternId) => void;
  readonly onPhaseSecondsChange: (phaseSeconds: PhaseSeconds) => void;
  readonly onGoalModeChange: (mode: GoalMode) => void;
  readonly onCyclesChange: (cycles: CycleCount) => void;
  readonly onMinutesChange: (minutes: TimeMinutes) => void;
  readonly onPrimary: () => void;
  readonly onReset: () => void;
}

export function ControlPanel({
  config,
  goalMode,
  cycles,
  minutes,
  totalMs,
  status,
  statusLabel,
  locked,
  primaryAction,
  primaryLabel,
  onPatternChange,
  onPhaseSecondsChange,
  onGoalModeChange,
  onCyclesChange,
  onMinutesChange,
  onPrimary,
  onReset,
}: ControlPanelProps): ReactNode {
  const geometryLabel = PATTERNS[config.pattern].geometry === 'square' ? 'Square path' : 'Triangle path';

  return (
    <aside className="panel" aria-label="Session setup" data-testid="control-panel">
      <div className="panel__head">
        <div>
          <p className="eyebrow">Session</p>
          <h1 className="panel__title">Set your rhythm</h1>
        </div>
        <span
          className={`status-pill status-pill--${status}`}
          data-testid="session-status"
          data-status={status}
        >
          <span className="status-pill__dot" aria-hidden="true" />
          {statusLabel}
        </span>
      </div>

      <div className="settings">
        {/* Pattern */}
        <fieldset className="field" disabled={locked} data-testid="pattern-fieldset">
          <legend className="sr-only">Pattern</legend>
          <div className="field__head" aria-hidden="true">
            <span className="field__label">Pattern</span>
            <span className="field__meta">{geometryLabel}</span>
          </div>
          <div className="pattern-grid">
            {PATTERN_ORDER.map((patternId) => {
              const definition = PATTERNS[patternId];
              const selected = config.pattern === patternId;
              return (
                <label className="pattern-option" key={patternId}>
                  <input
                    type="radio"
                    name="pattern"
                    value={patternId}
                    className="sr-only"
                    checked={selected}
                    onChange={() => {
                      onPatternChange(patternId);
                    }}
                    aria-label={definition.name}
                    aria-describedby={`pattern-desc-${patternId}`}
                  />
                  <span className="pattern-option__surface">
                    <span className="pattern-option__top">
                      <span className="pattern-option__glyph" aria-hidden="true">
                        <PatternGlyph pattern={patternId} />
                      </span>
                      <span className="pattern-option__tick" aria-hidden="true">
                        <CheckIcon />
                      </span>
                    </span>
                    <span className="pattern-option__name">{definition.name}</span>
                    <span className="pattern-option__desc" id={`pattern-desc-${patternId}`}>
                      {definition.blurb}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Phase duration */}
        <fieldset className="field" disabled={locked} data-testid="duration-fieldset">
          <legend className="sr-only">Phase length</legend>
          <div className="field__head" aria-hidden="true">
            <span className="field__label">Phase length</span>
            <span className="field__meta">{config.phaseSeconds} seconds per phase</span>
          </div>
          <div className="segmented segmented--3">
            {PHASE_DURATION_OPTIONS.map((seconds) => (
              <label className="segmented__option" key={seconds}>
                <input
                  type="radio"
                  name="phase-seconds"
                  value={seconds}
                  className="sr-only"
                  checked={config.phaseSeconds === seconds}
                  onChange={() => {
                    onPhaseSecondsChange(seconds);
                  }}
                  aria-label={`${seconds} seconds per phase`}
                />
                <span className="segmented__surface">{seconds}s</span>
              </label>
            ))}
          </div>
        </fieldset>

        {/* Session length */}
        <fieldset className="field" disabled={locked} data-testid="session-fieldset">
          <legend className="sr-only">Session length</legend>
          <div className="field__head" aria-hidden="true">
            <span className="field__label">Session</span>
            <span className="field__meta" data-testid="session-total">
              {formatTime(totalMs)} total
            </span>
          </div>

          <div className="segmented segmented--2 mode-switch">
            {GOAL_MODES.map((mode) => (
              <label className="segmented__option" key={mode}>
                <input
                  type="radio"
                  name="goal-mode"
                  value={mode}
                  className="sr-only"
                  checked={goalMode === mode}
                  onChange={() => {
                    onGoalModeChange(mode);
                  }}
                  aria-label={mode === 'cycles' ? 'By cycles' : 'By time'}
                />
                <span className="segmented__surface">
                  {mode === 'cycles' ? 'By cycles' : 'By time'}
                </span>
              </label>
            ))}
          </div>

          <div className="chips" role="group" aria-label={goalMode === 'cycles' ? 'Cycles' : 'Time'}>
            {goalMode === 'cycles'
              ? CYCLE_OPTIONS.map((cycleCount) => (
                  <label className="chip-option" key={cycleCount}>
                    <input
                      type="radio"
                      name="session-length"
                      value={cycleCount}
                      className="sr-only"
                      checked={cycles === cycleCount}
                      onChange={() => {
                        onCyclesChange(cycleCount);
                      }}
                      aria-label={`${cycleCount} cycles`}
                    />
                    <span className="chip-option__surface">
                      <strong>{cycleCount}</strong>
                      <span>cycles</span>
                    </span>
                  </label>
                ))
              : TIME_OPTIONS_MINUTES.map((optionMinutes) => (
                  <label className="chip-option" key={optionMinutes}>
                    <input
                      type="radio"
                      name="session-length"
                      value={optionMinutes}
                      className="sr-only"
                      checked={minutes === optionMinutes}
                      onChange={() => {
                        onMinutesChange(optionMinutes);
                      }}
                      aria-label={optionMinutes === 1 ? '1 minute' : `${optionMinutes} minutes`}
                    />
                    <span className="chip-option__surface">
                      <strong>{optionMinutes}</strong>
                      <span>min</span>
                    </span>
                  </label>
                ))}
          </div>
        </fieldset>
      </div>

      <div className="actions">
        <button
          type="button"
          className={`btn btn--primary btn--${primaryAction}`}
          data-testid="primary-action"
          data-action={primaryAction}
          onClick={onPrimary}
        >
          {primaryAction === 'pause' ? (
            <PauseIcon className="btn__icon" />
          ) : (
            <PlayIcon className="btn__icon" />
          )}
          <span>{primaryLabel}</span>
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          data-testid="reset-action"
          onClick={onReset}
          disabled={status === 'idle'}
        >
          <ResetIcon className="btn__icon" />
          <span>Reset</span>
        </button>
      </div>

      <p className="panel__footnote">Settings lock while breathing — reset to adjust.</p>
    </aside>
  );
}
