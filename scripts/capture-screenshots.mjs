#!/usr/bin/env node
/**
 * Captures deterministic desktop and mobile screenshots of Reset Breathing
 * into docs/screenshots. Uses the project-local Playwright Chromium, a
 * production preview server, muted audio, and a virtual animation clock so
 * every capture shows an exact pacing instant.
 *
 * Usage: npm run screenshots            (builds first)
 *        npm run screenshots -- --fast  (reuses the existing dist/ build)
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(rootDir, 'docs', 'screenshots');
const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

// Project-local browsers and (on minimal Linux hosts) project-local NSS libs.
process.env.PLAYWRIGHT_BROWSERS_PATH ||= path.join(rootDir, '.cache', 'ms-playwright');
if (process.platform === 'linux') {
  const localLibs = path.join(rootDir, '.cache', 'system-libs', 'lib');
  if (fs.existsSync(localLibs)) {
    process.env.LD_LIBRARY_PATH = process.env.LD_LIBRARY_PATH
      ? `${localLibs}:${process.env.LD_LIBRARY_PATH}`
      : localLibs;
  }
}

const fast = process.argv.includes('--fast');
if (!fast) {
  const build = spawnSync('npm', ['run', 'build'], { cwd: rootDir, stdio: 'inherit' });
  if (build.status !== 0) {
    process.exit(build.status ?? 1);
  }
} else if (!fs.existsSync(path.join(rootDir, 'dist', 'index.html'))) {
  console.error('dist/ is missing. Run `npm run build` first (or omit --fast).');
  process.exit(1);
}

const { chromium, devices } = await import('@playwright/test');

/** Virtual animation clock; also mutes the tone so screenshots never depend on audio. */
async function preparePage(context) {
  const page = await context.newPage();
  await page.addInitScript(() => {
    // Silent in-memory AudioContext keeps the default "Tone on" switch state
    // without touching audio hardware or producing sound during capture.
    class SilentAudioContext {
      constructor() {
        this.state = 'running';
        this.currentTime = 0;
        this.destination = {};
      }
      createBiquadFilter() {
        return { type: 'lowpass', frequency: { value: 0 }, Q: { value: 0 }, connect() {} };
      }
      createGain() {
        return {
          gain: {
            value: 1,
            setValueAtTime() {},
            exponentialRampToValueAtTime() {},
          },
          connect() {},
        };
      }
      createOscillator() {
        return {
          type: 'sine',
          frequency: { value: 440, setValueAtTime() {} },
          connect() {},
          start() {},
          stop() {},
        };
      }
      resume() {
        return Promise.resolve();
      }
      close() {
        return Promise.resolve();
      }
    }
    window.AudioContext = SilentAudioContext;

    let now = 10_000;
    let nextId = 1;
    const callbacks = new Map();
    performance.now = () => now;
    window.requestAnimationFrame = (callback) => {
      const id = nextId;
      nextId += 1;
      callbacks.set(id, callback);
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      callbacks.delete(id);
    };
    window.__shotClock = {
      advance(ms) {
        now += ms;
        const due = [...callbacks.values()];
        callbacks.clear();
        for (const callback of due) {
          callback(now);
        }
      },
    };
  });
  await page.goto(BASE_URL, { waitUntil: 'load' });
  await page.getByTestId('stage').waitFor();
  // Make sure the self-hosted variable font is ready before the first capture.
  await page.evaluate(() => document.fonts.ready);
  return page;
}

async function advance(page, ms) {
  await page.evaluate((delta) => window.__shotClock.advance(delta), ms);
}

async function choose(page, roleName, name) {
  await page
    .getByRole(roleName, { name, exact: true })
    .locator('xpath=ancestor::label[1]')
    .click();
}

async function primary(page) {
  await page.getByTestId('primary-action').click();
}

async function shot(page, name, { fullPage = false } = {}) {
  const file = path.join(outDir, name);
  await page.screenshot({ path: file, fullPage, animations: 'disabled', caret: 'hide' });
  console.log(`captured ${path.relative(rootDir, file)}`);
}

fs.mkdirSync(outDir, { recursive: true });

let serverLog = '';

// Spawn Vite directly (not through npm) so SIGTERM reaches the server itself.
const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
const server = spawn(
  process.execPath,
  [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
  { cwd: rootDir, stdio: ['ignore', 'ignore', 'pipe'] },
);
server.stderr.resume();
server.stderr.on('data', (chunk) => {
  serverLog += String(chunk);
});
const serverExited = new Promise((resolve) => {
  server.once('exit', resolve);
});

async function waitForServer() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(BASE_URL);
      if (response.ok) {
        return;
      }
    } catch {
      // Not up yet.
    }
    await delay(150);
  }
  throw new Error(`Preview server did not start.\n${serverLog}`);
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch();

  // ------------------------------------------------------------------ desktop
  const desktop = await browser.newContext({
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: 'dark',
  });
  const page = await preparePage(desktop);

  // Idle defaults with comfort note.
  await shot(page, 'desktop-idle.png');

  // Box: 2.5 s into the first Inhale (guide half expanded, marker on top edge).
  await primary(page);
  await page.getByTestId('phase-label').waitFor();
  await advance(page, 2500);
  await page.getByTestId('phase-count').filter({ hasText: '2' }).waitFor();
  await shot(page, 'desktop-box-inhale.png');

  // Box: 1.5 s into Hold Full (fully expanded guide, marker walking the right edge).
  await advance(page, 3000);
  await page.getByTestId('phase-label').filter({ hasText: 'Hold Full' }).waitFor();
  await shot(page, 'desktop-box-hold-full.png');

  // Paused mid-phase.
  await primary(page);
  await page.getByTestId('primary-action').filter({ hasText: 'Resume' }).waitFor();
  await shot(page, 'desktop-paused.png');

  // 3-Part Tactical while exhaling (triangle path, marker on the left edge).
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await choose(page, 'radio', '3-Part Tactical');
  await page.getByTestId('pattern-summary').filter({ hasText: '3-Part Tactical' }).waitFor();
  await primary(page);
  await advance(page, 9200);
  await page.getByTestId('phase-label').filter({ hasText: 'Exhale' }).waitFor();
  await shot(page, 'desktop-tactical-exhale.png');

  // Completed Box session (4 cycles) — settled marker and "You’re reset."
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await choose(page, 'radio', '4-Part Box');
  await choose(page, 'radio', '4 cycles');
  await primary(page);
  await advance(page, 64_000);
  await page.getByTestId('center-title').filter({ hasText: 'You’re reset.' }).waitFor();
  await shot(page, 'desktop-complete.png');

  // By-time setup with a 2-minute goal selected.
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await choose(page, 'radio', 'By time');
  await choose(page, 'radio', '2 minutes');
  await page.getByTestId('session-total').filter({ hasText: '02:00 total' }).waitFor();
  await shot(page, 'desktop-time-goal.png');
  await desktop.close();

  // ------------------------------------------------------------------- mobile
  const mobile = await browser.newContext({
    ...devices['Pixel 7'],
    colorScheme: 'dark',
  });
  const phone = await preparePage(mobile);

  // First screen + full page for the idle state.
  await shot(phone, 'mobile-idle.png', { fullPage: true });

  // Active Box Inhale at 2.5 s: viewport (what the user sees after Start
  // scrolls the guide back into view) and the full page.
  await primary(phone);
  await phone.getByTestId('phase-label').waitFor();
  await advance(phone, 2500);
  await phone.getByTestId('phase-count').filter({ hasText: '2' }).waitFor();
  // Poll with a timer rather than rAF (the virtual clock owns rAF).
  await phone.waitForFunction(
    () => {
      const stage = document.querySelector('[data-testid="stage"]');
      if (!stage) {
        return false;
      }
      const rect = stage.getBoundingClientRect();
      return rect.top >= -1 && rect.bottom <= window.innerHeight + 1;
    },
    undefined,
    { polling: 50, timeout: 10_000 },
  );
  await shot(phone, 'mobile-inhale-viewport.png');
  await shot(phone, 'mobile-inhale.png', { fullPage: true });

  // Tactical Hold Full on mobile, full page.
  await phone.getByRole('button', { name: 'Reset', exact: true }).click();
  await choose(phone, 'radio', '3-Part Tactical');
  await primary(phone);
  await advance(phone, 6000);
  await phone.getByTestId('phase-label').filter({ hasText: 'Hold Full' }).waitFor();
  await shot(phone, 'mobile-tactical-hold-full.png', { fullPage: true });

  // Completed state on mobile.
  await phone.getByRole('button', { name: 'Reset', exact: true }).click();
  await choose(phone, 'radio', '4-Part Box');
  await choose(phone, 'radio', '4 cycles');
  await primary(phone);
  await advance(phone, 64_000);
  await phone.getByTestId('center-title').filter({ hasText: 'You’re reset.' }).waitFor();
  await shot(phone, 'mobile-complete.png', { fullPage: true });
  await mobile.close();
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await Promise.race([serverExited, delay(3000)]);
  if (server.exitCode === null) {
    server.kill('SIGKILL');
  }
  server.stderr.destroy();
}

console.log('Screenshots saved to docs/screenshots/');
