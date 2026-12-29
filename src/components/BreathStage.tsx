import type { CSSProperties, ReactNode, Ref } from 'react';
import {
  PATTERNS,
  PHASES,
  formatTime,
  getRhythmLabel,
  quantizeProgress,
  type PhaseKind,
  type SessionSnapshot,
  type SessionTimeline,
  type TimerStatus,
} from '../domain/breathing';
import {
  GEOMETRIES,
  PHASE_THEMES,
  getOrbLevel,
  getOrbRadius,
  getPhaseTheme,
  getPointOnSide,
} from '../ui/theme';
import { PatternGlyph } from './Icons';

export interface BreathStageProps {
  readonly stageRef?: Ref<HTMLElement>;
  readonly timeline: SessionTimeline;
  readonly snapshot: SessionSnapshot;
  readonly reducedMotion: boolean;
}

interface VisualState {
  readonly markerSide: number;
  readonly markerProgress: number;
  readonly orbLevel: number;
}

function buildAnnouncement(
  status: TimerStatus,
  snapshot: SessionSnapshot,
  patternName: string,
  phaseSeconds: number,
): string {
  switch (status) {
    case 'idle':
      return `Ready. ${patternName}, ${phaseSeconds} seconds per phase.`;
    case 'running':
      return snapshot.step
        ? `${snapshot.step.label}. Cycle ${snapshot.cycle} of ${snapshot.totalCycles}.`
        : 'Breathing.';
    case 'paused':
      return snapshot.step ? `Paused in ${snapshot.step.label}.` : 'Paused.';
    case 'completed':
      return 'Session complete.';
  }
}

export function BreathStage({
  stageRef,
  timeline,
  snapshot,
  reducedMotion,
}: BreathStageProps): ReactNode {
  const { pattern, phaseSeconds } = timeline.config;
  const patternDefinition = PATTERNS[pattern];
  const geometry = GEOMETRIES[patternDefinition.geometry];
  const status = snapshot.status;
  const isActive = (status === 'running' || status === 'paused') && snapshot.step !== null;
  const activeKind: PhaseKind | null = isActive && snapshot.step ? snapshot.step.kind : null;
  const theme = getPhaseTheme(activeKind, status);

  const lastStep = timeline.steps[timeline.steps.length - 1];

  let visual: VisualState;
  if (status === 'completed') {
    const sideIndex = lastStep?.sideIndex ?? 0;
    visual = {
      markerSide: sideIndex,
      markerProgress: 1,
      orbLevel: lastStep ? getOrbLevel(lastStep.kind, 1) : 0,
    };
  } else if (isActive && snapshot.step !== null && activeKind !== null) {
    // In reduced-motion mode the marker and guide advance once per whole second
    // instead of flowing continuously. The timer itself remains exact.
    const progress = reducedMotion
      ? quantizeProgress(snapshot.phaseProgress, phaseSeconds)
      : snapshot.phaseProgress;
    visual = {
      markerSide: snapshot.step.sideIndex,
      markerProgress: progress,
      orbLevel: getOrbLevel(activeKind, progress),
    };
  } else {
    visual = { markerSide: 0, markerProgress: 0, orbLevel: 0 };
  }

  const orbRadius = getOrbRadius(geometry, visual.orbLevel);
  const markerPoint = getPointOnSide(geometry, visual.markerSide, visual.markerProgress);
  const sideStart = getPointOnSide(geometry, visual.markerSide, 0);

  const stageStyle = {
    '--phase-accent': theme.accent,
    '--phase-rgb': theme.rgb,
  } as CSSProperties;

  const announcement = buildAnnouncement(status, snapshot, patternDefinition.name, phaseSeconds);

  const sequence = patternDefinition.phaseKinds.map((kind, index) => {
    const isCurrent = isActive && snapshot.step?.sideIndex === index;
    const stepStyle = {
      '--step-accent': PHASE_THEMES[kind].accent,
      '--step-rgb': PHASE_THEMES[kind].rgb,
    } as CSSProperties;
    return { kind, index, isCurrent, stepStyle };
  });

  const centerSeconds = snapshot.phaseSecondsRemaining ?? phaseSeconds;
  const centerStepLabel = snapshot.step?.label ?? '';

  return (
    <section
      ref={stageRef}
      className="stage"
      aria-label="Breathing guide"
      data-testid="stage"
      data-status={status}
      data-phase={activeKind ?? 'none'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      style={stageStyle}
    >
      <div className="hud">
        <div className="hud__identity">
          <span className="hud__glyph" aria-hidden="true">
            <PatternGlyph pattern={pattern} />
          </span>
          <span className="hud__identity-text">
            <span className="hud__eyebrow">Pattern</span>
            <span className="hud__pattern-name" data-testid="pattern-summary">
              {patternDefinition.name}
            </span>
          </span>
        </div>

        <div className="hud__stats">
          <div className="hud__stat">
            <span className="hud__stat-label">Cycle</span>
            <span className="hud__stat-value" data-testid="cycle-progress">
              {snapshot.cycle} <span className="hud__sep">/</span> {snapshot.totalCycles}
            </span>
          </div>
          <span className="hud__divider" aria-hidden="true" />
          <div className="hud__stat">
            <span className="hud__stat-label">Time left</span>
            <span className="hud__stat-value hud__stat-value--time" data-testid="time-remaining">
              {formatTime(snapshot.timeRemainingMs)}
            </span>
          </div>
        </div>
      </div>

      <div
        className="breath-visual"
        data-testid="breath-visual"
        data-orb-level={visual.orbLevel.toFixed(3)}
        data-marker-side={visual.markerSide}
        data-marker-progress={visual.markerProgress.toFixed(3)}
      >
        <svg
          className="breath-svg"
          viewBox="0 0 560 560"
          role="presentation"
          aria-hidden="true"
          focusable="false"
          data-testid="breath-svg"
          data-geometry={geometry.id}
        >
          <defs>
            <radialGradient id="orb-body-gradient" cx="50%" cy="40%" r="68%">
              <stop
                offset="0%"
                style={{
                  stopColor: theme.accent,
                  stopOpacity: 0.4,
                  transition: 'stop-color 500ms ease',
                }}
              />
              <stop
                offset="55%"
                style={{
                  stopColor: theme.accent,
                  stopOpacity: 0.16,
                  transition: 'stop-color 500ms ease',
                }}
              />
              <stop offset="100%" stopColor="#0c2138" stopOpacity="0.1" />
            </radialGradient>

            <radialGradient id="orb-halo-gradient" cx="50%" cy="50%" r="50%">
              <stop
                offset="0%"
                style={{
                  stopColor: theme.accent,
                  stopOpacity: 0.2,
                  transition: 'stop-color 500ms ease',
                }}
              />
              <stop offset="55%" stopColor={theme.accent} stopOpacity="0.07" />
              <stop offset="100%" stopColor={theme.accent} stopOpacity="0" />
            </radialGradient>

            <radialGradient id="shape-fill-gradient" cx="50%" cy="50%" r="62%">
              <stop offset="0%" stopColor="#16324f" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#081422" stopOpacity="0.06" />
            </radialGradient>

            <radialGradient id="marker-halo-gradient" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={theme.accent} stopOpacity="0.5" />
              <stop offset="55%" stopColor={theme.accent} stopOpacity="0.16" />
              <stop offset="100%" stopColor={theme.accent} stopOpacity="0" />
            </radialGradient>

            <filter id="marker-blur" x="-150%" y="-150%" width="400%" height="400%">
              <feGaussianBlur stdDeviation="5.5" />
            </filter>
          </defs>

          {/* Soft ambient glow that breathes with the session */}
          <circle
            cx="280"
            cy="280"
            r={geometry.haloRadius}
            fill="url(#orb-halo-gradient)"
            className="orb-halo"
          />

          {/* Closed geometric path: square for Box, triangle for Tactical */}
          <path
            d={geometry.closedPath}
            fill="url(#shape-fill-gradient)"
            className="shape-fill"
          />
          <path
            d={geometry.closedPath}
            fill="none"
            className="shape-base"
            strokeLinejoin="round"
          />

          {/* Glowing marker trail along the active side */}
          {visual.markerProgress > 0 ? (
            <line
              x1={sideStart.x}
              y1={sideStart.y}
              x2={markerPoint.x}
              y2={markerPoint.y}
              className="shape-progress"
              strokeLinecap="round"
            />
          ) : null}

          {geometry.vertices.map((vertex, index) => (
            <circle
              key={index}
              cx={vertex.x}
              cy={vertex.y}
              r="5.2"
              className="shape-vertex"
            />
          ))}

          {/* Central breathing guide */}
          <circle cx="280" cy="280" r={geometry.guideRadius} className="orb-guide" />
          <circle cx="280" cy="280" r={orbRadius + 5} className="orb-ring-soft" />
          <circle
            cx="280"
            cy="280"
            r={orbRadius}
            fill="url(#orb-body-gradient)"
            className="orb-body"
            data-testid="breath-orb"
            data-orb-level={visual.orbLevel.toFixed(3)}
            data-orb-radius={orbRadius.toFixed(2)}
          />
          <circle cx="280" cy="280" r={orbRadius} className="orb-rim" />
          <circle
            cx="280"
            cy="280"
            r={Math.max(orbRadius * 0.72, 1)}
            className="orb-inner"
          />

          {/* Steady glowing marker: linear travel, one side per phase */}
          <g
            className="marker"
            transform={`translate(${markerPoint.x} ${markerPoint.y})`}
            data-testid="breath-marker"
            data-marker-x={markerPoint.x.toFixed(2)}
            data-marker-y={markerPoint.y.toFixed(2)}
          >
            <circle r="38" fill="url(#marker-halo-gradient)" className="marker__halo" />
            <circle r="12" fill={theme.accent} filter="url(#marker-blur)" className="marker__aura" />
            <circle r="6.4" fill={theme.accent} className="marker__glow" />
            <circle r="3" fill="#f8fffd" className="marker__core" />
          </g>
        </svg>

        {/* Centre display: phase name + exact second count */}
        <div className="breath-center" data-testid="breath-center">
          {status === 'idle' ? (
            <>
              <p className="breath-center__kicker">{getRhythmLabel(pattern, phaseSeconds)}</p>
              <p className="breath-center__title" data-testid="center-title">
                Ready
              </p>
              <p className="breath-center__hint">Press start and follow the marker.</p>
            </>
          ) : null}

          {status === 'completed' ? (
            <>
              <p className="breath-center__kicker">Session complete</p>
              <p
                className="breath-center__title breath-center__title--complete"
                data-testid="center-title"
              >
                You’re reset.
              </p>
              <p className="breath-center__hint">Begin again whenever you like.</p>
            </>
          ) : null}

          {status === 'running' || status === 'paused' ? (
            <>
              <p className="breath-center__phase" data-testid="phase-label">
                {centerStepLabel}
              </p>
              <p className="breath-center__count">
                <span className="breath-center__number" data-testid="phase-count">
                  {centerSeconds}
                </span>
                <span className="breath-center__unit" aria-hidden="true">
                  sec
                </span>
              </p>
              <p className="breath-center__hint" data-testid="phase-cue">
                {status === 'paused'
                  ? 'Paused · resume when ready'
                  : activeKind
                    ? PHASES[activeKind].cue
                    : ''}
              </p>
            </>
          ) : null}
        </div>
      </div>

      <ol className="phase-sequence" aria-label="Phase sequence" data-testid="phase-sequence">
        {sequence.map(({ kind, index, isCurrent, stepStyle }) => (
          <li
            key={`${kind}-${index}`}
            className={`phase-step${isCurrent ? ' is-active' : ''}`}
            data-testid="phase-step"
            data-kind={kind}
            data-active={isCurrent ? 'true' : 'false'}
            aria-current={isCurrent ? 'step' : undefined}
            style={stepStyle}
          >
            <span className="phase-step__dot" aria-hidden="true" />
            <span className="phase-step__label">{PHASES[kind].label}</span>
            <span className="phase-step__seconds">{phaseSeconds}s</span>
          </li>
        ))}
      </ol>

      <p
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="live-announcement"
      >
        {announcement}
      </p>
    </section>
  );
}
