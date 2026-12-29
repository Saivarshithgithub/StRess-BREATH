import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

// Keep browser binaries project-local so nothing is installed system-wide.
// An explicit PLAYWRIGHT_BROWSERS_PATH from the caller always wins.
process.env.PLAYWRIGHT_BROWSERS_PATH ||= path.resolve(rootDir, '.cache/ms-playwright');

// On minimal Linux hosts Chromium may miss NSS/NSPR/ALSA shared libraries.
// `npm run e2e:setup-libs` extracts those packages into .cache/system-libs
// (never system-wide); if present, expose them to the browser process only.
if (process.platform === 'linux') {
  const localLibs = path.resolve(rootDir, '.cache/system-libs/lib');
  if (fs.existsSync(localLibs)) {
    const current = process.env.LD_LIBRARY_PATH;
    process.env.LD_LIBRARY_PATH = current ? `${localLibs}:${current}` : localLibs;
  }
}

const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: '.cache/playwright/test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 45_000,
  expect: {
    timeout: 7_500,
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: '.cache/playwright/report', open: 'never' }],
  ],
  use: {
    baseURL: BASE_URL,
    testIdAttribute: 'data-testid',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    locale: 'en-US',
    timezoneId: 'UTC',
  },
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'mobile',
      use: {
        ...devices['Pixel 7'],
      },
    },
  ],
  webServer: {
    // Exercise the production bundle (not the dev server): this validates what
    // actually ships and keeps cold page loads fast for ~40 browser tests.
    command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
