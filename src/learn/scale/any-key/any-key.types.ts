/** Any key's types (see any-key.svelte.ts). */
import type { BoxNumber, Key } from '../scale.types.ts';

/** Which keys come up (the seven with no sharp or flat in the name, or all twelve) and which boxes (1 and 2, or all five). */
export interface AnyKeyOptions {
  keys: 'naturals' | 'all';
  boxes: 'two' | 'all';
}

/** A box to find, in a key. */
export interface Ask {
  key: Key;
  box: BoxNumber;
}

/** What this browser keeps: the options, and the fastest round (seconds). */
export interface Saved {
  options: AnyKeyOptions;
  best: number | null;
}
