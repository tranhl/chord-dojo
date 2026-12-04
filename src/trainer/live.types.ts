/** What the microphone hears right now (see live.svelte.ts). */

/** How the sound compares with the chord on screen ('' before the first reading). */
export type ReadingKind = '' | 'idle' | 'good' | 'warn' | 'bad';

/**
 * 'none' before the first reading, 'paused' (audio waits for a click), 'test', 'listening',
 * 'heard', 'buzz', 'right', 'missing', 'extra', 'stray', 'other', 'unclear'.
 */
export type ReadingVerdict =
  | 'none'
  | 'paused'
  | 'test'
  | 'listening'
  | 'heard'
  | 'buzz'
  | 'right'
  | 'missing'
  | 'extra'
  | 'stray'
  | 'other'
  | 'unclear';

/** What the stage says: `strings` (indices) with 'missing' and 'extra', `notes` (MIDI) with 'stray'. */
export interface Reading {
  kind: ReadingKind;
  verdict: ReadingVerdict;
  strings?: number[];
  notes?: number[];
}
