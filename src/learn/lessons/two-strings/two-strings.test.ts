import { expect, test } from 'vitest';
import { detectPitch } from '../../../common/audio/pitch.ts';
import { hzToMidi } from '../../../tuner/tuner.ts';
import { judgeNote, newStat, pickNext, poolOf, record, SOLID_RUN, STRINGS, TARGETS, targetById } from './two-strings.ts';
import { mulberry32, strum } from '../../../common/audio/testing/synth.ts';
import type { StringId } from './two-strings.types.ts';

const names = (string: StringId) =>
  TARGETS.filter((t) => t.string === string)
    .map((t) => t.name)
    .join(' ');

test('the 24 notes: each string to the 11th fret, named as the chords are', () => {
  expect(TARGETS).toHaveLength(24);
  expect(names('E')).toBe('E F F♯ G A♭ A B♭ B C C♯ D E♭');
  expect(names('A')).toBe('A B♭ B C C♯ D E♭ E F F♯ G A♭');
  expect(poolOf({ strings: 'both', notes: 'naturals' })).toHaveLength(14);
  expect(poolOf({ strings: 'A', notes: 'all' }).every((t) => t.string === 'A')).toBe(true);
  expect(poolOf({ strings: 'E', notes: 'naturals' }).map((t) => t.name)).toEqual(['E', 'F', 'G', 'A', 'B', 'C', 'D']);
});

test('a note heard is right on its string, to fret 12, and a wrong one says which way to go', () => {
  const c = targetById('A:C'); // fret 3
  if (!c) throw new Error('No note A:C');
  expect(judgeNote(48, c)).toMatchObject({ right: true, fret: 3 });
  expect(judgeNote(47, c)).toMatchObject({ right: false, name: 'B', fret: 2, message: "B: that's fret 2. Go one fret higher." });
  expect(judgeNote(53, c).message).toBe("F: that's fret 8. Go five frets lower.");
  expect(judgeNote(60, c).message).toBe('C, but an octave too high. Find the one on the A string.');
  expect(judgeNote(43, c).message).toBe('G: lower than the open A string.');
  expect(judgeNote(58, c).message).toBe('B♭: past fret 12 on the A string.');

  // The open string's note is at fret 12 too, and the way to go is to the nearer.
  const e = targetById('E:E');
  if (!e) throw new Error('No note E:E');
  expect(judgeNote(40, e)).toMatchObject({ right: true, fret: 0 });
  expect(judgeNote(52, e)).toMatchObject({ right: true, fret: 12 });
  expect(judgeNote(50, e).message).toBe("D: that's fret 10. Go two frets higher.");
  expect(judgeNote(42, e).message).toBe("F♯: that's fret 2. Go two frets lower.");

  // The same pitch on the other string counts: the app can't tell the strings apart.
  expect(judgeNote(STRINGS.E.open + 8, c).right).toBe(true);
});

test('a note is solid once found first time and fast, three times running, and stays solid', () => {
  let stat = newStat();
  for (let i = 0; i < SOLID_RUN - 1; i++) stat = record(stat, { right: true, clean: true, seconds: 1.5 });
  expect(stat.solid).toBe(false);
  stat = record(stat, { right: true, clean: false, seconds: 1.5 }); // a wrong note first
  expect(stat).toMatchObject({ streak: 0, solid: false });
  for (let i = 0; i < SOLID_RUN; i++) stat = record(stat, { right: true, clean: true, seconds: 2.9 });
  expect(stat).toMatchObject({ streak: SOLID_RUN, solid: true });
  stat = record(stat, { right: false, clean: true, seconds: 4 });
  expect(stat).toMatchObject({ streak: 0, solid: true, seen: 2 * SOLID_RUN + 1, right: 2 * SOLID_RUN });
  expect(record(newStat(), { right: true, clean: true, seconds: 3.2 }).streak, 'too slow').toBe(0);
});

test('the next note is never the one before, and notes not yet solid come up more', () => {
  const pool = poolOf({ strings: 'E', notes: 'naturals' });
  const stats = Object.fromEntries(pool.slice(0, 4).map((t) => [t.id, { ...newStat(), solid: true }]));
  const random = mulberry32(3);
  const counts: Record<string, number> = {};
  let last: string | null = null;
  for (let i = 0; i < 3000; i++) {
    const next = pickNext(pool, stats, last, random);
    if (!next) throw new Error('Nothing picked');
    expect(next.id).not.toBe(last);
    counts[next.id] = (counts[next.id] ?? 0) + 1;
    last = next.id;
  }
  const solid = pool.slice(0, 4).map((t) => counts[t.id]);
  const notYet = pool.slice(4).map((t) => counts[t.id]);
  expect(Math.max(...solid) * 2).toBeLessThan(Math.min(...notYet));
  expect(pickNext([pool[0]], {}, pool[0].id)?.id, 'a pool of one').toBe(pool[0].id);
});

test('every note on both strings is heard as itself, plucked alone, in tune or a little off', () => {
  const sampleRate = 48000;
  for (const cents of [0, -30, 25]) {
    for (const note of TARGETS) {
      for (const fret of note.fret === 0 ? [0, 12] : [note.fret]) {
        const frets = [-1, -1, -1, -1, -1, -1];
        frets[note.string === 'E' ? 0 : 1] = fret;
        const samples = strum(frets, { sampleRate, length: 8192, offset: 0.25, cents, seed: 5 + fret });
        const pitch = detectPitch(samples, sampleRate);
        if (!pitch) throw new Error(`${note.id} at fret ${fret}, ${cents}¢: nothing found`);
        expect(judgeNote(Math.round(hzToMidi(pitch.hz)), note).right, `${note.id} at fret ${fret}, ${cents}¢`).toBe(true);
      }
    }
  }
});
