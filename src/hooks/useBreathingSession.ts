import { useCallback, useEffect, useRef, useState } from 'react';
import { TonePlayer } from '../audio/tone';
import {
  createSession,
  getPrimaryAction,
  getSnapshot,
  getStatusLabel,
  pauseSession,
  resetSession,
  resumeSession,
  startSession,
  tickSession,
  type PrimaryAction,
  type SessionConfig,
  type SessionSnapshot,
  type SessionState,
  type SessionTimeline,
} from '../domain/breathing';

export interface UseBreathingSessionOptions {
  readonly soundEnabled: boolean;
}

export interface BreathingSessionController {
  readonly snapshot: SessionSnapshot;
  readonly timeline: SessionTimeline;
  readonly primaryAction: PrimaryAction;
  readonly primaryLabel: string;
  readonly statusLabel: string;
  readonly onPrimary: () => void;
  readonly onReset: () => void;
}

const COMPLETE_CUE = -1;

function monotonicNow(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

/**
 * React binding for the pure pacing state machine.
 *
 * - State transitions (start / pause / resume / reset / tick) are computed by
 *   the domain module from monotonic timestamps.
 * - A requestAnimationFrame loop only drives visual progress and calls
 *   `tickSession` to normalise completion; its cadence never affects timing.
 * - Phase-transition cues are triggered once per phase; resuming mid-phase does
 *   not replay the tone.
 */
export function useBreathingSession(
  config: SessionConfig,
  options: UseBreathingSessionOptions,
): BreathingSessionController {
  const { soundEnabled } = options;

  const [state, setState] = useState<SessionState>(() => createSession(config));
  const stateRef = useRef<SessionState>(state);
  const [now, setNow] = useState<number>(() => monotonicNow());

  // Changing the setup starts a fresh idle session. Adjusting during render
  // (React's "derive state from props" pattern) keeps the HUD and controls in
  // lockstep with the new configuration without an intermediate stale frame.
  if (state.timeline.config !== config) {
    const fresh = createSession(config);
    stateRef.current = fresh;
    setState(fresh);
  }

  const toneRef = useRef<TonePlayer | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const lastCueRef = useRef<number | null>(null);

  const commit = useCallback((next: SessionState, at?: number): void => {
    stateRef.current = next;
    setState(next);
    if (at !== undefined) {
      setNow(at);
    }
  }, []);

  const getTone = useCallback((): TonePlayer => {
    if (toneRef.current === null) {
      toneRef.current = new TonePlayer({ enabled: soundEnabledRef.current });
    }
    return toneRef.current;
  }, []);

  // Drive visual progress and completion normalisation while running.
  useEffect(() => {
    if (state.status !== 'running') {
      return;
    }
    let frameId = 0;
    const onFrame = (timestamp: number): void => {
      const current = stateRef.current;
      if (current.status !== 'running') {
        return;
      }
      const next = tickSession(current, timestamp);
      if (next !== current) {
        stateRef.current = next;
        setState(next);
        setNow(timestamp);
        return;
      }
      setNow(timestamp);
      frameId = requestAnimationFrame(onFrame);
    };
    frameId = requestAnimationFrame(onFrame);
    return (): void => {
      cancelAnimationFrame(frameId);
    };
  }, [state.status]);

  const snapshot = getSnapshot(state, now);
  const currentStepIndex = snapshot.step?.index ?? null;
  const currentStepKind = snapshot.step?.kind ?? null;

  // Soft Web Audio transition cues, played once per phase and once on completion.
  // Dependencies are the semantic transitions only (status / active step), so
  // this does not re-run on every animation frame.
  useEffect(() => {
    if (snapshot.status === 'idle') {
      lastCueRef.current = null;
      return;
    }
    if (snapshot.status === 'completed') {
      if (lastCueRef.current !== COMPLETE_CUE) {
        lastCueRef.current = COMPLETE_CUE;
        if (soundEnabledRef.current) {
          getTone().playComplete();
        }
      }
      return;
    }
    if (
      snapshot.status === 'running' &&
      currentStepIndex !== null &&
      currentStepKind !== null &&
      lastCueRef.current !== currentStepIndex
    ) {
      lastCueRef.current = currentStepIndex;
      if (soundEnabledRef.current) {
        const tone = getTone();
        void tone.unlock();
        tone.playPhase(currentStepKind);
      }
    }
  }, [snapshot.status, currentStepIndex, currentStepKind, getTone]);

  // Keep the tone player's enabled flag in sync (and unlock on enabling gesture).
  useEffect(() => {
    const tone = toneRef.current;
    if (tone === null) {
      return;
    }
    tone.setEnabled(soundEnabled);
    if (soundEnabled) {
      void tone.unlock();
    }
  }, [soundEnabled]);

  // Release the AudioContext on unmount.
  useEffect(
    () => (): void => {
      toneRef.current?.dispose();
      toneRef.current = null;
    },
    [],
  );

  const onPrimary = useCallback((): void => {
    const current = stateRef.current;
    const at = monotonicNow();
    if (current.status === 'idle' || current.status === 'completed') {
      if (soundEnabledRef.current) {
        void getTone().unlock();
      }
      commit(startSession(current, at), at);
      return;
    }
    if (current.status === 'running') {
      commit(pauseSession(current, at), at);
      return;
    }
    if (soundEnabledRef.current) {
      void getTone().unlock();
    }
    commit(resumeSession(current, at), at);
  }, [commit, getTone]);

  const onReset = useCallback((): void => {
    commit(resetSession(stateRef.current), monotonicNow());
  }, [commit]);

  const primary = getPrimaryAction(snapshot.status);

  return {
    snapshot,
    timeline: state.timeline,
    primaryAction: primary.action,
    primaryLabel: primary.label,
    statusLabel: getStatusLabel(snapshot.status),
    onPrimary,
    onReset,
  };
}
