/**
 * Open-chord library.
 *
 * Strings run from low E (index 0) to high e (index 5).
 * Frets:   -1 = muted, 0 = open, n = fretted at n.
 * Fingers:  0 = none, 1 = index … 4 = pinky.
 */

export const STRING_MIDI = [40, 45, 50, 55, 59, 64]; // E2 A2 D3 G3 B3 E4
export const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e'];
export const PITCH_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export const CATEGORIES = [
  { id: 'major', label: 'Major' },
  { id: 'minor', label: 'Minor' },
  { id: 'dom7', label: 'Dominant 7' },
  { id: 'min7', label: 'Minor 7' },
  { id: 'maj7', label: 'Major 7' },
  { id: 'sus', label: 'Sus & add9' },
];

// [name, category, frets, fingers]
const DEFINITIONS = [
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

const NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function parseShape(shape, mutedValue) {
  return [...shape].map((ch) => (ch === 'x' ? mutedValue : Number(ch)));
}

function rootPitchClass(name) {
  const match = /^([A-G])([#b]?)/.exec(name);
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
  return (NOTE_PC[match[1]] + accidental + 12) % 12;
}

/** One finger holding the same fret on several strings is drawn as a barre. */
function findBarre(frets, fingers) {
  const groups = new Map();
  frets.forEach((fret, string) => {
    if (fret <= 0 || fingers[string] <= 0) return;
    const key = `${fingers[string]}:${fret}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(string);
  });
  for (const [key, strings] of groups) {
    if (strings.length < 2) continue;
    const [finger, fret] = key.split(':').map(Number);
    return { finger, fret, from: Math.min(...strings), to: Math.max(...strings) };
  }
  return null;
}

export const CHORDS = DEFINITIONS.map(([name, category, shape, fingering]) => {
  const frets = parseShape(shape, -1);
  const fingers = parseShape(fingering, 0);
  return {
    id: name,
    name,
    category,
    shape,
    frets,
    fingers,
    barre: findBarre(frets, fingers),
    rootPc: rootPitchClass(name),
    notes: frets.flatMap((fret, string) => (fret < 0 ? [] : [STRING_MIDI[string] + fret])),
  };
});

export const CHORD_MAP = new Map(CHORDS.map((chord) => [chord.id, chord]));

export const PRESETS = [
  { id: 'beginner', label: 'Beginner 8', chords: ['C', 'G', 'D', 'Em', 'Am', 'A', 'E', 'Dm'] },
  { id: 'caged', label: 'CAGED', chords: ['C', 'A', 'G', 'E', 'D'] },
  { id: 'pop', label: 'G · C · D · Em', chords: ['G', 'C', 'D', 'Em'] },
  { id: 'blues', label: '7ths', chords: CHORDS.filter((c) => c.category === 'dom7').map((c) => c.id) },
  { id: 'all', label: 'All', chords: CHORDS.map((c) => c.id) },
];
