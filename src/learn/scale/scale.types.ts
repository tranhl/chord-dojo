/** The major scale path's types (see scale.ts). */

/** A place on the neck: a string (0 is the low E, 5 the high e) and a fret. */
export interface Place {
  string: number;
  fret: number;
}

/** A note to play, where it is played: its place and its MIDI number. */
export interface Note extends Place {
  midi: number;
}

export type BoxNumber = 1 | 2 | 3 | 4 | 5;

/**
 * A box: the notes of the scale one hand reaches, with the index finger on `index` and
 * one finger per fret from there. `frets` are the frets each string plays, low E first.
 */
export interface Box {
  number: BoxNumber;
  index: number;
  frets: number[][];
}

/** A key, as its name is spelled, and its pitch class (0 is C). */
export interface Key {
  name: string;
  pc: number;
}

/**
 * A note heard against the one wanted next: right; the note just played, again (still
 * ringing, or picked twice); or wrong, with what it was and which way to go.
 */
export type Verdict = { kind: 'right' } | { kind: 'again' } | { kind: 'wrong'; message: string };
