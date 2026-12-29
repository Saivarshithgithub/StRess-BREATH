import { describe, expect, it, vi } from 'vitest';
import {
  PREFERENCE_KEYS,
  getSystemReducedMotion,
  readBooleanPreference,
  writeBooleanPreference,
} from './preferences';

describe('preferences', () => {
  it('returns the fallback when nothing (or garbage) is stored', () => {
    expect(readBooleanPreference(PREFERENCE_KEYS.tone, true)).toBe(true);
    expect(readBooleanPreference(PREFERENCE_KEYS.tone, false)).toBe(false);

    window.localStorage.setItem(PREFERENCE_KEYS.tone, 'maybe');
    expect(readBooleanPreference(PREFERENCE_KEYS.tone, true)).toBe(true);
    expect(readBooleanPreference(PREFERENCE_KEYS.tone, false)).toBe(false);
  });

  it('round-trips true and false', () => {
    writeBooleanPreference(PREFERENCE_KEYS.reducedMotion, true);
    expect(window.localStorage.getItem(PREFERENCE_KEYS.reducedMotion)).toBe('true');
    expect(readBooleanPreference(PREFERENCE_KEYS.reducedMotion, false)).toBe(true);

    writeBooleanPreference(PREFERENCE_KEYS.reducedMotion, false);
    expect(window.localStorage.getItem(PREFERENCE_KEYS.reducedMotion)).toBe('false');
    expect(readBooleanPreference(PREFERENCE_KEYS.reducedMotion, true)).toBe(false);
  });

  it('fails soft when storage access throws', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(readBooleanPreference(PREFERENCE_KEYS.tone, true)).toBe(true);
    spy.mockRestore();

    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => writeBooleanPreference(PREFERENCE_KEYS.tone, false)).not.toThrow();
    setSpy.mockRestore();
  });

  it('reads the OS reduce-motion hint as the default', () => {
    const original = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    expect(getSystemReducedMotion()).toBe(true);

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: original,
    });
  });

  it('treats a missing matchMedia as motion allowed', () => {
    const original = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: undefined,
    });
    expect(getSystemReducedMotion()).toBe(false);
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: original,
    });
  });
});
