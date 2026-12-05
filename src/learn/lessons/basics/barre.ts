/**
 * The E shape, the first barre chord the Learn path teaches: the open E chord, moved up the
 * neck with the index finger laid across a fret in place of the nut. At each fret it is the
 * major chord named after the note under the index finger on the low E string.
 */
import { CHORDS, STRING_MIDI } from '../../../common/chords/chords.ts';
import { buildTemplates, hearVoicing, rankChords } from '../../../common/audio/chroma.ts';
import type { Ranked, Strictness } from '../../../common/audio/chroma.types.ts';
import type { EShape, ShapeHeard, ShapeTemplate } from './barre.types.ts';

/** The shape, from the index finger's fret: low E to high e. */
export const E_SHAPE = [0, 2, 2, 1, 0, 0];
/** Its fingers with a barre: the index across every string. */
export const BARRE_FINGERS = [1, 3, 4, 2, 1, 1];
/** The open E played with fingers 2, 3 and 4, leaving the index free to become the barre. */
export const OPEN_FINGERS = [0, 3, 4, 2, 0, 0];
/** The strings that hold the root, the note the chord is named after: the low E, D and high e. */
export const ROOT_STRINGS = [0, 2, 5];
/** The highest fret the lessons go to: E again, an octave up. */
export const TOP_FRET = 12;
/** The note at each fret of the low E string, 0 to 12, as its major chord is usually named. */
export const LOW_E_NOTES = ['E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B', 'C', 'C♯', 'D', 'E♭', 'E'];

const SHARPS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLATS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

/**
 * The note each string plays in the shape at `fret`, low E to high e: in flats for the chords
 * named with one, else in sharps. (C♯'s third, E♯, comes out as F.)
 */
export function shapeNoteNames(fret: number): string[] {
  const names = LOW_E_NOTES[fret].includes('♭') ? FLATS : SHARPS;
  return eShape(fret).notes.map((midi) => names[midi % 12]);
}

/** The E shape with the index finger at `fret` (0: the open E). */
export function eShape(fret: number): EShape {
  const frets = E_SHAPE.map((d) => d + fret);
  return {
    id: `E shape at ${fret}`,
    name: LOW_E_NOTES[fret],
    fret,
    frets,
    fingers: fret === 0 ? OPEN_FINGERS : BARRE_FINGERS,
    notes: frets.map((f, s) => STRING_MIDI[s] + f),
  };
}

export const E_SHAPES = Array.from({ length: TOP_FRET + 1 }, (_, fret) => eShape(fret));

/**
 * What the shape is heard against: itself at every fret, and the open chords that aren't
 * major, so that Em or A7 is heard as what it is rather than as the nearest E shape. (The
 * shape makes every major chord already; an open A or D voiced nearly the same would only
 * crowd it out.)
 */
const SHAPE_TEMPLATES = buildTemplates(E_SHAPES).map((t, fret) => ({ ...t, fret }));
export const E_SHAPE_TEMPLATES: ShapeTemplate[] = [...SHAPE_TEMPLATES, ...buildTemplates(CHORDS.filter((c) => c.category !== 'major'))];
const BY_ID = new Map(E_SHAPE_TEMPLATES.map((t) => [t.id, t]));
/** The E shape's own templates, by id: the voicings it can be heard as. */
const SHAPES_BY_ID = new Map(SHAPE_TEMPLATES.map((t) => [t.id, t]));

/**
 * Which E shape is ringing, or null if none is (see hearVoicing). The open E and the shape at
 * fret 12 make the same notes an octave apart, and an open G matches the shape at fret 3: the
 * strings tell them apart. `placed` says it really is the E shape at that fret.
 */
export function hearEShape(chroma: Float64Array, notes: Float64Array, level: Strictness): ShapeHeard | null {
  const heard = hearVoicing(chroma, notes, E_SHAPE_TEMPLATES, SHAPES_BY_ID, level);
  const fret = heard ? SHAPES_BY_ID.get(heard.id)?.fret : undefined;
  if (!heard || fret === undefined) return null;
  const { placed, missing, score } = heard;
  return { fret, placed, missing, score };
}

/** The open chord heard, when it matches well enough to name. */
export function bestOpenChord(chroma: Float64Array, minScore: number): Ranked | null {
  const best = rankChords(chroma, E_SHAPE_TEMPLATES).find(({ id }) => BY_ID.get(id)?.fret === undefined);
  return best && best.score >= minScore ? best : null;
}
