/**
 * The chord library: the open chords, and the barre chords made from the shapes in barre.ts.
 *
 * Strings run from low E (index 0) to high e (index 5).
 * Frets:   -1 = muted, 0 = open, n = fretted at n.
 * Fingers:  0 = none, 1 = index … 4 = pinky.
 */
import { BARRE_FRET_MAX, BARRE_FRET_MIN, BARRE_QUALITIES, BARRE_SHAPE_IDS, BARRE_SHAPES } from './barre.ts';
import type { Barre, BarrePosition, BarreShape, Category, Chord } from './chords.types.ts';
import type { BarreSelection } from './barre.types.ts';

export const STRING_MIDI = [40, 45, 50, 55, 59, 64]; // E2 A2 D3 G3 B3 E4
export const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e'];
export const PITCH_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'major', label: 'Major' },
  { id: 'minor', label: 'Minor' },
  { id: 'dom7', label: 'Dominant 7' },
  { id: 'min7', label: 'Minor 7' },
  { id: 'maj7', label: 'Major 7' },
  { id: 'sus', label: 'Sus & add9' },
];

const DEFINITIONS: [name: string, category: Category, frets: string, fingers: string][] = [
  ['C', 'major', 'x32010', 'x32010'],
  ['D', 'major', 'xx0232', 'xx0132'],
  ['E', 'major', '022100', '023100'],
  ['F', 'major', 'xx3211', 'xx3211'],
  ['G', 'major', '320003', '210003'],
  ['A', 'major', 'x02220', 'x01230'],

  ['Am', 'minor', 'x02210', 'x02310'],
  ['Dm', 'minor', 'xx0231', 'xx0231'],
  ['Em', 'minor', '022000', '023000'],

  ['A7', 'dom7', 'x02020', 'x02030'],
  ['B7', 'dom7', 'x21202', 'x21304'],
  ['C7', 'dom7', 'x32310', 'x32410'],
  ['D7', 'dom7', 'xx0212', 'xx0213'],
  ['E7', 'dom7', '020100', '020100'],
  ['G7', 'dom7', '320001', '320001'],

  ['Am7', 'min7', 'x02010', 'x02010'],
  ['Dm7', 'min7', 'xx0211', 'xx0211'],
  ['Em7', 'min7', '020000', '020000'],

  ['Cmaj7', 'maj7', 'x32000', 'x32000'],
  ['Dmaj7', 'maj7', 'xx0222', 'xx0123'],
  ['Emaj7', 'maj7', '021100', '031200'],
  ['Fmaj7', 'maj7', 'xx3210', 'xx3210'],
  ['Gmaj7', 'maj7', '320002', '320001'],
  ['Amaj7', 'maj7', 'x02120', 'x02130'],

  ['Asus2', 'sus', 'x02200', 'x01200'],
  ['Asus4', 'sus', 'x02230', 'x01230'],
  ['Dsus2', 'sus', 'xx0230', 'xx0130'],
  ['Dsus4', 'sus', 'xx0233', 'xx0134'],
  ['Esus4', 'sus', '022200', '023400'],
  ['Cadd9', 'sus', 'x32033', 'x21034'],
];

const NOTE_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function parseShape(shape: string, mutedValue: number): number[] {
  return [...shape].map((ch) => (ch === 'x' ? mutedValue : Number(ch)));
}

function rootPitchClass(name: string): number {
  const match = /^([A-G])([#b]?)/.exec(name);
  if (!match) throw new Error(`Not a chord name: ${name}`);
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
  return (NOTE_PC[match[1]] + accidental + 12) % 12;
}

/** One finger holding the same fret on several strings is drawn as a barre. */
function findBarre(frets: number[], fingers: number[]): Barre | null {
  const groups = new Map<string, number[]>();
  frets.forEach((fret, string) => {
    if (fret <= 0 || fingers[string] <= 0) return;
    const key = `${fingers[string]}:${fret}`;
    const group = groups.get(key) ?? [];
    group.push(string);
    groups.set(key, group);
  });
  for (const [key, strings] of groups) {
    if (strings.length < 2) continue;
    const [finger, fret] = key.split(':').map(Number);
    return { finger, fret, from: Math.min(...strings), to: Math.max(...strings) };
  }
  return null;
}

/** A chord, with its barre and notes worked out from its frets and fingers. */
function makeChord(chord: Omit<Chord, 'barre' | 'notes'>): Chord {
  const { frets, fingers } = chord;
  return {
    ...chord,
    barre: findBarre(frets, fingers),
    notes: frets.flatMap((fret, string) => (fret < 0 ? [] : [STRING_MIDI[string] + fret])),
  };
}

/** The open chords: the Chords card, the presets and the Rhythm view pick from these. */
export const CHORDS: Chord[] = DEFINITIONS.map(([name, category, shape, fingering]) =>
  makeChord({
    id: name,
    name,
    category,
    frets: parseShape(shape, -1),
    fingers: parseShape(fingering, 0),
    position: null,
    rootPc: rootPitchClass(name),
  }),
);

/** A barre chord's id. It never changes: history and settings keep it. */
const barreId = (shape: BarreShape, category: Category, fret: number) => `barre-${shape}-${category}-${fret}`;

/** The barre chord of this shape and quality with the barre at `fret`. */
function barreChord(shape: BarreShape, category: Category, fret: number): Chord {
  const { rootString, voicings } = BARRE_SHAPES[shape];
  const { frets, fingers } = voicings[category];
  // The root is named from where it is played: rootPitchClass reads only plain ASCII names.
  const rootPc = (STRING_MIDI[rootString] + fret) % 12;
  const { roots, suffix } = BARRE_QUALITIES[category];
  return makeChord({
    id: barreId(shape, category, fret),
    name: `${roots[rootPc]}${suffix}`,
    category,
    frets: frets.map((f) => (f < 0 ? -1 : f + fret)),
    fingers,
    position: { shape, fret },
    rootPc,
  });
}

const BARRE_FRETS = Array.from({ length: BARRE_FRET_MAX - BARRE_FRET_MIN + 1 }, (_, i) => BARRE_FRET_MIN + i);

/** Every barre chord: each shape, then each quality, up the neck. */
export const BARRE_CHORDS: Chord[] = BARRE_SHAPE_IDS.flatMap((shape) =>
  CATEGORIES.flatMap(({ id }) => BARRE_FRETS.map((fret) => barreChord(shape, id, fret))),
);

/** Every chord, open and barre, by id. */
export const CHORD_MAP = new Map<string, Chord>([...CHORDS, ...BARRE_CHORDS].map((chord) => [chord.id, chord]));

/** The chord with this id, which must be one of the library's. */
export function chordOf(id: string): Chord {
  const chord = CHORD_MAP.get(id);
  if (!chord) throw new Error(`Unknown chord: ${id}`);
  return chord;
}

/** The library's barre chord of this shape and quality with the barre at `fret` (BARRE_FRET_MIN to BARRE_FRET_MAX). */
export const barreChordAt = (shape: BarreShape, category: Category, fret: number): Chord => chordOf(barreId(shape, category, fret));

/** Where a barre chord is played: "E shape · fret 3". */
export const positionText = ({ shape, fret }: BarrePosition) => `${shape} shape · fret ${fret}`;

/**
 * The chord's name wherever it is named apart from its chart: "G", or "G (E shape, fret 3)"
 * for a barre chord, so that it can't be taken for the open chord of the same name.
 */
export function chordLabel(chord: Chord): string {
  return chord.position ? `${chord.name} (${chord.position.shape} shape, fret ${chord.position.fret})` : chord.name;
}

/** The barre chords a selection picks, in the library's order. */
export function barreChords({ shapes, qualities, from, to }: BarreSelection): Chord[] {
  return BARRE_CHORDS.filter(
    ({ category, position }) => position && shapes.includes(position.shape) && qualities.includes(category) && position.fret >= from && position.fret <= to,
  );
}
