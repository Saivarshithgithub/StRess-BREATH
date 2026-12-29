# ADR-0002 — Synthesize soft transition cues at runtime with Web Audio

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Reset Breathing engineering (architecture + QA)

## Context

The app offers an optional, soft tone at phase transitions and a gentle resolving
chord when a session completes. Requirements:

- no external audio files are bundled or fetched;
- sound is off-switchable, persisted locally, and is an enhancement only — it
  must never block, delay, or break pacing;
- mobile browsers and Android WebView enforce autoplay policies, so audio must
  be created or resumed from a user gesture;
- the tone should feel calm (soft attack/release, low level, muted timbre), not
  like an alarm.

## Decision

1. **One small `TonePlayer` wrapper** in `src/audio/tone.ts` owns a lazily created
   `AudioContext`, a 2400 Hz low-pass `BiquadFilterNode` (`Q = 0.4`), and the
   output graph `oscillator → gain envelope → low-pass filter → destination`.
2. **Cues are data-driven synthesis.** Each phase maps to two quiet sine notes
   forming an open fifth, with a 50 ms exponential attack from `0.0001` gain to
   the note level, a smooth release to `0.0001`, and a short stop tail. Completion
   uses a four-note resolving chord. No media elements or audio network requests
   exist.

   | Cue | Notes (Hz) | Cue duration |
   | --- | --- | --- |
   | Inhale | 392.00, 587.33 | 1.15 s |
   | Hold Full | 493.88, 739.99 | 1.00 s |
   | Exhale | 329.63, 440.00 | 1.30 s |
   | Hold Empty | 261.63, 329.63 | 1.10 s |
   | Complete | 261.63, 329.63, 392.00, 523.25 | 2.60 s |

3. **Gesture-driven unlock with lazy creation.** `unlock()` is called from the
   Start/Resume/Start-again click handler and when the tone switch is enabled;
   the `AudioContext` is created on first use, never at module import or page
   load. If the context is still `suspended`, it is resumed there. The factory is
   injectable (`createContext`) so unit tests can supply a fake.
4. **One cue per semantic transition.** `useBreathingSession` tracks the last
   cued step index (`lastCueRef`) and a completion sentinel. The cue effect
   depends only on `status`, current step index, and current step kind, not on
   per-frame progress. Pausing/resuming mid-phase does not replay the cue;
   resetting to idle clears the sentinel so a new Start cues Inhale again.
   Toggling sound on mid-phase unlocks the context but waits for the next phase
   change; toggling off suppresses subsequent cues and the completion chord.
5. **Fail soft everywhere.** Missing `AudioContext`, a throwing constructor, a
   rejected `resume()`, or a closed context are caught and ignored. Pacing and
   UI never await audio. On unmount, `dispose()` closes the context and sets a
   `disposed` flag so late `unlock()` or cue calls become no-ops.

## Options considered

| Option | Why not |
| --- | --- |
| Bundle short MP3/OGG/WAV files | Adds binary assets, fetch/decode latency, format/codec edge cases, and violates the "no external audio files" spirit. |
| `HTMLAudioElement` with cloned nodes | Still needs assets; unlock and overlapping playback are less predictable across mobile browsers. |
| Create an oscillator pair on every animation frame | Wastes nodes and battery, produces chattering envelopes, and fights autoplay policies. |
| Third-party sound library | Unnecessary weight and network/cache surface for five small cues. |
| Pre-create `AudioContext` on page load | Triggers autoplay warnings and holds audio hardware before the user asks for sound. |

## Consequences

**Positive**

- Zero audio assets, zero audio network requests, tiny code, and full offline
  capability.
- Timing of cues is tied to semantic state changes in the hook, so audio can
  never influence session timing.
- Easy to verify: unit tests use a fake factory; E2E tests assert scheduled
  frequency/envelope calls with an instrumented fake and run one smoke test
  against the browser's real `AudioContext`.
- The low-pass filter makes sine pairs sound rounded rather than piercing.

**Negative / trade-offs**

- Sound character depends on each device's Web Audio implementation and output
  hardware; there is no single mastered waveform.
- The hook's cue effect is playback logic, not a polyphonic sequencer; if a phase
  and completion occur in the same skipped frame, only completion plays.
- Toggling the tone on during the final completed screen does not replay the
  completion chord (there is no semantic transition); the user can press Start
  again.

## Verification

- `src/audio/tone.test.ts` covers lazy creation, node graph parameters, envelopes,
  autoplay-safe resume, failure modes, disposal no-ops, and enable/disable.
- `tests/e2e/audio.spec.ts` checks silence before Start, exact scheduled notes
  for all 16 Box phases plus completion, no replay on pause/resume, switch
  gating, real Web Audio context creation, absence of audio assets, and graceful
  behaviour when `AudioContext` throws.
