/** The E shape's types (see barre.ts). Strings are indices, low E = 0. */
import type { Template } from '../../../common/audio/chroma.types.ts';

/** The E shape with the index finger at `fret`, named for its major chord. */
export interface EShape {
  id: string;
  name: string;
  fret: number;
  /** Each string's fret, low E first. */
  frets: number[];
  /** Each string's finger: 0 none, 1 index … 4 pinky. */
  fingers: number[];
  /** The MIDI notes it sounds, low string first. */
  notes: number[];
}

/** A template the shape is heard against: the E shape's carry their fret; the open chords' don't. */
export interface ShapeTemplate extends Template {
  fret?: number;
}

/**
 * The E shape heard (see hearEShape): at which fret, whether nothing was out of place, the
 * strings that don't ring (indices), and how well the chord matched (0–1).
 */
export interface ShapeHeard {
  fret: number;
  placed: boolean;
  missing: number[];
  score: number;
}
