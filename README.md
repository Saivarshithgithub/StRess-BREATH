# Reset Breathing

A calm, Navy-style paced breathing guide for the web and Android. It does one thing
well: a glowing marker traces a closed square or triangle, one side per phase, while a
central guide expands and contracts with exact second-by-second pacing and an optional
soft Web Audio tone.

Built with **React 19 + TypeScript + Vite** and wrapped for Android with **Capacitor 8**.
No accounts, streaks, journals, analytics, backend, or audio files — the whole app runs
locally and offline.

| Desktop — idle | Desktop — Box inhale | Desktop — complete |
| --- | --- | --- |
| ![Desktop idle showing 4-Part Box, 4 s, 6 cycles and the comfort note](docs/screenshots/desktop-idle.png) | ![Desktop session 2.5 s into Inhale; marker on the top edge, guide half expanded](docs/screenshots/desktop-box-inhale.png) | ![Desktop session complete: You’re reset. with 00:00 remaining and Start again](docs/screenshots/desktop-complete.png) |

<p>
  <img src="docs/screenshots/mobile-inhale-viewport.png" alt="Pixel 7 viewport just after Start: the guide is scrolled into view and the marker is walking the top edge of the square" width="250" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/mobile-tactical-hold-full.png" alt="Pixel 7 full page during 3-Part Tactical Hold Full with the triangle guide" width="250" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/desktop-tactical-exhale.png" alt="Desktop 3-Part Tactical during Exhale with the glowing marker on the triangle’s left edge" width="420" />
</p>

More captures (paused, time goal, mobile complete, mobile idle) are in
[`docs/screenshots/`](docs/screenshots), generated deterministically by
`npm run screenshots`.

## What it does

| Area | Behaviour |
| --- | --- |
| **4-Part Box** | Inhale → Hold Full → Exhale → Hold Empty, drawn as a closed square. One side per phase, clockwise from the top-left vertex. |
| **3-Part Tactical** | Inhale → Hold Full → Exhale, drawn as a closed triangle. There is no empty hold. |
| **Phase length** | 3 s, **4 s (default)**, or 5 s per phase. |
| **Session length** | By cycles: 4, **6 (default)**, 10. By time: **1**, 2, or 5 minutes. Time goals stop at exactly the chosen duration; the final cycle may be partial and is shown as such in the cycle counter. |
| **HUD and centre display** | Current cycle / total cycles and time remaining (`MM:SS`) at the top; the centre shows the live phase name and an exact countdown (`N … 1 sec`) plus a short cue. `Ready`, `Paused · resume when ready`, and `You’re reset.` cover the other states. |
| **Controls** | **Start** → **Pause** ↔ **Resume** → **Start again** after completion, plus **Reset**. Buttons are native, keyboard-operable, and labelled. Setup is locked while running or paused; press Reset to adjust. |
| **Visuals** | Closed SVG path (square or triangle) with vertex dots, a soft fill, the active-side trail, and a steady glowing marker that moves linearly along one side per phase. The central guide eases outward on Inhale, stays expanded on Hold Full, eases inward on Exhale, and stays contracted on Hold Empty. Each phase has its own restrained accent colour. |
| **Transition tone** | Off-switchable, **on by default**. Soft two-note sine cues per phase (four-note resolving chord on completion) synthesised at runtime with the Web Audio API — no audio files, no network requests. Created lazily on a user gesture and fail-soft: if audio is unavailable, pacing continues silently. |
| **Reduced motion** | User-facing switch (also defaults to the OS `prefers-reduced-motion` hint on first visit). Disables CSS ambient motion and steps the marker and guide once per whole second while the timer stays exact. |
| **Comfort note** | One quiet, dismissible note with the exact text: `Stop and breathe normally if you feel dizzy; shorten or skip holds if uncomfortable.` |
| **Persistence** | Only three preferences in `localStorage`: tone on/off, reduced motion, comfort-note dismissed. Session setup and progress are not saved. |
| **Responsive UI** | High-contrast dark navy interface with a self-hosted Manrope variable font. Side-by-side guide and setup panel on laptops/desktops; stacked guide-first layout on phones and tablets; 320 px minimum width; safe-area padding; verified from 320×640 to 1440×900. On narrow screens, pressing Start, Resume, or Start again scrolls the guide back into view. |

## Run the web app locally

Requires **Node.js 22 or newer** (developed on Node 22.20.0 / npm 10.9.3).

Dependencies are already installed in this workspace. On a fresh checkout:

```bash
npm install --legacy-peer-deps --cache ./.cache/npm --no-audit --no-fund
```

`--legacy-peer-deps` avoids a known npm 10.9.x arborist crash on this lockfile, and
`.npmrc` already points npm's cache at `./.cache/npm`.

Then start the dev server:

```bash
npm run dev
```

Open **http://127.0.0.1:5173**.

To check the production bundle exactly as it ships:

```bash
npm run build
npm run preview
```

Open **http://127.0.0.1:4173**.

## Verify

| Command | What it checks | Last result in this workspace |
| --- | --- | --- |
| `npm run typecheck` | Strict `tsc --noEmit` across app, unit tests, E2E specs, and configs. | Passed (also runs as part of `npm run build`). |
| `npm run test` | Vitest + Testing Library + jsdom: pure pacing domain, React integration, Web Audio wrapper, preferences, geometry/theme. | **5 files, 72 tests passed.** |
| `npx playwright test` (or `npm run test:e2e`) | Chromium E2E against the production bundle: `desktop` (1440×900) and `mobile` (Pixel 7) projects covering setup/options, controls, persistence, keyboard, responsive matrix, exact pacing, marker/orb geometry, completion boundaries, reduced motion, and audio scheduling/fail-soft. | **54 tests collected: 46 passed, 8 skipped by design, 0 failed** (~3 min). The 7-viewport responsive matrix and the phone scroll-into-view check run once in the `desktop` project and are skipped in the `mobile` project to avoid duplicate work. |
| `npm run build` | `tsc --noEmit` then `vite build` to `dist/`. | Passed. Latest bundle: ~252 kB JS (78 kB gzip), ~30 kB CSS (9.6 kB gzip), self-hosted Manrope WOFF2 subsets, zero audio assets. |
| `npm run android:sync` | Rebuilds `dist/` and runs `cap sync android`. | Passed. Copies the web bundle into the Capacitor Android project without needing Java or the Android SDK. |
| `npm run android:apk` | Syncs the web bundle, then runs `./gradlew assembleDebug` using the project-local JDK 21, Android SDK 36, Gradle cache, and debug keystore (falling back to a system JDK/SDK if the local toolchain is absent). | **Passed — built `android/app/build/outputs/apk/debug/app-debug.apk` (4.2 MB, debug-signed, v2 scheme).** |
| `npm run screenshots` | Builds, serves `dist/` on 127.0.0.1:4173, and recaptures `docs/screenshots/` deterministically. Use `npm run screenshots -- --fast` to reuse the current `dist/`. | Passed; port 4173 must be free. |

**Test layout**

- **Unit (Vitest):** `src/domain/breathing.test.ts`, `src/components/App.test.tsx`,
  `src/audio/tone.test.ts`, `src/lib/preferences.test.ts`, `src/ui/theme.test.ts`.
- **E2E (Playwright):**
  - `tests/e2e/experience.spec.ts` — defaults and exact comfort copy, closed-path
    geometry, every pattern/duration/goal combination, Start/Pause/Resume/Reset and
    settings locking, note dismissal persistence, switch persistence and computed CSS
    animation, keyboard-only operation, 7-viewport responsive matrix, mobile guide
    scroll-into-view.
  - `tests/e2e/pacing.spec.ts` — per-second Box and Tactical countdowns, marker sides
    and coordinates, orb radius levels, pause freeze/resume continuity, exact final
    millisecond completion for cycle and time goals, Start again, and reduced-motion
    quantisation.
  - `tests/e2e/audio.spec.ts` — silence before Start, exact scheduled notes and
    envelopes, no replay on pause/resume, switch gating, real Chromium `AudioContext`
    creation, no audio network/file requests, and graceful fail-soft when Web Audio
    throws.
  - `tests/e2e/pages/BreathingApp.ts` — page object using accessible roles/names plus
    value-only test ids. `tests/e2e/support/` holds a deterministic virtual animation
    clock, an instrumented fake/real-spy audio layer, and geometry assertions.

**First-time E2E setup on a fresh machine**

```bash
PLAYWRIGHT_BROWSERS_PATH=.cache/ms-playwright npx playwright install chromium
npm run e2e:setup-libs   # only if Chromium fails to launch on a minimal Debian/Ubuntu host
```

`npx playwright test` builds and serves the production bundle itself on port 4173 (if
nothing is already listening there). Failure traces and the HTML report stay inside the
project: `.cache/playwright/test-results` and `.cache/playwright/report` (view with
`npx playwright show-report .cache/playwright/report`).

## Android app and APK

The Capacitor Android project already exists in [`android/`](android), generated with
`npx cap add android` (Capacitor 8.7.2, app id `com.resetbreathing.app`, app name
**Reset Breathing**, `webDir: dist`, `androidScheme: https`, navy background
`#050A13`). The web bundle is synced into `android/app/src/main/assets/public`.

**Debug APK built in this workspace:** **`android/app/build/outputs/apk/debug/app-debug.apk`**
(4.2 MB, SHA-256 `1aace892c12f97fe5aac7c017724845030b874d0840a6d73cb62c6007cc422a2`).
It reports package `com.resetbreathing.app`, versionCode `1`, versionName `1.0`,
`minSdk 24`, `compileSdk 36` / `targetSdk 36`, label **Reset Breathing**, launchable
activity `com.resetbreathing.app.MainActivity`, and is signed with the Android debug
key (APK Signature Scheme v2). The packaged `index-*.js` and `index-*.css` hashes match
`dist/` byte for byte.

It was built without any system-wide installs, using a project-local toolchain under
`.cache/android` (Temurin JDK 21.0.13.1, Android SDK Platform 36, Build-Tools 36.0.0,
Platform-Tools 37.0.3) together with `GRADLE_USER_HOME=./.cache/gradle` and
`ANDROID_USER_HOME=./.cache/android-user`. Gradle 8.14.3, AGP 8.13.0, and all
dependencies are cached in `.cache/gradle`.

### Rebuild in this workspace

```bash
npm run android:apk
```

`scripts/build-android-apk.sh` prefers the local JDK 21 and SDK when present, falls
back to `JAVA_HOME`/`java` and `ANDROID_HOME` from the environment (for example
Android Studio's), keeps all Gradle/Android caches in `.cache/`, runs
`npm run android:sync` (builds `dist/` and copies it into the Android project), then
runs `./gradlew assembleDebug --no-daemon`. Pass `-- --skip-sync` to reuse the current
synced web bundle. The initial full build took about 14 minutes (downloads plus
compilation); incremental rebuilds take about 2 minutes here.

### Build a debug APK — two lines, from the project root

```bash
npm run android:sync
cd android && ./gradlew assembleDebug
```

The APK is written to:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

The two-line command needs **JDK 21** (`java` on `PATH` or `JAVA_HOME`) and
**Android SDK Platform 36** with Build-Tools — an existing Android Studio install, or an
SDK pointed to by `ANDROID_HOME` / `ANDROID_SDK_ROOT` (or `android/local.properties`).
The Gradle wrapper downloads Gradle 8.14.3 on first use and needs network access to
Google Maven / Maven Central for AGP dependencies.

- On **Windows** (cmd/PowerShell outside WSL) use `cd android` then `.\gradlew.bat assembleDebug`.
- **Android Studio alternative:** open the `android/` folder, let Gradle sync, then
  **Build → Build App Bundle(s) / APK(s) → Build APK(s)**. The output path is the same.
- `npm run android:sync` alone works without Java/Android SDK; it runs `npm run build`
  followed by `npx cap sync android`. Re-run it after any web-code change so the APK
  picks up the latest `dist/`.
- The debug APK is debug-signed and suitable for direct installation/testing. For
  release distribution, use Android Studio's **Generate Signed App Bundle or APK**.
- `.cache/android`, `.cache/gradle`, and `.cache/android-user` are disposable and
  git-ignored; deleting them does not touch the system (the helper then falls back to
  your own JDK/SDK or reports what is missing).

## Project structure

```text
.
├── src/
│   ├── domain/breathing.ts          Pure pacing rules: patterns, timeline, state machine, snapshots
│   ├── domain/breathing.test.ts
│   ├── hooks/useBreathingSession.ts React binding: rAF sampling, actions, cue triggering, disposal
│   ├── ui/theme.ts                  Square/triangle geometry, orb radius, phase themes
│   ├── audio/tone.ts                TonePlayer over Web Audio (no assets)
│   ├── lib/preferences.ts           Guarded localStorage booleans
│   ├── components/                  Header, ComfortNote, BreathStage, ControlPanel, Icons
│   ├── content.ts                   Exact comfort-note copy shared with tests
│   ├── styles/global.css            Navy theme, responsive layout, reduced-motion rules
│   ├── App.tsx / main.tsx           Setup state, preferences, mobile guide scroll-into-view
│   └── test/setup.ts
├── tests/e2e/                       Playwright specs, page object, virtual clock + audio fakes
├── android/                         Capacitor Android project (Gradle wrapper included; APK in app/build/outputs/apk/debug/)
├── docs/
│   ├── ARCHITECTURE.md              Context/component/sequence/state diagrams and subsystem detail
│   ├── adr/                         Architecture decision records 0001–0003
│   └── screenshots/                 Deterministic desktop and mobile captures
├── scripts/
│   ├── setup-system-libs.sh         Optional project-local Chromium libraries (no sudo)
│   ├── capture-screenshots.mjs      Reproducible screenshot capture
│   └── build-android-apk.sh         Debug APK build using project-local (or system) JDK/SDK
├── public/favicon.svg
├── dist/                            Production web build (generated, synced into android/)
├── capacitor.config.ts
├── playwright.config.ts
├── vite.config.ts
├── index.html / tsconfig.json / package.json / package-lock.json / .npmrc
└── README.md
```

## Architecture in brief

Pacing correctness comes from a small, pure core rather than from browser timers:

- **Anchored monotonic timing.** A session is three fields plus a prebuilt timeline:
  `status`, `accumulatedMs` (active time banked before the current run segment), and
  `runStartedAt`. Elapsed time is always derived as
  `accumulatedMs + (now − runStartedAt)` while running, clamped to `[0, totalMs]`.
  `requestAnimationFrame` only samples `performance.now()` and drives re-renders; frame
  throttling, slow renders, or a background tab cannot cause drift. Pause banks elapsed
  time; Resume anchors a fresh segment; completed sessions stop at exactly `totalMs`.
  → [ADR-0001](docs/adr/0001-anchored-monotonic-timing.md)
- **Deterministic visuals.** `BreathStage` derives marker side/progress and guide radius
  from the snapshot via pure helpers in `src/ui/theme.ts`. Reduced motion quantises
  visual progress to whole seconds (`floor(p × N) / N`) while the countdown remains
  exact.
- **Synthesised audio only.** `TonePlayer` lazily creates an `AudioContext` on a user
  gesture, routes quiet sine voices through a 2400 Hz low-pass filter, and fails soft.
  Semantic cue triggering in the hook plays one cue per phase and one completion chord,
  never replaying on Pause/Resume or creating audio before Start.
  → [ADR-0002](docs/adr/0002-synthesised-web-audio-cues.md)
- **Deterministic browser tests.** E2E replaces only `performance.now` and
  `requestAnimationFrame` with a virtual clock and instruments Web Audio, running the
  real production bundle at millisecond boundaries; a handful of real-clock tests cover
  genuine UI lifecycle and browser audio.
  → [ADR-0003](docs/adr/0003-local-toolchain-and-browser-e2e.md)
- **Full detail:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — system context,
  component, runtime sequence, and state diagrams, plus domain model, visual model,
  audio model, privacy, accessibility, failure modes, and trade-offs.

## Strict local isolation

Everything needed to develop, test, and package lives inside this folder. Nothing was
installed globally and no system-wide configuration was changed.

| What | Where |
| --- | --- |
| Dependencies | `./node_modules` |
| npm cache | `./.cache/npm` (configured in `.npmrc`) |
| Playwright Chromium browsers | `./.cache/ms-playwright` (defaulted by `playwright.config.ts`, set via `PLAYWRIGHT_BROWSERS_PATH`) |
| Playwright traces/report | `./.cache/playwright/test-results`, `./.cache/playwright/report` |
| Vite cache | `./.cache/vite` |
| Project-local Chromium libraries (minimal Linux hosts only) | `./.cache/system-libs/lib` |
| Local Android toolchain (Temurin JDK 21, Android SDK Platform 36, Build-Tools 36.0.0, Platform-Tools) | `./.cache/android/jdk`, `./.cache/android/sdk` (downloads in `./.cache/android/dl`) |
| Gradle wrapper distribution + AGP/dependency cache | `./.cache/gradle` (`GRADLE_USER_HOME`) |
| Android debug keystore + AGP user cache | `./.cache/android-user` (`ANDROID_USER_HOME`) |
| Web build output | `./dist` |
| Android project | `./android` (build outputs in `android/app/build`, project cache in `android/.gradle`) |

- The Android toolchain was downloaded and unpacked inside the project (no `apt`, no
  `sudo`, no `PATH` or shell-profile changes). `scripts/build-android-apk.sh` points
  `JAVA_HOME`, `ANDROID_HOME`, `GRADLE_USER_HOME`, and `ANDROID_USER_HOME` at the
  project. The only file the Android Gradle Plugin writes outside the project is its
  127-byte `~/.android/analytics.settings` preference; it is not a dependency or cache.
- `scripts/setup-system-libs.sh` (`npm run e2e:setup-libs`) only uses `apt-get download`
  and `dpkg-deb -x` to extract `libnspr4`, `libnss3`, and `libasound2t64` into
  `.cache/system-libs`; it never installs packages or uses `sudo`. `playwright.config.ts`
  prepends `.cache/system-libs/lib` to `LD_LIBRARY_PATH` for the test process only when
  that folder exists. A typical desktop does not need this step.
- `node_modules/`, `dist/`, `.cache/`, and the synced Android web assets are generated
  and git-ignored; they can be deleted and recreated with the commands above.

## Privacy and safety

- **Local only.** No network requests at runtime, no telemetry, no third-party scripts.
  Fonts are self-hosted, and there are no audio files.
- **Minimal storage.** Three `localStorage` booleans only: tone (`reset-breathing:tone`,
  default `true`), reduced motion (`reset-breathing:reduced-motion`, default follows OS
  preference), and comfort-note dismissal (`reset-breathing:comfort-note-dismissed`,
  default `false`). All storage access is guarded with `try/catch`.
- **Comfort note.** `Stop and breathe normally if you feel dizzy; shorten or skip holds if uncomfortable.`
  It can be dismissed and stays dismissed on that device; clearing site data or
  reinstalling the app brings it back.
- **Not a medical device.** Reset Breathing is a pacing aid; stop and breathe normally if
  you feel dizzy, and shorten or skip holds if uncomfortable.
