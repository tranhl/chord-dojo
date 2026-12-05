/** The neck diagram's types (see ScaleNeck.svelte). */
import type { Place } from './scale.types.ts';

/**
 * A note on the neck, `label` on it. Its kind: the root, another note of the scale, one out
 * of reach ('dim'), one a finger stretches for, where a note would be ('ghost'), one played,
 * or a wrong one. `ring` marks the note to play next.
 */
export interface NeckDot extends Place {
  label: string;
  kind: 'root' | 'note' | 'dim' | 'stretch' | 'ghost' | 'done' | 'wrong';
  ring?: boolean;
}

/** A stretch of frets named above the neck, frets `lo` to `hi`, in lane 1 or 2. */
export interface NeckBand {
  label: string;
  lo: number;
  hi: number;
  lane: 1 | 2;
  kind: 'on' | 'done' | 'known' | 'later';
}
