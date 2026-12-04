import { expect, test } from 'vitest';
import { E_SHAPES, eShape, hearEShape, LOW_E_NOTES, shapeNoteNames } from './barre.ts';
import { chordOf } from '../../../common/chords/chords.ts';
import { STRICTNESS } from '../../../common/audio/chroma.ts';
import { heardOf, VARIANTS } from '../../../common/audio/testing/strums.ts';

test('the E shape at each fret is the major chord of the note under the index finger', () => {
  expect(E_SHAPES.map((s) => s.name).join(' ')).toBe('E F F♯ G A♭ A B♭ B C C♯ D E♭ E');
  expect(eShape(0).frets).toEqual([0, 2, 2, 1, 0, 0]);
  expect(eShape(3).frets).toEqual([3, 5, 5, 4, 3, 3]);
  expect(eShape(0).fingers, 'the open E, fingered 2 3 4').toEqual([0, 3, 4, 2, 0, 0]);
  expect(eShape(5).fingers).toEqual([1, 3, 4, 2, 1, 1]);
  expect(LOW_E_NOTES).toHaveLength(13);
});

test('the notes each string plays in the shape, spelled as the chord is', () => {
  expect(shapeNoteNames(0).join(' ')).toBe('E B E G♯ B E');
  expect(shapeNoteNames(3).join(' ')).toBe('G D G B D G');
  expect(shapeNoteNames(5).join(' ')).toBe('A E A C♯ E A');
  expect(shapeNoteNames(6).join(' '), 'in flats').toBe('B♭ F B♭ D F B♭');
});

test('the E shape is heard at the right fret, under every playing condition', () => {
  const wrong: string[] = [];
  for (const shape of E_SHAPES) {
    for (const { label, opts } of VARIANTS) {
      const heard = heardOf(shape.frets, opts);
      const result = hearEShape(heard.chroma, heard.notes, STRICTNESS.normal);
      if (result?.fret !== shape.fret || !result.placed) wrong.push(`fret ${shape.fret}, ${label}: ${JSON.stringify(result)}`);
    }
  }
  expect(wrong).toEqual([]);
});

test('the open E and the shape at fret 12 are told apart, at every strictness', () => {
  for (const [level, strictness] of Object.entries(STRICTNESS)) {
    for (const fret of [0, 12]) {
      const heard = heardOf(eShape(fret).frets, { seed: 1 });
      expect(hearEShape(heard.chroma, heard.notes, strictness)?.fret, `${level}, fret ${fret}`).toBe(fret);
    }
  }
});

test('an open G or C is not taken for the E shape, and a minor chord is not heard as one', () => {
  for (const id of ['G', 'C']) {
    const heard = heardOf(chordOf(id).frets, { seed: 1 });
    expect(hearEShape(heard.chroma, heard.notes, STRICTNESS.normal)?.placed ?? false, id).toBe(false);
  }
  for (const id of ['Em', 'Am', 'Dm']) {
    const heard = heardOf(chordOf(id).frets, { seed: 1 });
    expect(hearEShape(heard.chroma, heard.notes, STRICTNESS.normal), id).toBe(null);
  }
});

test('a barre with a string that does not ring still counts, and names the string', () => {
  // Fret 3 (G) with the A string muted under the barre: its D3 is the only one in the chord.
  const heard = heardOf(eShape(3).frets, { seed: 1, muted: [1] });
  const result = hearEShape(heard.chroma, heard.notes, STRICTNESS.normal);
  expect(result?.fret).toBe(3);
  expect(result?.placed).toBe(true);
  expect(result?.missing).toContain(1);
});
