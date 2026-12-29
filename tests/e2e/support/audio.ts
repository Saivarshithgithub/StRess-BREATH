import type { Page } from '@playwright/test';

export interface RecordedOscillator {
  hz: number;
  type: string;
  startAt: number;
  stopAt: number;
  connectedToGain: boolean;
}

export interface FakeAudioLog {
  contexts: number;
  resumes: number;
  closes: number;
  filters: number;
  filterType: string;
  filterCutoff: number;
  filterQ: number;
  filterConnectedToDestination: boolean;
  gains: number;
  envelopeRamps: number;
  gainTimeSets: number;
  gainsConnectedToFilter: boolean[];
  oscillators: RecordedOscillator[];
}

export interface RealAudioSpyLog {
  contexts: number;
  oscillators: number;
  gains: number;
  resumes: number;
}

/**
 * Replaces `window.AudioContext` with an instrumented in-memory fake.
 *
 * The fake implements only the surface TonePlayer uses and records every call,
 * so tests can assert exactly which notes were scheduled without relying on
 * audio hardware, auto-play policy, or real time. TonePlayer runs unmodified.
 */
export async function installFakeAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    interface OscillatorRecord {
      hz: number;
      type: string;
      startAt: number;
      stopAt: number;
      connectedToGain: boolean;
    }

    const log = {
      contexts: 0,
      resumes: 0,
      closes: 0,
      filters: 0,
      filterType: '',
      filterCutoff: -1,
      filterQ: -1,
      filterConnectedToDestination: false,
      gains: 0,
      envelopeRamps: 0,
      gainTimeSets: 0,
      gainsConnectedToFilter: [] as boolean[],
      oscillators: [] as OscillatorRecord[],
    };

    let currentFilter: unknown = null;
    let currentGain: unknown = null;

    class FakeAudioParam {
      value: number;
      constructor(initial: number) {
        this.value = initial;
      }
      setValueAtTime(value: number): void {
        this.value = value;
      }
      exponentialRampToValueAtTime(value: number): void {
        this.value = value;
      }
    }

    class FakeAudioContext {
      state: 'suspended' | 'running' | 'closed' = 'suspended';
      currentTime = 0;
      destination = { kind: 'destination' };

      constructor() {
        log.contexts += 1;
      }

      createBiquadFilter(): unknown {
        log.filters += 1;
        const filter = {
          type: 'lowpass',
          frequency: { value: 0 },
          Q: { value: 0 },
          connect: (destination: unknown): void => {
            log.filterType = filter.type;
            log.filterCutoff = filter.frequency.value;
            log.filterQ = filter.Q.value;
            log.filterConnectedToDestination = destination === this.destination;
          },
        };
        currentFilter = filter;
        return filter;
      }

      createOscillator(): unknown {
        const frequency = new FakeAudioParam(440);
        const record: OscillatorRecord = {
          hz: 0,
          type: '',
          startAt: -1,
          stopAt: -1,
          connectedToGain: false,
        };
        const oscillator = {
          type: 'sine',
          frequency,
          connect: (destination: unknown): void => {
            record.connectedToGain = destination === currentGain;
          },
          start: (when: number): void => {
            record.hz = frequency.value;
            record.type = oscillator.type;
            record.startAt = when;
            log.oscillators.push(record);
          },
          stop: (when: number): void => {
            record.stopAt = when;
          },
        };
        return oscillator;
      }

      createGain(): unknown {
        log.gains += 1;
        const index = log.gains - 1;
        log.gainsConnectedToFilter[index] = false;
        const gain = {
          gain: {
            value: 1,
            setValueAtTime: (value: number): void => {
              log.gainTimeSets += 1;
              gain.gain.value = value;
            },
            exponentialRampToValueAtTime: (value: number): void => {
              log.envelopeRamps += 1;
              gain.gain.value = value;
            },
          },
          connect: (destination: unknown): void => {
            log.gainsConnectedToFilter[index] = destination === currentFilter;
          },
        };
        currentGain = gain;
        return gain;
      }

      resume(): Promise<void> {
        log.resumes += 1;
        this.state = 'running';
        return Promise.resolve();
      }

      close(): Promise<void> {
        log.closes += 1;
        this.state = 'closed';
        return Promise.resolve();
      }
    }

    (window as unknown as { __audioTestLog: typeof log }).__audioTestLog = log;
    (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
  });
}

export async function readAudioLog(page: Page): Promise<FakeAudioLog> {
  return page.evaluate(
    () => (window as unknown as { __audioTestLog: FakeAudioLog }).__audioTestLog,
  );
}

/**
 * Wraps the browser's real AudioContext to count contexts and nodes while
 * leaving audio synthesis untouched. Used by the real-Web-Audio smoke test.
 */
export async function installRealAudioSpy(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const log = { contexts: 0, oscillators: 0, gains: 0, resumes: 0 };
    (window as unknown as { __realAudioSpy: typeof log }).__realAudioSpy = log;

    const Real = window.AudioContext;
    if (typeof Real !== 'function') {
      return;
    }

    class SpyAudioContext extends Real {
      constructor() {
        super();
        log.contexts += 1;
      }
      override createOscillator(): OscillatorNode {
        log.oscillators += 1;
        return super.createOscillator();
      }
      override createGain(): GainNode {
        log.gains += 1;
        return super.createGain();
      }
      override resume(): Promise<void> {
        log.resumes += 1;
        return super.resume();
      }
    }

    window.AudioContext = SpyAudioContext;
  });
}

export async function readRealAudioSpy(page: Page): Promise<RealAudioSpyLog> {
  return page.evaluate(
    () => (window as unknown as { __realAudioSpy: RealAudioSpyLog }).__realAudioSpy,
  );
}
