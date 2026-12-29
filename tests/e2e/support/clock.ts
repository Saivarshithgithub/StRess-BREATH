import type { Page } from '@playwright/test';

export interface VirtualClockOptions {
  /**
   * Leave the tone preference untouched (defaults to `true`, the app default).
   * By default the helper stores `tone=false` before the app boots so real Web
   * Audio hardware is never involved in timing tests; audio tests opt out.
   */
  readonly keepTonePreference?: boolean;
}

interface VirtualClockBridge {
  advance(ms: number): Promise<number>;
  pending(): number;
  now(): number;
}

/**
 * Installs a deterministic, strictly virtual animation clock in the page.
 *
 * Why not `page.clock`? Playwright's clock runs every 16 ms frame, so a 96 s
 * session executes ~6,000 React renders (tens of seconds per test). Reset
 * Breathing derives everything from anchored timestamps, so jumping the clock
 * and delivering a single animation frame is observationally equivalent to
 * 60 fps playback and runs in milliseconds.
 *
 * The real app code (requestAnimationFrame loop, state machine, React UI) runs
 * unchanged; only `performance.now` and rAF are virtualised.
 */
export async function installVirtualClock(
  page: Page,
  options: VirtualClockOptions = {},
): Promise<void> {
  const keepTonePreference = options.keepTonePreference ?? false;

  await page.addInitScript((keepTone: boolean) => {
    if (!keepTone) {
      try {
        window.localStorage.setItem('reset-breathing:tone', 'false');
      } catch {
        // Storage unavailable — the test harness still controls the clock.
      }
    }

    let now = 10_000;
    let nextId = 1;
    const callbacks = new Map<number, FrameRequestCallback>();

    performance.now = () => now;

    window.requestAnimationFrame = (callback: FrameRequestCallback): number => {
      const id = nextId;
      nextId += 1;
      callbacks.set(id, callback);
      return id;
    };

    window.cancelAnimationFrame = (id: number): void => {
      callbacks.delete(id);
    };

    const bridge: VirtualClockBridge = {
      now: () => now,
      pending: () => callbacks.size,
      async advance(ms: number): Promise<number> {
        if (!Number.isFinite(ms) || ms < 0) {
          throw new Error(`advance(ms) expects a non-negative finite number, received ${ms}`);
        }
        now += ms;

        // If the app has not registered its next frame yet (e.g. React is still
        // flushing the effect from a click), give the page a few real tasks to
        // settle. Paused sessions never register a frame, so the wait is bounded.
        if (callbacks.size === 0) {
          const deadline = Date.now() + 120;
          while (callbacks.size === 0 && Date.now() < deadline) {
            await new Promise<void>((resolve) => {
              window.setTimeout(resolve, 4);
            });
          }
        }

        const due = [...callbacks.values()];
        callbacks.clear();
        for (const callback of due) {
          callback(now);
        }
        return due.length;
      },
    };

    (window as unknown as { __resetTestClock?: VirtualClockBridge }).__resetTestClock = bridge;
  }, keepTonePreference);
}

/** Advances virtual time by `ms` and delivers one animation frame at the new instant. */
export async function advanceClock(page: Page, ms: number): Promise<number> {
  return page.evaluate(async (delta) => {
    const bridge = (window as unknown as { __resetTestClock?: VirtualClockBridge })
      .__resetTestClock;
    if (bridge === undefined) {
      throw new Error('Virtual clock is not installed on this page');
    }
    return bridge.advance(delta);
  }, ms);
}
