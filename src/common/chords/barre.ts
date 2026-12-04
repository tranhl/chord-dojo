/**
 * Barre chords: the open E and A chords of each quality, moved up the neck with the index
 * finger laid across a fret in place of the nut. The E shape has its root on the low E string,
 * the A shape on the A string (its low E is muted). This module is the shapes as data, and how
 * their chords are named; chords.ts builds the chords from it.
 */
import type { BarreShape, Category } from './chords.types.ts';
import type { BarreQuality, ShapeDefinition } from './barre.types.ts';

/** The frets the barre can lie across: 1 up to 12, where the open chord comes round an octave up. */
export const BARRE_FRET_MIN = 1;
export const BARRE_FRET_MAX = 12;

/** Each shape in each quality, from the index finger's fret, with its fingering. */
export const BARRE_SHAPES: Record<BarreShape, ShapeDefinition> = {
  E: {
    rootString: 0,
    voicings: {
      major: { frets: [0, 2, 2, 1, 0, 0], fingers: [1, 3, 4, 2, 1, 1] },
      minor: { frets: [0, 2, 2, 0, 0, 0], fingers: [1, 3, 4, 1, 1, 1] },
      dom7: { frets: [0, 2, 0, 1, 0, 0], fingers: [1, 3, 1, 2, 1, 1] },
      min7: { frets: [0, 2, 0, 0, 0, 0], fingers: [1, 3, 1, 1, 1, 1] },
      maj7: { frets: [0, 2, 1, 1, 0, 0], fingers: [1, 4, 2, 3, 1, 1] },
      sus: { frets: [0, 2, 2, 2, 0, 0], fingers: [1, 2, 3, 4, 1, 1] },
    },
  },
  A: {
    rootString: 1,
    voicings: {
      major: { frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 1, 2, 3, 4, 1] },
      minor: { frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 1, 3, 4, 2, 1] },
      dom7: { frets: [-1, 0, 2, 0, 2, 0], fingers: [0, 1, 3, 1, 4, 1] },
      min7: { frets: [-1, 0, 2, 0, 1, 0], fingers: [0, 1, 3, 1, 2, 1] },
      maj7: { frets: [-1, 0, 2, 1, 2, 0], fingers: [0, 1, 3, 2, 4, 1] },
      sus: { frets: [-1, 0, 2, 2, 3, 0], fingers: [0, 1, 2, 3, 4, 1] },
    },
  },
};

export const BARRE_SHAPE_IDS: readonly BarreShape[] = ['E', 'A'];

/** Roots as major chords are usually named: A♭ and E♭ rather than G♯ and D♯. */
const MAJOR_ROOTS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
/** Minor chords name the same root G♯ (the relative minor of B). */
const MINOR_ROOTS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];

/** How each quality's chords are named. The barre 'sus' chord is sus4. */
export const BARRE_QUALITIES: Record<Category, BarreQuality> = {
  major: { label: 'Major', suffix: '', roots: MAJOR_ROOTS },
  minor: { label: 'Minor', suffix: 'm', roots: MINOR_ROOTS },
  dom7: { label: '7', suffix: '7', roots: MAJOR_ROOTS },
  min7: { label: 'm7', suffix: 'm7', roots: MINOR_ROOTS },
  maj7: { label: 'maj7', suffix: 'maj7', roots: MAJOR_ROOTS },
  sus: { label: 'sus4', suffix: 'sus4', roots: MAJOR_ROOTS },
};
