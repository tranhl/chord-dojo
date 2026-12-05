/** Lesson 2's types (see two-shapes.ts and two-shapes.svelte.ts). */
import type { BarreShape, Category, Chord } from '../../../common/chords/chords.types.ts';

/** The four qualities the lesson's shapes come in. */
export type ShapeQuality = Extract<Category, 'major' | 'minor' | 'dom7' | 'min7'>;

/** One of the lesson's eight shapes: the E or A shape, in one quality. */
export interface LessonShape {
  id: string;
  shape: BarreShape;
  quality: ShapeQuality;
}

/** One of the eight, heard with the barre at `fret`: the chord whose root (pitch class) is there. */
export interface PlayedShape extends LessonShape {
  fret: number;
  rootPc: number;
}

/** A voicing the sound fits: the library's chord, and its strings that don't ring (indices). */
export interface Fit {
  chord: Chord;
  missing: number[];
}

/**
 * A chord heard (see hearChord): whether nothing was out of place, and the voicings the sound
 * fits, best first. More than one when the strings can't tell them apart.
 */
export interface ChordHeard {
  placed: boolean;
  fits: Fit[];
}

/** A string a quality moves from the major shape: its fret in the major shape, above the barre. */
export interface Moved {
  string: number;
  from: number;
}
