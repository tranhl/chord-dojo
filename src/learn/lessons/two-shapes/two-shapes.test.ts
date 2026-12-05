import { expect, test } from 'vitest';
import { describeHeard, hearChord, LESSON_SHAPES, movedFromMajor, rolesOf, shapesHeard, TELLING_STRINGS } from './two-shapes.ts';
import { BARRE_FRET_MAX, BARRE_FRET_MIN } from '../../../common/chords/barre.ts';
import { barreChordAt, chordOf } from '../../../common/chords/chords.ts';
import { STRICTNESS } from '../../../common/audio/chroma.ts';
import { heardOf, VARIANTS } from '../../../common/audio/testing/strums.ts';
import type { StrumOptions } from '../../../common/audio/testing/synth.types.ts';

const hear = (frets: number[], opts: StrumOptions = { seed: 1 }, level = STRICTNESS.normal) => {
  const heard = heardOf(frets, opts);
  return hearChord(heard.chroma, heard.notes, level);
};

test('the eight shapes: E and A, each major, minor, 7 and m7', () => {
  expect(LESSON_SHAPES.map((s) => s.id).join(' ')).toBe('E-major E-minor E-dom7 E-min7 A-major A-minor A-dom7 A-min7');
  expect(TELLING_STRINGS, 'the 3rd and the root the 7 lowers: D and G, or G and B').toEqual({ E: [2, 3], A: [3, 4] });
});

test('each string named by the part it plays, and the fingers each quality moves', () => {
  expect(rolesOf(barreChordAt('E', 'major', 3)).join(' ')).toBe('R 5 R 3 5 R');
  expect(rolesOf(barreChordAt('E', 'min7', 3)).join(' ')).toBe('R 5 ♭7 ♭3 5 R');
  expect(rolesOf(barreChordAt('A', 'dom7', 3)).join(' ')).toBe(' R 5 ♭7 3 5');
  expect(movedFromMajor('E', 'major')).toEqual([]);
  expect(movedFromMajor('E', 'minor'), 'the G string drops to the barre').toEqual([{ string: 3, from: 1 }]);
  expect(movedFromMajor('E', 'dom7'), 'the D string drops to the barre').toEqual([{ string: 2, from: 2 }]);
  expect(movedFromMajor('A', 'minor'), 'the B string drops a fret').toEqual([{ string: 4, from: 2 }]);
  expect(movedFromMajor('A', 'min7')).toEqual([
    { string: 3, from: 2 },
    { string: 4, from: 2 },
  ]);
});

// Each shape at every fret, each fret under another of the twelve playing conditions. The E
// shape at fret 6 and up sounds as the A shape five frets down does, with one more root on top:
// there, the sound fits both, and nothing else.
test('every shape is heard where it is played, under every playing condition, and its twin only where they sound alike', () => {
  const wrong: string[] = [];
  const twin = (shape: string, fret: number) => (shape === 'E' ? (fret >= 6 ? `A-${fret - 5}` : null) : fret <= 7 ? `E-${fret + 5}` : null);
  for (const { id, shape, quality } of LESSON_SHAPES) {
    for (let fret = BARRE_FRET_MIN; fret <= BARRE_FRET_MAX; fret++) {
      const { label, opts } = VARIANTS[(fret - 1) % VARIANTS.length];
      const heard = shapesHeard(hear(barreChordAt(shape, quality, fret).frets, opts));
      const allowed = new Set([`${shape}-${fret}`, twin(shape, fret)]);
      const ok = heard.some((h) => h.id === id && h.fret === fret) && heard.every((h) => h.quality === quality && allowed.has(`${h.shape}-${h.fret}`));
      if (!ok) wrong.push(`${id} at ${fret}, ${label}: ${heard.map((h) => `${h.id} at ${h.fret}`).join(', ') || 'nothing'}`);
    }
  }
  expect(wrong).toEqual([]);
});

test('the listening bar names both shapes where they sound alike, or the one asked for', () => {
  const heard = hear(barreChordAt('E', 'major', 8).frets);
  if (!heard) throw new Error('Nothing heard');
  expect(describeHeard(heard)).toMatch(/^Heard C · (E shape, fret 8 or A shape, fret 3|A shape, fret 3 or E shape, fret 8)$/);
  expect(describeHeard(heard, (f) => f.chord.position?.shape === 'A')).toBe('Heard C · A shape, fret 3');
});

test('an open chord is heard as itself, and the open A chords as the E shape at fret 5 too', () => {
  for (const id of ['E', 'G', 'C', 'Em']) {
    const heard = hear(chordOf(id).frets);
    expect(heard?.fits.map((f) => f.chord.id), id).toEqual([id]);
    expect(shapesHeard(heard), id).toEqual([]);
  }
  // The open Am is the E shape's Am at fret 5 without its top A, which the strings below make as a harmonic.
  for (const [id, quality] of [
    ['Am', 'minor'],
    ['A7', 'dom7'],
  ] as const) {
    const heard = hear(chordOf(id).frets);
    expect(heard?.fits.map((f) => f.chord.id).sort(), id).toEqual([id, barreChordAt('E', quality, 5).id].sort());
    expect(shapesHeard(heard).map((s) => `${s.id} at ${s.fret}`), id).toEqual([`E-${quality} at 5`]);
  }
  const heard = hear(chordOf('Em').frets);
  expect(heard && describeHeard(heard)).toBe('Heard Em · open chord');
});

test('a string that does not ring still counts, unless it tells the quality', () => {
  // G minor, E shape at fret 3: the A string muted under the barre.
  const lowA = hear(barreChordAt('E', 'minor', 3).frets, { seed: 1, muted: [1] });
  expect(shapesHeard(lowA).map((s) => s.id)).toEqual(['E-minor']);
  expect(lowA && describeHeard(lowA)).toBe("Heard Gm · E shape, fret 3 · the A string isn't ringing");
  // Without its G string, the shape can't say minor from major.
  expect(shapesHeard(hear(barreChordAt('E', 'minor', 3).frets, { seed: 1, muted: [3] }))).toEqual([]);
});
