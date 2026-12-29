/** Local-only comfort preferences. No accounts, no network, no tracking. */

export const PREFERENCE_KEYS = {
  reducedMotion: 'reset-breathing:reduced-motion',
  tone: 'reset-breathing:tone',
  comfortNoteDismissed: 'reset-breathing:comfort-note-dismissed',
} as const;

export type PreferenceKey = (typeof PREFERENCE_KEYS)[keyof typeof PREFERENCE_KEYS];

function safeStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readBooleanPreference(key: PreferenceKey, fallback: boolean): boolean {
  const storage = safeStorage();
  if (storage === null) {
    return fallback;
  }
  try {
    const stored = storage.getItem(key);
    if (stored === 'true') {
      return true;
    }
    if (stored === 'false') {
      return false;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function writeBooleanPreference(key: PreferenceKey, value: boolean): void {
  const storage = safeStorage();
  if (storage === null) {
    return;
  }
  try {
    storage.setItem(key, value ? 'true' : 'false');
  } catch {
    // Private mode or full storage — preferences simply won't persist.
  }
}

/** Respects the operating system's reduce-motion hint as the initial default. */
export function getSystemReducedMotion(): boolean {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
