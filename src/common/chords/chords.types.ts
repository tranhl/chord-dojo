/** The chord library's types (see chords.ts). */

export type Category = 'major' | 'minor' | 'dom7' | 'min7' | 'maj7' | 'sus';

/** One finger holding the same fret on several strings. */
export interface Barre {
  finger: number;
  fret: number;
  from: number;
  to: number;
}

/** A chord of the library. Strings run from low E (0) to high e (5). */
export interface Chord {
  id: string;
  name: string;
  category: Category;
  /** As written: 'x32010', low E first. */
  shape: string;
  /** Each string's fret: -1 muted, 0 open. */
  frets: number[];
  /** Each string's finger: 0 none, 1 index … 4 pinky. */
  fingers: number[];
  barre: Barre | null;
  /** The root's pitch class (C = 0). */
  rootPc: number;
  /** The MIDI notes it sounds, low string first. */
  notes: number[];
}
