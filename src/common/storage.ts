/**
 * localStorage keys. The app was called Open Chord Trainer before it became Chord Dojo;
 * data saved under the old names moves over the first time this module loads.
 */
export const PREFIX = 'chord-dojo:';
const LEGACY_PREFIX = 'open-chord-trainer:';

export const storageKey = (name: string) => `${PREFIX}${name}`;

/** Moves data saved under the old names to the new ones, unless there is newer data there already. */
export function migrateLegacyKeys() {
  try {
    for (const name of ['settings:v1', 'runs:v1', 'chords:v1']) {
      const old = localStorage.getItem(LEGACY_PREFIX + name);
      if (old === null) continue;
      if (localStorage.getItem(storageKey(name)) === null) localStorage.setItem(storageKey(name), old);
      localStorage.removeItem(LEGACY_PREFIX + name);
    }
  } catch {
    // Storage unavailable (private mode, quota): nothing to move.
  }
}

migrateLegacyKeys();
