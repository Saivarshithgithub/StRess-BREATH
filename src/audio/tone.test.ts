import { describe, expect, it, vi } from 'vitest';
import { TonePlayer } from './tone';

interface FakeParam {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
}

function makeParam(initial: number): FakeParam {
  const param: FakeParam = {
    value: initial,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
  return param;
}

function createFakeAudioContext(initialState: AudioContextState = 'suspended') {
  const oscillators: Array<{
    type: OscillatorType;
    frequency: FakeParam;
    startedAt: number | null;
    stoppedAt: number | null;
    connect: ReturnType<typeof vi.fn>;
  }> = [];
  const gains: Array<{
    gain: FakeParam;
    connect: ReturnType<typeof vi.fn>;
  }> = [];
  const filter = {
    type: 'lowpass',
    frequency: { value: 0 },
    Q: { value: 0 },
    connect: vi.fn(),
  };
  const state = { value: initialState };
  const context = {
    get state(): AudioContextState {
      return state.value;
    },
    currentTime: 0,
    destination: { id: 'destination' },
    createBiquadFilter: vi.fn(() => filter),
    createOscillator: vi.fn(() => {
      const osc = {
        type: 'sine' as OscillatorType,
        frequency: makeParam(440),
        startedAt: null as number | null,
        stoppedAt: null as number | null,
        connect: vi.fn(),
        start: vi.fn((when: number) => {
          osc.startedAt = when;
        }),
        stop: vi.fn((when: number) => {
          osc.stoppedAt = when;
        }),
      };
      oscillators.push(osc);
      return osc;
    }),
    createGain: vi.fn(() => {
      const gainNode = {
        gain: makeParam(1),
        connect: vi.fn(),
      };
      gains.push(gainNode);
      return gainNode;
    }),
    resume: vi.fn(async () => {
      state.value = 'running';
    }),
    close: vi.fn(async () => {
      state.value = 'closed';
    }),
  };
  return {
    context: context as unknown as AudioContext,
    raw: context,
    filter,
    oscillators,
    gains,
  };
}

describe('TonePlayer', () => {
  it('lazily creates the AudioContext only when unlocked', async () => {
    const fake = createFakeAudioContext();
    const createContext = vi.fn(() => fake.context);
    const player = new TonePlayer({ enabled: true, createContext });

    expect(createContext).not.toHaveBeenCalled();
    await player.unlock();
    expect(createContext).toHaveBeenCalledTimes(1);
    expect(fake.raw.resume).toHaveBeenCalledTimes(1);
    expect(fake.filter.type).toBe('lowpass');
    expect(fake.filter.frequency.value).toBe(2400);
    expect(fake.filter.connect).toHaveBeenCalledWith(fake.raw.destination);

    // A second unlock reuses the same context.
    await player.unlock();
    expect(createContext).toHaveBeenCalledTimes(1);
  });

  it('stays silent while disabled and does not create a context', () => {
    const fake = createFakeAudioContext();
    const createContext = vi.fn(() => fake.context);
    const player = new TonePlayer({ enabled: false, createContext });

    player.playPhase('inhale');
    player.playComplete();

    expect(createContext).not.toHaveBeenCalled();
    expect(fake.oscillators).toHaveLength(0);
  });

  it('synthesises a two-note sine cue for every phase through the lowpass filter', () => {
    const fake = createFakeAudioContext('running');
    const player = new TonePlayer({
      enabled: true,
      createContext: () => fake.context,
    });

    for (const kind of ['inhale', 'hold-full', 'exhale', 'hold-empty'] as const) {
      player.playPhase(kind);
    }

    expect(fake.oscillators).toHaveLength(8);
    for (const osc of fake.oscillators) {
      expect(osc.type).toBe('sine');
      expect(osc.startedAt).toBeCloseTo(0.01);
      expect(osc.stoppedAt).not.toBeNull();
    }
    // Every gain envelope connects into the shared filter, never straight to destination.
    for (const gain of fake.gains) {
      expect(gain.connect).toHaveBeenCalledWith(fake.filter);
    }
    // Envelopes use an exponential fade-in and fade-out (no clicks).
    for (const gain of fake.gains) {
      expect(gain.gain.setValueAtTime).toHaveBeenCalled();
      expect(gain.gain.exponentialRampToValueAtTime).toHaveBeenCalledTimes(2);
    }
    const frequencies = fake.oscillators.map((osc) => osc.frequency.setValueAtTime.mock.calls[0]?.[0]);
    expect(frequencies.slice(0, 2)).toEqual([392, 587.33]);
    expect(frequencies.slice(2, 4)).toEqual([493.88, 739.99]);
    expect(frequencies.slice(4, 6)).toEqual([329.63, 440]);
    expect(frequencies.slice(6, 8)).toEqual([261.63, 329.63]);
  });

  it('stops producing sound after setEnabled(false) and plays a four-note completion chord', () => {
    const fake = createFakeAudioContext('running');
    const player = new TonePlayer({ enabled: true, createContext: () => fake.context });

    player.playPhase('inhale');
    expect(fake.oscillators).toHaveLength(2);

    player.setEnabled(false);
    player.playPhase('exhale');
    expect(fake.oscillators).toHaveLength(2);

    player.setEnabled(true);
    player.playComplete();
    expect(fake.oscillators).toHaveLength(6);
  });

  it('fails soft when Web Audio is unavailable or context creation throws', async () => {
    const unavailable = new TonePlayer({ enabled: true, createContext: () => null });
    await expect(unavailable.unlock()).resolves.toBeUndefined();
    expect(() => unavailable.playPhase('inhale')).not.toThrow();
    expect(() => unavailable.playComplete()).not.toThrow();

    const throwing = new TonePlayer({
      enabled: true,
      createContext: () => {
        throw new Error('blocked');
      },
    });
    await expect(throwing.unlock()).resolves.toBeUndefined();
    expect(() => throwing.playPhase('exhale')).not.toThrow();
  });

  it('closes the AudioContext on dispose and ignores later cues', async () => {
    const fake = createFakeAudioContext('running');
    const player = new TonePlayer({ enabled: true, createContext: () => fake.context });

    await player.unlock();
    player.dispose();
    expect(fake.raw.close).toHaveBeenCalledTimes(1);

    player.playPhase('inhale');
    expect(fake.oscillators).toHaveLength(0);
  });
});
