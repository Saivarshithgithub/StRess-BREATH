# ADR-0003 — Project-local toolchain and deterministic browser E2E strategy

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Reset Breathing engineering (QA + platform)

## Context

The build environment is a minimal WSL Linux host with strict isolation rules:

- every dependency, browser binary, cache, and test artifact must live inside the
  project folder; no global installs, no `sudo`, no system-wide configuration;
- Chromium needs shared libraries (`libnspr4`, `libnss3`, `libnssutil3`,
  `libsmime3`, `libasound2.2`) that are missing from this host;
- `npm 10.9.3` hits an arborist `edgesOut` crash without `--legacy-peer-deps`,
  and Playwright's real `AudioContext` can stall the renderer under a fake page
  clock;
- pacing/E2E assertions are millisecond-sensitive; real-time sleeps would be slow
  and flaky, while Playwright's built-in `page.clock` advances 16 ms frames
  (about 6,000 React renders for a 96 s session).

## Decision

1. **Everything local.** `.npmrc` points npm's cache at `.cache/npm` and disables
   audit/fund output. Dependencies install into `./node_modules` with
   `npm install --legacy-peer-deps`. Playwright browsers live in
   `./.cache/ms-playwright` (`PLAYWRIGHT_BROWSERS_PATH` is defaulted in
   `playwright.config.ts`), Vite's cache is `.cache/vite`, and Playwright output
   goes to `.cache/playwright`.
2. **Project-local Chromium runtime libraries.** `scripts/setup-system-libs.sh`
   (`npm run e2e:setup-libs`) uses `apt-get download` — never `apt-get install` —
   to fetch `libnspr4`, `libnss3`, and `libasound2t64` packages, extracts them
   with `dpkg-deb -x` into `.cache/system-libs/root`, and flattens the `.so`
   files/symlinks into `.cache/system-libs/lib`. On Linux,
   `playwright.config.ts` prepends that directory to `LD_LIBRARY_PATH` for the
   test process only if it exists. A normal desktop that already has the
   libraries needs no setup.
3. **Test the production bundle.** Playwright's `webServer` runs
   `npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`.
   This validates what ships (including the Android-synced `dist/`) and avoids
   the multi-second first-load dependency optimisation cost of the Vite dev
   server.
4. **Virtual animation clock for deterministic pacing.** `tests/e2e/support/clock.ts`
   injects an init script that replaces only `performance.now()`,
   `requestAnimationFrame`, and `cancelAnimationFrame` with a controllable clock.
   `advanceClock(page, ms)` jumps time and delivers one frame; the real domain
   module, React UI, and effects execute unchanged. A jump of 96 s takes
   milliseconds instead of thousands of renders, and boundary assertions are
   exact to 1 ms. A few real-clock smoke tests in `experience.spec.ts` and
   `audio.spec.ts` confirm the genuine browser loop, clicks, storage, and CSS.
5. **Instrument audio, don't pretend to hear it.** `tests/e2e/support/audio.ts`
   installs either an in-memory fake `AudioContext` that records contexts,
   filters, gains, ramps, and oscillator schedules, or a thin spy subclass of the
   browser's real `AudioContext`. Timing specs preload the persisted tone
   preference as `false` so audio hardware is never touched; audio specs opt out
   and use the fake.
6. **Test pyramid and page object.**
   - Vitest + Testing Library + jsdom: pure domain rules, React integration,
     audio wrapper, preferences, theme geometry.
   - Playwright Chromium projects `desktop` (1440×900) and `mobile` (Pixel 7):
     `experience.spec.ts` (defaults, all setup options, actions, persistence,
     keyboard, responsive matrix, mobile scroll-into-view), `pacing.spec.ts`
     (every second/edge/orb level, pause/resume, completion boundaries, reduced
     motion), and `audio.spec.ts` (cue scheduling, gating, real API, fail-soft).
   - `tests/e2e/pages/BreathingApp.ts` hides locator/action details; specs use
     accessible roles/names first and test ids only for value-only HUD/SVG data.
   - `tests/e2e/support/visual.ts` checks marker/orb geometry against the same
     pure helpers plus hand-computed pixel landmarks.
7. **Screenshots are reproducible.** `scripts/capture-screenshots.mjs` reuses the
   same virtual clock and a silent fake `AudioContext`, serves `dist/` via Vite
   preview, and writes the README images under `docs/screenshots/`.
8. **Android packaging stays local too.** Because no JDK 21 or Android SDK 36 was
   installed on this host, a Temurin JDK 21 and Android SDK Platform 36 / Build-Tools
   36.0.0 were downloaded and unpacked inside `.cache/android` (no `apt`, `sudo`, or
   shell-profile changes). `scripts/build-android-apk.sh` (`npm run android:apk`)
   points `JAVA_HOME`, `ANDROID_HOME`, `GRADLE_USER_HOME` (`.cache/gradle`), and
   `ANDROID_USER_HOME` (`.cache/android-user`, holding the debug keystore) at the
   project, seeds the Gradle 8.14.3 wrapper cache from `.cache/gradle`, runs
   `npm run android:sync`, and executes `./gradlew assembleDebug --no-daemon`. If the
   local toolchain is absent it falls back to the caller's JDK/SDK. The only file
   AGP writes outside the project is its small `~/.android/analytics.settings`
   preference.

## Options considered

| Option | Why not |
| --- | --- |
| Global npm/Playwright installs or `sudo apt install` libraries | Violates the isolation constraint and makes the project non-portable. |
| `page.clock` (`install`/`runFor`) as the main timing mechanism | Correct but ~6,000 frames per 96 s session; multi-minute suite. Kept as a probe only, not used. |
| Real-time `waitForTimeout` pacing tests | Slow (a 5-minute goal cannot be tested) and flaky under CI load. |
| Mocking `src/domain/breathing.ts` in E2E | Would stop testing the actual state machine and boundary maths in the browser. |
| Vite dev server for E2E | Cold first loads took seconds per worker; testing the built bundle is also stronger. |
| Injecting a fake `AudioContext` only | Cheap and deterministic, but would not prove the real browser Web Audio path works; the spy test covers that separately. |

## Consequences

**Positive**

- One command (`npx playwright test`) works from a clean checkout inside the
  project folder; no environment variables are required on this host because
  the config supplies the local browser path and library path.
- Deterministic, fast boundary coverage across desktop and mobile viewports,
  including a full 1-minute time-goal session in milliseconds.
- Failure artifacts (trace, screenshot, error context) stay in
  `.cache/playwright/test-results`, and the HTML report in
  `.cache/playwright/report`.

**Negative / trade-offs**

- Tests must not call `locator.textContent()` on a locator that may not exist
  (it waits for actionability); specs use `allTextContents()`, `toHaveCount(0)`,
  or explicit expectations instead.
- The virtual clock freezes `requestAnimationFrame`-based page polling inside
  `page.waitForFunction`; screenshot tooling polls with a timer where needed.
- Playwright's `toBeDisabled` does not treat `<fieldset disabled>` as disabled
  in this version, so specs assert the `disabled` attribute on fieldsets and use
  `toBeDisabled()` on the native inputs inside.
- Real-clock tests use 5-second phases so sequential clicks stay within one
  phase despite scheduler jitter.
- `npm run build` runs before Playwright, adding a one-time build cost to each
  E2E invocation (the preview server itself is fast).

## Related files

- `playwright.config.ts`, `vite.config.ts`, `.npmrc`
- `scripts/setup-system-libs.sh`, `scripts/capture-screenshots.mjs`, `scripts/build-android-apk.sh`
- `tests/e2e/pages/BreathingApp.ts`
- `tests/e2e/support/clock.ts`, `tests/e2e/support/audio.ts`,
  `tests/e2e/support/visual.ts`
- `tests/e2e/experience.spec.ts`, `tests/e2e/pacing.spec.ts`,
  `tests/e2e/audio.spec.ts`
