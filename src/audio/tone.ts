import type { PhaseKind } from '../domain/breathing';

interface CueNote {
  readonly hz: number;
  readonly gain: number;
}

interface CueSpec {
  readonly notes: readonly CueNote[];
  readonly duration: number;
}

/**
 * Soft, open-fifth sine tones synthesised on the fly with the Web Audio API.
 * No audio files are bundled or fetched.
 */
const PHASE_CUES: Record<PhaseKind, CueSpec> = {
  inhale: {
    notes: [
      { hz: 392.0, gain: 0.055 }, // G4
      { hz: 587.33, gain: 0.018 }, // D5
    ],
    duration: 1.15,
  },
  'hold-full': {
    notes: [
      { hz: 493.88, gain: 0.05 }, // B4
      { hz: 739.99, gain: 0.016 }, // F#5
    ],
    duration: 1.0,
  },
  exhale: {
    notes: [
      { hz: 329.63, gain: 0.055 }, // E4
      { hz: 440.0, gain: 0.018 }, // A4
    ],
    duration: 1.3,
  },
  'hold-empty': {
    notes: [
      { hz: 261.63, gain: 0.05 }, // C4
      { hz: 329.63, gain: 0.016 }, // E4
    ],
    duration: 1.1,
  },
};

const COMPLETE_CUE: CueSpec = {
  notes: [
    { hz: 261.63, gain: 0.04 },
    { hz: 329.63, gain: 0.036 },
    { hz: 392.0, gain: 0.03 },
    { hz: 523.25, gain: 0.014 },
  ],
  duration: 2.6,
};

const ATTACK_SECONDS = 0.05;
const MIN_GAIN = 0.0001;
const FILTER_CUTOFF_HZ = 2400;

export type AudioContextFactory = () => AudioContext | null;

export interface TonePlayerOptions {
  readonly enabled?: boolean;
  readonly createContext?: AudioContextFactory;
}

function defaultCreateContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const candidate = window as typeof window & {
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = window.AudioContext ?? candidate.webkitAudioContext;
  if (typeof Ctor !== 'function') {
    return null;
  }
  return new Ctor();
}

/**
 * Tiny Web Audio wrapper. Context creation is lazy and every call fails soft so
 * unsupported or locked-down browsers simply stay silent.
 */
export class TonePlayer {
  private context: AudioContext | null = null;
  private filter: BiquadFilterNode | null = null;
  private enabled: boolean;
  private disposed = false;
  private readonly createContext: AudioContextFactory;

  constructor(options: TonePlayerOptions = {}) {
    this.enabled = options.enabled ?? true;
    this.createContext = options.createContext ?? defaultCreateContext;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  /**
   * Creates (if needed) and resumes the AudioContext. Call from a user gesture
   * such as pressing Start, Resume, or enabling the tone.
   */
  async unlock(): Promise<void> {
    if (this.disposed) {
      return;
    }
    const context = this.ensureContext();
    if (context === null) {
      return;
    }
    if (context.state === 'suspended') {
      try {
        await context.resume();
      } catch {
        // Autoplay policy or missing output device — stay silent.
      }
    }
  }

  /** Plays the short transition cue for a breath phase. */
  playPhase(kind: PhaseKind): void {
    this.playCue(PHASE_CUES[kind]);
  }

  /** Plays a warm, slightly longer resolving chord when a session completes. */
  playComplete(): void {
    this.playCue(COMPLETE_CUE);
  }

  dispose(): void {
    this.disposed = true;
    const context = this.context;
    this.context = null;
    this.filter = null;
    if (context !== null) {
      try {
        void context.close().catch(() => undefined);
      } catch {
        // Context was already closed.
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed) {
      return null;
    }
    if (this.context !== null) {
      return this.context;
    }
    try {
      const context = this.createContext();
      if (context === null) {
        return null;
      }
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = FILTER_CUTOFF_HZ;
      filter.Q.value = 0.4;
      filter.connect(context.destination);
      this.context = context;
      this.filter = filter;
      return context;
    } catch {
      this.context = null;
      this.filter = null;
      return null;
    }
  }

  private playCue(cue: CueSpec): void {
    if (!this.enabled) {
      return;
    }
    const context = this.ensureContext();
    const filter = this.filter;
    if (context === null || filter === null) {
      return;
    }
    if (context.state === 'suspended') {
      void context.resume().catch(() => undefined);
    }

    try {
      const startAt = context.currentTime + 0.01;
      const endAt = startAt + cue.duration;

      for (const note of cue.notes) {
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(note.hz, startAt);
        envelope.gain.setValueAtTime(MIN_GAIN, startAt);
        envelope.gain.exponentialRampToValueAtTime(Math.max(note.gain, MIN_GAIN), startAt + ATTACK_SECONDS);
        envelope.gain.exponentialRampToValueAtTime(MIN_GAIN, endAt);
        oscillator.connect(envelope);
        envelope.connect(filter);
        oscillator.start(startAt);
        oscillator.stop(endAt + 0.05);
      }
    } catch {
      // Audio is an enhancement only; never let it interrupt pacing.
    }
  }
}
