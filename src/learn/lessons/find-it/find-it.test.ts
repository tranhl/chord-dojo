import { expect, test } from 'vitest';
import { beats, isClean, isFound, pickNext, placesOf, poolOf, RUN_LENGTH, summarise, targetOf } from './find-it.ts';
import { hearChord } from '../two-shapes/two-shapes.ts';
import { chordOf, positionText } from '../../../common/chords/chords.ts';
import { STRICTNESS } from '../../../common/audio/chroma.ts';
import { heardOf } from '../../../common/audio/testing/strums.ts';
import { mulberry32 } from '../../../common/audio/testing/synth.ts';

const hear = (frets: number[]) => {
  const heard = heardOf(frets, { seed: 1 });
  return hearChord(heard.chroma, heard.notes, STRICTNESS.normal);
};
const where = (target: ReturnType<typeof targetOf>) => placesOf(target).map((c) => `${c.name} ${c.position && positionText(c.position)}`);

test('chords are named as the library names them, and drawn from the roots and qualities picked', () => {
  expect([targetOf(7, 'major'), targetOf(8, 'major'), targetOf(8, 'minor'), targetOf(10, 'min7')].map((t) => t.name)).toEqual(['G', 'A♭', 'G♯m', 'B♭m7']);
  expect(poolOf({ qualities: ['major', 'minor'], roots: 'naturals' })).toHaveLength(14);
  expect(poolOf({ qualities: ['major', 'minor', 'dom7', 'min7'], roots: 'all' })).toHaveLength(48);
});

test('each chord is in both shapes, with the barre at fret 1 to 12', () => {
  expect(where(targetOf(7, 'minor'))).toEqual(['Gm E shape · fret 3', 'Gm A shape · fret 10']);
  expect(where(targetOf(4, 'major')), 'E: fret 12, not the open chord').toEqual(['E E shape · fret 12', 'E A shape · fret 7']);
  expect(where(targetOf(9, 'dom7'))).toEqual(['A7 E shape · fret 5', 'A7 A shape · fret 12']);
});

test('a chord is found in either shape, and not in the other quality or as the open chord', () => {
  const gm = targetOf(7, 'minor');
  for (const chord of placesOf(gm)) expect(isFound(hear(chord.frets), gm), chord.id).toBe(true);
  expect(isFound(hear(placesOf(targetOf(7, 'major'))[0].frets), gm), 'G for Gm').toBe(false);
  expect(isFound(hear(chordOf('G').frets), targetOf(7, 'major')), 'the open G').toBe(false);
  expect(isFound(hear(chordOf('Em').frets), targetOf(4, 'minor')), 'the open Em').toBe(false);
});

test('never the same chord twice running', () => {
  const pool = poolOf({ qualities: ['major'], roots: 'naturals' });
  const random = mulberry32(3);
  let last: string | undefined;
  for (let i = 0; i < 50; i++) {
    const next = pickNext(pool, last, random);
    expect(next?.id).not.toBe(last);
    last = next?.id;
  }
});

test('a run summed up, and which run is best', () => {
  const run = summarise([
    { id: 'a', found: true, seconds: 2, hints: 0 },
    { id: 'b', found: true, seconds: 4, hints: 1 },
    { id: 'c', found: false, seconds: 20, hints: 2 },
  ]);
  expect(run).toEqual({ found: 2, asked: 3, seconds: 3, hints: 3 });
  expect(isClean(run)).toBe(false);
  const clean = { found: RUN_LENGTH, asked: RUN_LENGTH, seconds: 5, hints: 0 };
  expect(isClean(clean)).toBe(true);
  expect(beats(clean, run)).toBe(true);
  expect(beats({ ...clean, seconds: 4 }, clean), 'faster').toBe(true);
  expect(beats({ ...clean, hints: 1, seconds: 2 }, clean), 'a hint costs more than time').toBe(false);
  expect(beats({ found: 0, asked: 10, seconds: null, hints: 0 }, null), 'nothing found is no best').toBe(false);
});
