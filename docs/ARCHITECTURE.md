# Architecture — Reset Breathing

Reset Breathing is a local-first, single-page React + TypeScript application built
with Vite and wrapped for Android with Capacitor. Its only job is to pace Navy-style
breathing cycles with a clear visual guide and an optional soft tone. There is no
backend, account system, analytics, journal, or streak feature.

- [1. System context](#1-system-context)
- [2. Containers and components](#2-containers-and-components)
- [3. Runtime sequence](#3-runtime-sequence)
- [4. Pacing state machine](#4-pacing-state-machine)
- [5. Domain model and timing](#5-domain-model-and-timing)
- [6. Visual model](#6-visual-model)
- [7. Audio model](#7-audio-model)
- [8. Preferences and privacy](#8-preferences-and-privacy)
- [9. Responsive and accessible UI](#9-responsive-and-accessible-ui)
- [10. Build, test, and deployment](#10-build-test-and-deployment)
- [11. Failure modes](#11-failure-modes)
- [12. Trade-offs and limits](#12-trade-offs-and-limits)
- [13. Decision records](#13-decision-records)

## 1. System context

```mermaid
flowchart LR
  user([User])

  subgraph device["Device (browser or Android WebView)"]
    ui["Reset Breathing SPA<br/>React 19 + TypeScript + Vite"]
    prefs[("localStorage<br/>comfort preferences only")]
    audio["Web Audio API<br/>synthesised cues, no files"]
    ui <-->|"read/write 3 booleans"| prefs
    ui -->|"sine oscillator envelopes"| audio
  end

  user -->|"tap / click / keyboard"| ui
  ui -->|"SVG guide, phase + seconds, controls"| user

  dist["dist/ static bundle<br/>HTML + JS + CSS + font"] -->|"cap sync"| android["Capacitor Android shell<br/>local assets in WebView"]
  android --> ui
```

The web build and the Android shell have identical behaviour. Android simply
packages `dist/` as local WebView assets; no network endpoint is contacted at
runtime.

## 2. Containers and components

```mermaid
flowchart TB
  subgraph React["React UI (src/)"]
    App["App.tsx<br/>setup state, preferences, view wiring"]
    Header["Header.tsx<br/>brand + motion/tone switches"]
    Note["ComfortNote.tsx<br/>single dismissible safety note"]
    Stage["BreathStage.tsx<br/>SVG guide, centre display, HUD, phase sequence"]
    Panel["ControlPanel.tsx<br/>pattern, duration, session goal, actions"]
    Hook["useBreathingSession.ts<br/>state ref, rAF loop, cue triggering, actions"]
  end

  App --> Header
  App --> Note
  App --> Stage
  App --> Panel
  App --> Hook

  Domain["domain/breathing.ts<br/>pure timeline + state machine + snapshot"]
  Theme["ui/theme.ts<br/>geometry, orb radius, phase themes"]
  Tone["audio/tone.ts<br/>TonePlayer (Web Audio)"]
  Pref["lib/preferences.ts<br/>safe localStorage booleans"]
  Copy["content.ts<br/>exact comfort-note copy"]

  Hook --> Domain
  Hook --> Tone
  Stage --> Domain
  Stage --> Theme
  Panel --> Domain
  Note --> Copy
  App --> Pref
```

| Path | Responsibility | Does **not** do |
| --- | --- | --- |
| `src/domain/breathing.ts` | Patterns, phases, options, timeline expansion, state transitions, snapshot derivation, countdown/time formatting, reduced-motion quantisation. | Read clocks, touch DOM/React, play audio. |
| `src/hooks/useBreathingSession.ts` | Owns mutable session state in a ref, runs the `requestAnimationFrame` sampling loop, commits transitions from user actions, triggers unlock/cues exactly once per semantic transition, disposes audio on unmount. | Decide pacing rules or geometry. |
| `src/ui/theme.ts` | Square and triangle vertices/closed paths/side segments, guide radius range, marker point interpolation, orb level/radius functions, per-phase accent colours. | Store state. |
| `src/audio/tone.ts` | Lazy `AudioContext`, low-pass filter, per-phase and completion cue synthesis, fail-soft guards, disposal. | Read preferences or schedule itself. |
| `src/lib/preferences.ts` | Reads/writes three boolean keys in `localStorage`, defaults and OS reduced-motion hint, all guarded with `try/catch`. | Persist session setup, progress, or history. |
| `src/components/*` | Presentational React components. `ControlPanel` uses native radio inputs and lockable fieldsets; `BreathStage` renders the closed SVG path, marker, guide, centre text, phase pills, and live region. | Mutate session state directly. |
| `src/App.tsx` | Setup state (pattern, phase seconds, goal mode, cycles, minutes), memoised config, preference state, mobile guide scroll-into-view helper. | Contain timing rules. |
| `src/styles/global.css` | Navy design tokens, layout, responsive breakpoints, ambient motion, focus styles, reduced-motion overrides. | — |
| `src/content.ts` | Single source of truth for the required comfort-note string, shared with tests. | — |

## 3. Runtime sequence

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant App as App.tsx
  participant Hook as useBreathingSession
  participant D as domain/breathing.ts
  participant Tone as TonePlayer
  participant Stage as BreathStage

  U->>App: Press Start (user gesture, now = 42.000 s)
  App->>Hook: onPrimary()
  Hook->>D: startSession(state, 42.000)
  D-->>Hook: status=running, accumulated=0, runStartedAt=42.000
  Hook->>Tone: unlock() (if sound enabled)
  Hook-->>Stage: render Inhale, 4 sec remaining
  Hook->>Tone: playPhase('inhale') once

  loop Each animation frame while running
    Hook->>D: tickSession(state, now)
    alt elapsed < totalMs
      D-->>Hook: same state
    else elapsed >= totalMs
      D-->>Hook: status=completed, accumulated=totalMs
    end
    Hook->>D: getSnapshot(state, now)
    D-->>Hook: phase index, progress, countdown, remaining, cycle
    Hook-->>Stage: re-render guide + HUD from snapshot
  end

  U->>Hook: Press Pause at now = 45.500 s
  Hook->>D: pauseSession(state, 45.500)
  D-->>Hook: status=paused, accumulated=3.500, runStartedAt=null
  Note over Hook,D: While paused, time is not banked and no frames run

  U->>Hook: Press Resume at now = 105.500 s
  Hook->>D: resumeSession(state, 105.500)
  D-->>Hook: status=running, runStartedAt=105.500
  Note over Hook,Tone: No cue replay on Resume because the step index is unchanged

  Hook->>D: tickSession / getSnapshot at now = 109.500 s
  D-->>Hook: step 2 Hold Full begins (elapsed = 7.500 s)
  Hook->>Tone: playPhase('hold-full') once
```

Key points:

- `now` is read from `performance.now()` in event handlers and at the top of each
  animation frame; state transitions never use `Date.now()` unless the monotonic
  clock is missing.
- The `rAF` effect depends only on `state.status`; while running it re-registers
  itself until a tick normalises completion, then the effect cleanup cancels the
  frame. Idle, paused, and completed states register no frames.
- `useBreathingSession` commits state through a ref so rapid clicks and frame
  callbacks always see the latest state, independent of React render timing.

## 4. Pacing state machine

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> running: Start
  running --> paused: Pause (bank elapsed)
  paused --> running: Resume (new anchor)
  running --> completed: elapsed >= totalMs
  completed --> running: Start again (elapsed = 0)
  running --> idle: Reset
  paused --> idle: Reset
  completed --> idle: Reset
  idle --> idle: Change setup (fresh timeline)
  completed --> idle: Change setup (fresh timeline)
```

- Setup is **locked** while `running` or `paused`. The native inputs inside the
  three fieldsets are disabled, so mouse, touch, and keyboard changes are blocked.
- In `idle` or `completed`, changing pattern, phase length, or session goal
  creates a fresh idle session with the new timeline. Selecting a new goal while
  idle resets elapsed time but keeps paired selections (`cycles` choice and
  `minutes` choice) so toggling "By cycles" / "By time" restores each one.
- `pauseSession` called at or after the end boundary completes the session
  directly; `resumeSession` at that boundary also completes instead of resuming.
  The UI normally never reaches these edges because the next frame completes the
  session, but the domain handles them defensively.
- `Start again` and `Reset` preserve the chosen setup; only elapsed time/status
  reset. "Settings lock while breathing — reset to adjust."

## 5. Domain model and timing

### Patterns and options

| Pattern | Phases (one side each) | Shape |
| --- | --- | --- |
| 4-Part Box | Inhale → Hold Full → Exhale → Hold Empty | Closed square |
| 3-Part Tactical | Inhale → Hold Full → Exhale (no empty hold) | Closed triangle |

Phase length is 3, 4 (default), or 5 seconds. Session goals are 4, 6 (default), or
10 cycles, or 1 (default), 2, or 5 minutes. Defaults resolve to 4-Part Box, 4 s,
6 cycles = 96 s (`01:36`).

### Anchored elapsed time

`SessionState` stores `status`, `accumulatedMs`, and `runStartedAt`. Elapsed time
is a pure function:

```text
rawElapsed(state, now) =
  status == running ? accumulatedMs + max(0, now - runStartedAt) : accumulatedMs
elapsed = clamp(rawElapsed, 0, totalMs)
```

Pause banks `rawElapsed`; resume anchors a new segment. The animation loop only
samples and normalises completion (`tickSession`), so frame cadence never affects
timing. See [ADR-0001](adr/0001-anchored-monotonic-timing.md) for the full
rationale, alternatives, and consequences.

### Timeline expansion

`buildTimeline(config)` materialises all phases up front:

- `phaseMs = phaseSeconds × 1000`, `cycleMs = phaseMs × phase count`.
- Cycle goals: `totalMs = cycleMs × cycles`.
- Time goals: `totalMs = minutes × 60 000`; `totalCycles = ceil(totalMs / cycleMs)`.
  Sessions stop at the exact time boundary even if that falls mid-cycle. For
  example, 1 minute of 4-Part Box with 4 s phases is 3 full cycles (48 s) plus
  12 s of a fourth cycle (Inhale, Hold Full, Exhale), shown as 4 total cycles.
- Each step carries `index`, `cycle`, `sideIndex`, `kind`, `label`, `startMs`,
  `endMs`, `durationMs`, `fullDurationMs`, and `truncated`. Truncated final
  phases are tolerated by the maths even though the allowed time options always
  divide evenly by the allowed phase lengths.

### Snapshot rules

| Field | Rule |
| --- | --- |
| `step` / `phaseIndex` | Last step whose `startMs <= elapsed`; `null` when idle or completed. |
| `phaseProgress` | `clamp((elapsed - step.startMs) / step.durationMs, 0, 1)`. |
| `phaseSecondsRemaining` | `min(phaseSeconds, max(1, ceil((step.endMs - elapsed) / 1000)))`; counts `N…1`, never `0` during a live phase. |
| `timeRemainingMs` | `max(0, totalMs - elapsed)`. |
| `cycle` | 1-based cycle of the active step; `1` when idle, `totalCycles` when complete. |
| `locked` | `true` for `running` and `paused` only. |
| `status` | Reports `completed` whenever `status === 'completed'` or `elapsed >= totalMs`. |

`formatTime(ms)` uses ceiling seconds and `MM:SS` padding. Progress that skips
phases because a tab was backgrounded is simply reflected in the next snapshot;
the completion check is `rawElapsed >= totalMs`.

## 6. Visual model

```mermaid
flowchart LR
  S["snapshot.phaseProgress"] --> Q{"reducedMotion?"}
  Q -->|no| P["flowing progress p"]
  Q -->|yes| QP["quantizeProgress(p, phaseSeconds)<br/>= floor(p × N) / N"]
  P --> M["marker: side = step.sideIndex<br/>point = lerp(sideStart, sideEnd, p)"]
  QP --> M
  P --> O["orbLevel(kind, p)"]
  QP --> O
  O --> R["orbRadius = min + (max − min) × level"]
```

- **Closed shapes.** `GEOMETRIES.square.closedPath` is
  `M 98 98 L 462 98 L 462 462 L 98 462 Z`; the triangle is
  `M 280 40 L 487.85 400 L 72.15 400 Z`. Both are rendered as a soft fill plus a
  base stroke with round joins and vertex dots.
- **One side per phase.** Square sides in order: top (Inhale), right (Hold Full),
  bottom (Exhale), left (Hold Empty). Triangle sides in order: right edge
  (Inhale), base right→left (Hold Full), left edge (Exhale). The marker uses
  linear interpolation along the active side and the phase-coloured trail line
  runs from that side's start vertex to the marker.
- **Central guide.** Let `ease(p) = (1 − cos(π × clamp01(p))) / 2`, a gentle
  sine ease-in-out; `p` is the (optionally reduced-motion quantised) phase
  progress.
  - Inhale: `level = ease(p)` (expands from contracted to expanded).
  - Hold Full: `level = 1` (stays expanded).
  - Exhale: `level = 1 − ease(p)` (contracts from expanded to contracted).
  - Hold Empty: `level = 0` (stays contracted).
  - `orbRadius = minRadius + (maxRadius − minRadius) × level` (square 46→122,
    triangle 38→90 in the 560×560 viewBox). The marker itself stays linear along
    its side; only the guide eases. A dashed guide circle, halo, soft ring, rim,
    and inner dotted circle frame the orb.
- **Centre display.** Idle shows the rhythm label (e.g. `4 · 4 · 4 · 4`), "Ready",
  and a hint. Active/paused states show the phase name (`Inhale`, `Hold Full`,
  `Exhale`, `Hold Empty`), the exact second count with `SEC`, and a short cue
  (replaced by "Paused · resume when ready" while paused). Completed shows
  "You’re reset." and a hint. Numeric/idle text is overlaid with a text shadow
  for contrast on the orb.
- **Visual state at boundaries.** Idle: marker at the first vertex, orb
  contracted. Completed: the snapshot's `step` is `null`, and `BreathStage`
  places the marker at the end of the last timeline side (progress 1) with the
  guide at that phase's end level — contracted for both patterns — and the
  completion accent; the final trail shows the last side fully traced, and no
  live phase label is shown.
- **Phase themes.** Each phase has an accent RGB pair applied through CSS custom
  properties for the orb glow, progress trail, centre labels, active phase pill,
  and status cues. The palette shifts gently across phases (cool teal/blue for
  inhale and holds, warm amber for exhale) while keeping text high-contrast.
- **Reduced motion.** CSS sets animation/transition durations to 0.001 ms and
  removes ambient drift, halo pulse, marker pulse, status pulse, and note
  entrance animations. In JS, marker and guide progress is quantised per whole
  second (`floor(p × phaseSeconds) / phaseSeconds`), so motion steps once per
  second; the timer countdown and completion still use exact timestamps. The
  initial toggle state respects `prefers-reduced-motion: reduce` if no saved
  preference exists.

## 7. Audio model

- `TonePlayer` creates its `AudioContext` lazily on first `unlock()` or cue and
  routes every voice through a shared low-pass filter (2400 Hz, Q 0.4) to the
  destination.
- Each phase cue is a pair of sine oscillators at quiet gain, with a 50 ms
  exponential attack and exponential release to a floor of `0.0001`; the
  completion chord adds a fourth resolving note. Durations are listed in
  [ADR-0002](adr/0002-synthesised-web-audio-cues.md).
- The hook's cue effect keys on `(status, stepIndex, stepKind)` and keeps a
  `lastCueRef`: one cue per phase, one completion chord, no replay on pause or
  resume, reset re-arms Inhale. Sound disabled ⇒ no context is created and no
  cues are scheduled. Enabling the tone unlocks on that gesture and applies to
  later transitions.
- All audio operations fail soft; unsupported browsers, denied autoplay, or a
  throwing `AudioContext` only produce silence. `dispose()` on unmount marks the
  player disposed and closes the context; later calls are no-ops.
- There are no `<audio>`/`<video>` elements, no audio imports, and no audio
  network requests. `tests/e2e/audio.spec.ts` verifies this alongside exact cue
  scheduling.

## 8. Preferences and privacy

| `localStorage` key | Default | Effect |
| --- | --- | --- |
| `reset-breathing:reduced-motion` | OS `prefers-reduced-motion` hint (false if unavailable) | Quantises marker/orb motion and disables CSS animation. |
| `reset-breathing:tone` | `true` | Enables synthesised phase/completion cues. |
| `reset-breathing:comfort-note-dismissed` | `false` | Hides the single comfort note (`role="note"`). |

- Exact comfort-note copy: `Stop and breathe normally if you feel dizzy; shorten or skip holds if uncomfortable.`
- Session setup, elapsed progress, and completion are **not** persisted. Sessions
  start from the documented defaults on every load. There is no history, streak,
  journal, account, or telemetry.
- Storage access is wrapped in `try/catch`; unavailable or full storage simply
  falls back to defaults or skips persistence.

## 9. Responsive and accessible UI

- **Layout.** Above 980 px, the guide and control panel sit side by side
  (`grid-template-columns: minmax(0, 1fr) 404px`, narrowing to 376 px between
  981–1120 px). At 980 px and below, the guide is first and the setup panel stacks
  beneath it. Phone refinements apply at 640 px and 380 px down to a 320 px
  minimum width. The shell uses `min-height: 100dvh` with safe-area padding;
  horizontal overflow is clipped and covered by a 7-viewport E2E matrix
  (320×640 through 1440×900).
- **Mobile guide visibility.** Because the controls sit below the guide on narrow
  screens, pressing Start, Resume, or Start again scrolls the guide to the centre
  of the viewport (smoothly, or instantly when reduced motion is on). Pausing
  leaves the user at the controls. This is implemented in `App.tsx` only for
  `(max-width: 980px)`.
- **Keyboard.** Pattern/length/session cards are native `<input type="radio">`
  elements (Space selects when focused; arrow keys move within a radio group);
  switches are `<button role="switch" aria-checked>`; Start/Pause/Resume and Reset
  are native buttons; focus-visible rings use the bright accent colour. No custom
  key trap exists.
- **Screen readers.** `BreathStage` is a labelled region; the HUD exposes pattern,
  cycle, and time left; the phase list uses `aria-current="step"` on the active
  phase; a polite `role="status"` live region announces readiness, phase + cycle,
  pause, and completion. Decorative SVG/icons are hidden from the accessibility
  tree. The comfort note is a named `role="note"` with a labelled dismiss button.
- **Motion and contrast.** Dark navy surfaces with high-luminance text
  (`#f2f7fc` on deep navy), large numeric countdown, calmer secondary text.
  Reduced motion is a user-facing toggle, not only a media query.

## 10. Build, test, and deployment

```mermaid
flowchart LR
  src["src/ + index.html + public/"] -->|"npm run build<br/>tsc --noEmit + vite build"| dist["dist/"]
  dist -->|"vite preview"| web["Web app<br/>http://127.0.0.1:4173"]
  dist -->|"npm run android:sync<br/>build + cap sync android"| assets["android/app/src/main/assets/public"]
  assets -->|"npm run android:apk<br/>or cd android && ./gradlew assembleDebug"| apk["android/app/build/outputs/apk/debug/app-debug.apk"]

  tests["Vitest + Testing Library<br/>src/**/*.test.*"] -.->|"npm run test"| qa["Verification"]
  e2e["Playwright: desktop + mobile<br/>tests/e2e/*.spec.ts"] -.->|"npx playwright test<br/>builds + previews dist/"| qa
  dist --> e2e
```

- **Web dev:** `npm run dev` (Vite, `127.0.0.1:5173`).
- **Production web:** `npm run build` then `npm run preview`
  (`127.0.0.1:4173`).
- **Android:** `android/` was generated with `npx cap add android` (Capacitor
  8.7.2; app id `com.resetbreathing.app`, `webDir: dist`, `androidScheme: https`,
  navy background). `npm run android:sync` rebuilds and copies `dist/` plus updates
  Capacitor Gradle files. `npm run android:apk` (`scripts/build-android-apk.sh`)
  runs that sync and then `./gradlew assembleDebug`, preferring a project-local
  Temurin JDK 21 + Android SDK Platform 36 + Build-Tools 36.0.0 under
  `.cache/android` and keeping `GRADLE_USER_HOME` and `ANDROID_USER_HOME` under
  `.cache/` (falling back to a system JDK/SDK if the local toolchain is absent).
  That produced the debug APK at
  `android/app/build/outputs/apk/debug/app-debug.apk` (4.2 MB, version 1.0,
  minSdk 24, targetSdk 36 / compileSdk 36, Android debug key, APK Signature Scheme
  v2; packaged JS/CSS hashes match `dist/`). Without the helper, the same artifact
  comes from `npm run android:sync` then `cd android && ./gradlew assembleDebug`
  with JDK 21 and an existing Android SDK, or from Android Studio's **Build
  APK(s)**. Gradle 8.14.3 and AGP 8.13.0 are cached in `.cache/gradle`.
- **Tooling isolation:** all caches, browsers, libraries, and artifacts are under
  `./node_modules`, `./.cache`, or `./android` (see
  [ADR-0003](adr/0003-local-toolchain-and-browser-e2e.md)).

## 11. Failure modes

| Failure | Behaviour |
| --- | --- |
| Background tab throttles or suspends `requestAnimationFrame` | Elapsed time is derived from timestamps; the next frame shows the correct phase/countdown, completes if past `totalMs`, and plays only the cue for the visible phase or the completion chord. |
| Slow render / GC pause | Same as above; no accumulated drift. |
| Device wall clock or timezone changes | No effect; only monotonic `performance.now()` is used (unless unavailable). |
| Pause or reset clicked rapidly / repeatedly | Pure transitions are idempotent and the hook commits via a ref; no duplicate intervals exist. |
| Hidden setup attempted while running/paused | Native inputs are disabled and the domain config cannot change while locked. |
| Time goal ends mid-cycle | Session completes at exact `totalMs`; HUD shows final cycle as `totalCycles` (e.g. `4 / 4`), time `00:00`, and no partial extra cycle begins. |
| `localStorage` blocked, unavailable, or corrupt | Booleans fall back to defaults; reads/writes never throw into React. |
| No Web Audio support, suspended context, denied resume, closed context, or constructor throw | `TonePlayer` catches and stays silent; pacing, controls, and visuals are unaffected (covered by unit + E2E tests). |
| Odd number of rapid phase transitions under virtual/real clock | Cue effect schedules at most one cue for the current semantic step; no backlog of tones. |
| Narrow viewport / long text | Responsive breakpoints, `min-width: 0`, wrapping, clipped horizontal overflow; E2E checks 320–1440 px widths and clipping of stages/controls. |
| Selected phase 3/4/5 s with all session options | Timeline sizes stay bounded (max 5 min / 3 s = 100 steps); all totals compute correctly. |

## 12. Trade-offs and limits

- **Single deterministic core over framework features:** no state library,
  router, backend, or schema. The domain module is deliberately verbose and
  timestamp-driven so timing is provable.
- **Prebuilt timeline:** trades a small amount of memory for simple, exact
  boundary lookups; suitable for fixed breathing sessions, not arbitrary unbounded
  durations.
- **Time-goal cycle counter uses ceiling:** 1 minute of Box 4 s shows `1 / 4`
  cycles even though the last cycle is partial. This communicates that a fourth
  cycle has begun and avoids surprising `4 / 3`-style counters; documented in
  ADR-0001.
- **Synthesised audio instead of recorded assets:** fully offline and tiny, at the
  cost of hardware-dependent timbre and no single mastered sound.
- **Virtual clock in E2E:** deterministic and fast, but it means most pacing specs
  do not validate the browser's genuine compositor timing; real-clock smoke tests
  cover Start/Resume/Reset, real Web Audio creation, and scroll-into-view.
- **Debug-signed Android artifact only:** the APK built here uses the generated
  Android debug key (kept in `.cache/android-user/debug.keystore`), so it is suitable
  for direct installation/testing but not store distribution; release signing is left
  to Android Studio. The project-local JDK/SDK/Gradle toolchain adds roughly 2.5 GB
  under `.cache/` and is disposable and git-ignored.
- **Mechanical scroll-into-view on mobile:** pressing Start/Resume briefly scrolls
  the page to centre the guide. This is intentional for watchability and respects
  reduced motion (instant). It is not triggered by Reset or Pause.

## 13. Decision records

- [ADR-0001 — Anchor pacing to monotonic timestamps in a pure domain module](adr/0001-anchored-monotonic-timing.md)
- [ADR-0002 — Synthesize soft transition cues at runtime with Web Audio](adr/0002-synthesised-web-audio-cues.md)
- [ADR-0003 — Project-local toolchain and deterministic browser E2E strategy](adr/0003-local-toolchain-and-browser-e2e.md)
