/** The tuner's types (see tuner.ts and tuner.svelte.ts). Strings are indices, low E = 0. */

/** The nearest note to a frequency (see noteOf): `cents` −50…+50. */
export interface Note {
  midi: number;
  name: string;
  octave: number;
  cents: number;
}

/** What the tuner shows when it hears nothing: the string chosen (or null for the nearest), and the strings tuned. */
export interface Unheard {
  heard: false;
  target: number | null;
  tuned: Set<number>;
}

/** What the tuner shows of a note heard: its pitch, the string it is tuned against, how far off, and the strings tuned. */
export interface Heard {
  heard: true;
  hz: number;
  note: Note;
  target: number;
  targetHz: number;
  cents: number;
  inTune: boolean;
  tuned: Set<number>;
}

/** A Tuner reading (see Tuner.update). */
export type Reading = Unheard | Heard;

/** The string being held in (or out of) tune, and since when (seconds; null while it isn't). */
export interface Timing {
  target: number;
  inSince: number | null;
  offSince: number | null;
}

/** The Tuner view's level meter: its width (0–100), and whether the sound is past the noise gate. */
export interface TunerLevel {
  percent: number;
  loud: boolean;
}
