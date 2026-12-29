# ADR-0001 — Anchor pacing to monotonic timestamps in a pure domain module

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Reset Breathing engineering (architecture + QA)

## Context

A paced breathing guide must be trustworthy: a "4 second" inhale has to last four
seconds even when the browser throttles animation frames in a background tab, a
frame takes too long to render, or the device's wall clock is adjusted. The
session also has to support pause, resume, reset, and two different ways to end
(a fixed number of cycles or an exact time budget). The same rules need to be
cheap to test without a browser and observable end-to-end with a deterministic
clock.

The app is intentionally small and has no server component, so correctness should
come from a small, explicit core rather than a framework or third-party timer.

## Decision

1. **One pure domain module owns all pacing rules.** `src/domain/breathing.ts`
   contains the timeline builder, state transitions (`startSession`,
   `pauseSession`, `resumeSession`, `resetSession`, `tickSession`), and snapshot
   derivation (`getSnapshot`). It has no React, DOM, timer, or audio imports and
   never reads a clock itself; callers pass `now`.
2. **A session is fully described by three fields plus its timeline:**
   `status`, `accumulatedMs` (active time banked before the current run segment),
   and `runStartedAt` (monotonic reading when the current running segment began).
   Elapsed time is always **derived**:

   ```text
   rawElapsed = status === 'running'
     ? accumulatedMs + max(0, now - runStartedAt)
     : accumulatedMs
   elapsed = clamp(rawElapsed, 0, totalMs)
   ```

   Pausing banks `rawElapsed` into `accumulatedMs` and clears `runStartedAt`;
   resuming sets a fresh `runStartedAt` without touching `accumulatedMs`. Time
   spent paused therefore never accrues.
3. **Build the complete timeline up front.** `buildTimeline(config)` expands the
   pattern, phase length, and goal into concrete `PhaseStep` records with
   `startMs`, `endMs`, `cycle`, `sideIndex`, and `kind`. A time goal ends at
   exactly `minutes × 60 000 ms`; the last cycle may be partial and is still
   represented as normal steps (the builder also tolerates a truncated final
   phase defensively).
4. **Animation frames never accumulate time.** `requestAnimationFrame` only
   samples a new `now` and calls `tickSession`, which does nothing except move a
   running session to `completed` once `rawElapsed >= totalMs`. Frames may be
   late, coalesced, or missing without changing any displayed value.
5. **The UI derives everything from `getSnapshot(state, now)`.** Phase index is
   found by timestamp, phase progress is `(elapsed - step.startMs) / duration`,
   the centre countdown is `ceil(remainingInPhaseMs / 1000)` clamped to
   `1..phaseSeconds`, time left uses ceiling-seconds `MM:SS`, and completion is
   reported at exactly `totalMs`.
6. **Clock source.** The React binding reads `performance.now()` (falling back to
   `Date.now()` only if unavailable). Time goals use `ceil(totalMs / cycleMs)`
   as the displayed cycle total so "1 / 4" reflects that a fourth cycle starts.

## Options considered

| Option | Why not |
| --- | --- |
| `setInterval` / rAF callback accumulation (`elapsed += dt`) | Drifts with throttling, late frames, and pause bookkeeping; every missed frame is lost time. |
| Countdown deadline stored as a wall-clock timestamp | Vulnerable to system clock changes and timezone/DST adjustments; still needs special pause handling. |
| Web Animations / CSS animations as the source of truth | Couples timing to rendering and compositor throttling; awkward to pause/resume accurately and to read exact remaining seconds. |
| External state-machine or timer library | Adds dependency and API surface for a small, fully specified problem; less transparent to test. |
| Compute phases lazily in components | Spreads timing rules across UI files and makes exact boundary behaviour harder to verify. |

## Consequences

**Positive**

- No cumulative drift: 96 one-second frames and one 96-second jump produce the
  same snapshot.
- Pause/resume is exact and trivial to reason about; paused wall time is excluded.
- The whole engine is deterministic and covered by fast unit tests, including
  millisecond boundaries and partial final cycles.
- End-to-end tests can replace only `performance.now`/`requestAnimationFrame`
  with a virtual clock (see ADR-0003) and still exercise the real app.
- A frame that skips several phases on return from a background tab plays at most
  the cue for the phase now on screen (or the completion chord), not a burst of
  stale cues.

**Negative / trade-offs**

- The timeline is materialised in memory. It is tiny for the allowed options
  (at most 300 s / 3 s = 100 steps), but this design is not intended for
  unbounded sessions.
- Display rules such as "cycle 1 / 4" for a 1-minute Box session with 12 s left
  in the last cycle are a deliberate product choice (ceil) rather than an
  accident of floating-point division.
- Reading state requires passing `now`; the React binding owns that integration
  rather than the domain reading a global clock.

## Verification

- `src/domain/breathing.test.ts` covers timeline construction, exact
  boundaries, pause/resume bookkeeping, completion normalisation, countdown
  clamping, reduced-motion quantisation, and formatting.
- `tests/e2e/pacing.spec.ts` drives the production bundle in Chromium with a
  virtual clock and checks exact 1 ms before/at completion for cycle and time
  goals, marker sides/progress, and guide radius.
