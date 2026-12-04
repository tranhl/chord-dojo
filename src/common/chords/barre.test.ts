import { expect, test } from 'vitest';
import { BARRE_CHORDS, CHORDS, barreChords, chordLabel, chordOf } from './chords.ts';
import type { BarrePosition, Category } from './chords.types.ts';

const at = (shape: BarrePosition['shape'], category: Category, fret: number) => chordOf(`barre-${shape}-${category}-${fret}`);
const names = (shape: BarrePosition['shape'], category: Category) =>
  Array.from({ length: 12 }, (_, i) => at(shape, category, i + 1).name).join(' ');

test('the E and A shapes in six qualities, frets 1 to 12: 144 barre chords, each found by its id', () => {
  expect(BARRE_CHORDS).toHaveLength(144);
  const ids = new Set([...CHORDS, ...BARRE_CHORDS].map((c) => c.id));
  expect(ids.size, 'ids are unique, open and barre together').toBe(CHORDS.length + 144);
  for (const chord of BARRE_CHORDS) expect(chordOf(chord.id)).toBe(chord);
  for (const chord of CHORDS) expect(chord.position, chord.name).toBeNull();
});

test('a barre chord is named after the note under the index finger on its root string', () => {
  expect(at('E', 'major', 1).name).toBe('F');
  expect(at('A', 'major', 1).name).toBe('B♭');
  expect(at('E', 'minor', 4).name).toBe('G♯m');
  expect(names('E', 'major')).toBe('F F♯ G A♭ A B♭ B C C♯ D E♭ E');
  expect(names('E', 'minor')).toBe('Fm F♯m Gm G♯m Am B♭m Bm Cm C♯m Dm E♭m Em');
  expect(names('A', 'dom7')).toBe('B♭7 B7 C7 C♯7 D7 E♭7 E7 F7 F♯7 G7 A♭7 A7');
  expect(names('A', 'min7')).toBe('B♭m7 Bm7 Cm7 C♯m7 Dm7 E♭m7 Em7 Fm7 F♯m7 Gm7 G♯m7 Am7');
  expect(at('A', 'maj7', 3).name).toBe('Cmaj7');
  expect(at('E', 'sus', 5).name).toBe('Asus4');
});

test('the shape is moved up the neck: frets from the barre, the A shape without its low E', () => {
  expect(at('E', 'major', 3).frets).toEqual([3, 5, 5, 4, 3, 3]);
  expect(at('A', 'minor', 5).frets).toEqual([-1, 5, 7, 7, 6, 5]);
  expect(at('E', 'major', 3).position).toEqual({ shape: 'E', fret: 3 });
  // The index finger lies across the barre's fret, from the root's string to the high e.
  for (const { id, barre, position } of BARRE_CHORDS) {
    if (!position) throw new Error(`${id} has no position`);
    expect(barre, id).toEqual({ finger: 1, fret: position.fret, from: position.shape === 'E' ? 0 : 1, to: 5 });
  }
});

test('a barre chord is labelled with where it is played, so it is not taken for the open chord', () => {
  expect(chordLabel(chordOf('G'))).toBe('G');
  expect(chordLabel(at('E', 'major', 3))).toBe('G (E shape, fret 3)');
  expect(chordLabel(at('A', 'major', 10))).toBe('G (A shape, fret 10)');
});

test('a selection picks every chord of its shapes and qualities between its frets', () => {
  const picked = barreChords({ shapes: ['E'], qualities: ['major', 'minor'], from: 1, to: 7 });
  expect(picked.map(chordLabel).slice(0, 3)).toEqual(['F (E shape, fret 1)', 'F♯ (E shape, fret 2)', 'G (E shape, fret 3)']);
  expect(picked).toHaveLength(14);
  expect(picked.every((c) => c.position?.shape === 'E' && c.position.fret <= 7 && ['major', 'minor'].includes(c.category))).toBe(true);
  expect(barreChords({ shapes: ['E', 'A'], qualities: ['dom7'], from: 12, to: 12 }).map((c) => c.id)).toEqual(['barre-E-dom7-12', 'barre-A-dom7-12']);
  expect(barreChords({ shapes: [], qualities: ['major'], from: 1, to: 12 })).toEqual([]);
});
