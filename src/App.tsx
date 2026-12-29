import { useMemo, useRef, useState, type ReactNode } from 'react';
import { BreathStage } from './components/BreathStage';
import { ComfortNote } from './components/ComfortNote';
import { ControlPanel } from './components/ControlPanel';
import { Header } from './components/Header';
import {
  DEFAULT_CYCLE_COUNT,
  DEFAULT_PHASE_SECONDS,
  DEFAULT_TIME_MINUTES,
  makeGoal,
  type CycleCount,
  type GoalMode,
  type PatternId,
  type PhaseSeconds,
  type SessionConfig,
  type TimeMinutes,
} from './domain/breathing';
import { useBreathingSession } from './hooks/useBreathingSession';
import {
  PREFERENCE_KEYS,
  getSystemReducedMotion,
  readBooleanPreference,
  writeBooleanPreference,
} from './lib/preferences';

export function App(): ReactNode {
  // Session setup (locked while a session is running or paused).
  const [pattern, setPattern] = useState<PatternId>('box');
  const [phaseSeconds, setPhaseSeconds] = useState<PhaseSeconds>(DEFAULT_PHASE_SECONDS);
  const [goalMode, setGoalMode] = useState<GoalMode>('cycles');
  const [cycles, setCycles] = useState<CycleCount>(DEFAULT_CYCLE_COUNT);
  const [minutes, setMinutes] = useState<TimeMinutes>(DEFAULT_TIME_MINUTES);

  const config = useMemo<SessionConfig>(
    () => ({
      pattern,
      phaseSeconds,
      goal: makeGoal(goalMode, cycles, minutes),
    }),
    [pattern, phaseSeconds, goalMode, cycles, minutes],
  );

  // Local-only comfort preferences.
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    readBooleanPreference(PREFERENCE_KEYS.reducedMotion, getSystemReducedMotion()),
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    readBooleanPreference(PREFERENCE_KEYS.tone, true),
  );
  const [noteDismissed, setNoteDismissed] = useState<boolean>(() =>
    readBooleanPreference(PREFERENCE_KEYS.comfortNoteDismissed, false),
  );

  const session = useBreathingSession(config, { soundEnabled });
  const stageRef = useRef<HTMLElement | null>(null);

  // On phones and tablets the controls sit below the guide, so pressing Start,
  // Resume, or Start again scrolls the guide back into view for the session.
  function bringGuideIntoView(): void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    if (!window.matchMedia('(max-width: 980px)').matches) {
      return;
    }
    const stage = stageRef.current;
    if (stage === null || typeof stage.scrollIntoView !== 'function') {
      return;
    }
    stage.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'center',
    });
  }

  function handlePrimary(): void {
    const wasRunning = session.snapshot.status === 'running';
    session.onPrimary();
    if (!wasRunning) {
      bringGuideIntoView();
    }
  }

  function handleToggleReducedMotion(): void {
    const next = !reducedMotion;
    setReducedMotion(next);
    writeBooleanPreference(PREFERENCE_KEYS.reducedMotion, next);
  }

  function handleToggleSound(): void {
    const next = !soundEnabled;
    setSoundEnabled(next);
    writeBooleanPreference(PREFERENCE_KEYS.tone, next);
  }

  function handleDismissNote(): void {
    setNoteDismissed(true);
    writeBooleanPreference(PREFERENCE_KEYS.comfortNoteDismissed, true);
  }

  return (
    <div
      className="app"
      data-testid="app"
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      data-status={session.snapshot.status}
      data-pattern={pattern}
    >
      <div className="ambient" aria-hidden="true">
        <span className="ambient__orb ambient__orb--one" />
        <span className="ambient__orb ambient__orb--two" />
        <span className="ambient__orb ambient__orb--three" />
      </div>

      <div className="shell">
        <Header
          reducedMotion={reducedMotion}
          soundEnabled={soundEnabled}
          onToggleReducedMotion={handleToggleReducedMotion}
          onToggleSound={handleToggleSound}
        />

        {!noteDismissed ? <ComfortNote onDismiss={handleDismissNote} /> : null}

        <main className="layout">
          <BreathStage
            stageRef={stageRef}
            timeline={session.timeline}
            snapshot={session.snapshot}
            reducedMotion={reducedMotion}
          />
          <ControlPanel
            config={config}
            goalMode={goalMode}
            cycles={cycles}
            minutes={minutes}
            totalMs={session.timeline.totalMs}
            status={session.snapshot.status}
            statusLabel={session.statusLabel}
            locked={session.snapshot.locked}
            primaryAction={session.primaryAction}
            primaryLabel={session.primaryLabel}
            onPatternChange={setPattern}
            onPhaseSecondsChange={setPhaseSeconds}
            onGoalModeChange={setGoalMode}
            onCyclesChange={setCycles}
            onMinutesChange={setMinutes}
            onPrimary={handlePrimary}
            onReset={session.onReset}
          />
        </main>
      </div>
    </div>
  );
}
