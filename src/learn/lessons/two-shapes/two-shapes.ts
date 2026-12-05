/**
 * Lesson 2, the two shapes: the E shape, its root on the low E string, and the A shape, its
 * root on the A string, each as a major, minor, 7 and m7 chord. From the major shape, minor
 * lowers the 3rd a fret, and 7 lowers a root to the ♭7: a finger or two moves. The lesson hears
 * which of the eight is played, with the barre at any fret, and is done once all eight are.
 */
import { BARRE_SHAPE_IDS, BARRE_SHAPES } from '../../../common/chords/barre.ts';
import { CHORD_MAP, chordOf, STRING_MIDI } from '../../../common/chords/chords.ts';
import { buildTemplates, describeStrings, hearVoicing } from '../../../common/audio/chroma.ts';
import { storageKey } from '../../../common/storage.ts';
import type { Strictness } from '../../../common/audio/chroma.types.ts';
import type { BarreShape, Chord } from '../../../common/chords/chords.types.ts';
import type { ChordHeard, Fit, LessonShape, Moved, PlayedShape, ShapeQuality } from './two-shapes.types.ts';

export const SHAPE_QUALITIES: readonly ShapeQuality[] = ['major', 'minor', 'dom7', 'min7'];

/** The eight: the E shape's four, then the A shape's. */
export const LESSON_SHAPES: LessonShape[] = BARRE_SHAPE_IDS.flatMap((shape) =>
  SHAPE_QUALITIES.map((quality) => ({ id: `${shape}-${quality}`, shape, quality })),
);
const SHAPE_IDS = new Set(LESSON_SHAPES.map((s) => s.id));

const isShapeQuality = (category: string): category is ShapeQuality => SHAPE_QUALITIES.some((q) => q === category);

/** Every chord the app knows, open and barre: any can be heard, so each is heard as what it is. */
const TEMPLATES = buildTemplates([...CHORD_MAP.values()]);
const BY_ID = new Map(TEMPLATES.map((t) => [t.id, t]));

/** The chord heard, open or barre, where its strings say; null if none matches well enough (see hearVoicing). */
export function hearChord(chroma: Float64Array, notes: Float64Array, level: Strictness): ChordHeard | null {
  const heard = hearVoicing(chroma, notes, TEMPLATES, BY_ID, level);
  if (!heard) return null;
  const fits = [heard, ...heard.alike].map(({ id, missing }) => ({ chord: chordOf(id), missing }));
  return { placed: heard.placed, fits };
}

/** The strings whose notes tell a shape's four qualities apart: its 3rd, and the root its 7 lowers. */
function tellingStrings(shape: BarreShape): number[] {
  const frets = SHAPE_QUALITIES.map((q) => BARRE_SHAPES[shape].voicings[q].frets);
  return STRING_MIDI.flatMap((_, s) => (new Set(frets.map((f) => f[s])).size > 1 ? [s] : []));
}
export const TELLING_STRINGS: Record<BarreShape, number[]> = { E: tellingStrings('E'), A: tellingStrings('A') };

/** One of the eight, if the voicing is one: a barre chord in one of the four qualities, the strings that tell its quality ringing. */
function shapeOf({ chord, missing }: Fit): PlayedShape | null {
  const { position, category } = chord;
  if (!position || !isShapeQuality(category) || TELLING_STRINGS[position.shape].some((s) => missing.includes(s))) return null;
  return { id: `${position.shape}-${category}`, shape: position.shape, quality: category, fret: position.fret, rootPc: chord.rootPc };
}

/**
 * Which of the eight the sound fits, and where, nothing out of place (other strings may not ring
 * yet): one, or both shapes where they sound alike.
 */
export function shapesHeard(heard: ChordHeard | null): PlayedShape[] {
  if (!heard?.placed) return [];
  return heard.fits.flatMap((fit) => shapeOf(fit) ?? []);
}

const whereOf = ({ position }: Chord) => (position ? `${position.shape} shape, fret ${position.fret}` : 'open chord');

/**
 * What the listening bar says was heard: "Heard Gm · E shape, fret 3", and which strings don't
 * ring. Where the strings can't tell, every voicing it could be ("E shape, fret 8 or A shape, fret
 * 3"), or given `chosen`, the one of those it picks.
 */
export function describeHeard({ placed, fits }: ChordHeard, chosen: (fit: Fit) => boolean = () => false): string {
  const [best] = fits;
  if (!placed) return `Heard ${best.chord.name}`;
  const shown = fits.filter(chosen);
  const named = shown.length ? shown : fits;
  const { missing } = named[0];
  const quiet = missing.length ? ` · ${describeStrings(missing)} ${missing.length > 1 ? "aren't" : "isn't"} ringing` : '';
  return `Heard ${best.chord.name} · ${named.map((f) => whereOf(f.chord)).join(' or ')}${quiet}`;
}

const ROLES: Record<number, string> = { 0: 'R', 3: '♭3', 4: '3', 7: '5', 10: '♭7' };

/** The part each string plays in the chord, low E first: R (root), 3 or ♭3, 5, ♭7; '' for a muted string. */
export function rolesOf(chord: Chord): string[] {
  return chord.frets.map((fret, s) => (fret < 0 ? '' : (ROLES[(((STRING_MIDI[s] + fret - chord.rootPc) % 12) + 12) % 12] ?? '')));
}

/** The strings a quality moves from the major shape, and where each was. */
export function movedFromMajor(shape: BarreShape, quality: ShapeQuality): Moved[] {
  const major = BARRE_SHAPES[shape].voicings.major.frets;
  return BARRE_SHAPES[shape].voicings[quality].frets.flatMap((fret, string) => (fret === major[string] ? [] : [{ string, from: major[string] }]));
}

const KEY = storageKey('learn:two-shapes:v1');

/** The shapes this browser has heard played, by id, in the lesson's order. */
export function loadPlayed(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const played = typeof saved === 'object' && saved !== null && 'played' in saved && Array.isArray(saved.played) ? saved.played : [];
    return LESSON_SHAPES.filter((s) => played.includes(s.id)).map((s) => s.id);
  } catch {
    return []; // unreadable or unavailable: start afresh
  }
}

export function savePlayed(played: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ played: played.filter((id) => SHAPE_IDS.has(id)) }));
  } catch {
    // Storage full or unavailable: this visit keeps it.
  }
}
