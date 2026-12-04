/**
 * The E shape, the first barre chord the Learn path teaches: the open E chord, moved up the
 * neck with the index finger laid across a fret in place of the nut. At each fret it is the
 * major chord named after the note under the index finger on the low E string.
 */
import { CHORDS, STRING_MIDI } from '../../../common/chords/chords.ts';
import { buildTemplates, checkVoicing, NOTE_LOW, rankChords } from '../../../common/audio/chroma.ts';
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

/** Whether ranking `a` comes before `b`: the first entry that differs decides, lower first. */
function before(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

/**
 * Which E shape is ringing, or null if none is.
 *
 * The chord must match as well as judging asks (see judgeChroma), and more than one fret can:
 * the open E and the shape at fret 12 make the same notes an octave apart, and an open G
 * matches the shape at fret 3. The strings tell them apart. The fret heard is the one with
 * the fewest notes out of place (a stray note, or a string that shouldn't ring), then the
 * fewest strings missing, then the loudest quietest string (the open E's low E and B are
 * missing from the shape at fret 12, however leniently strings are checked). `placed` says
 * nothing was out of place: it really is the E shape at that fret. A string that doesn't
 * ring (`missing`, string indices) doesn't stop it counting: a barre takes practice to ring
 * clean.
 */
export function hearEShape(chroma: Float64Array, notes: Float64Array, level: Strictness): ShapeHeard | null {
  const ranked = rankChords(chroma, E_SHAPE_TEMPLATES);
  const floor = Math.max(level.minScore, ranked[0].score - level.margin);
  let loudest = 0;
  for (const v of notes) if (v > loudest) loudest = v;
  let heard: (ShapeHeard & { rank: number[] }) | null = null;
  for (const { id, score } of ranked) {
    if (score < floor) break;
    const template = BY_ID.get(id);
    if (!template) continue;
    const { fret, voicing } = template;
    if (fret === undefined || !voicing) continue; // an open chord
    const { missing, extra, stray } = checkVoicing(notes, voicing, level);
    const weakest = Math.min(...voicing.sounding.map(({ midi }) => notes[midi - NOTE_LOW] ?? 0)) / (loudest || 1);
    const rank = [extra.length + stray.length, missing.length, -weakest];
    if (!heard || before(rank, heard.rank)) heard = { fret, placed: rank[0] === 0, missing, score, rank };
  }
  if (!heard) return null;
  const { fret, placed, missing, score } = heard;
  return { fret, placed, missing, score };
}

/** The open chord heard, when it matches well enough to name. */
export function bestOpenChord(chroma: Float64Array, minScore: number): Ranked | null {
  const best = rankChords(chroma, E_SHAPE_TEMPLATES).find(({ id }) => BY_ID.get(id)?.fret === undefined);
  return best && best.score >= minScore ? best : null;
}
