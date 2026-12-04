import { expect, test } from 'vitest';
import { ChordPicker } from './picker.ts';
import { mulberry32 } from '../common/audio/testing/synth.ts';

test('shuffle never repeats a chord back to back and covers the pool each round', () => {
  const picker = new ChordPicker(mulberry32(7));
  const pool = ['C', 'G', 'D', 'Em', 'Am'];
  picker.configure(pool, 'random');
  let previous = null;
  const seen = [];
  for (let i = 0; i < 500; i++) {
    const id = picker.next(previous);
    expect(id !== previous, `repeat of ${id} at pick ${i}`).toBeTruthy();
    seen.push(id);
    previous = id;
  }
  // Within any window of 2 rounds every chord must appear at least once.
  for (let i = 0; i + 2 * pool.length <= seen.length; i += pool.length) {
    const window = new Set(seen.slice(i, i + 2 * pool.length));
    expect(window.size, `coverage near pick ${i}`).toEqual(pool.length);
  }
});

test('shuffle with two chords alternates', () => {
  const picker = new ChordPicker(mulberry32(3));
  picker.configure(['G', 'C'], 'random');
  let previous: string | null = 'G';
  for (let i = 0; i < 50; i++) {
    const id = picker.next(previous);
    expect(id).toEqual(previous === 'G' ? 'C' : 'G');
    previous = id;
  }
});

test('in-order mode loops through the pool from the previous chord', () => {
  const picker = new ChordPicker();
  picker.configure(['G', 'C', 'D'], 'sequential');
  expect(picker.next(null)).toEqual('G');
  expect(picker.next('G')).toEqual('C');
  expect(picker.next('D')).toEqual('G');
  expect(picker.next('Em'), 'unknown previous restarts').toEqual('G');
});

test('single chord and empty pools', () => {
  const picker = new ChordPicker();
  picker.configure(['E'], 'random');
  expect(picker.next('E')).toEqual('E');
  picker.configure([], 'random');
  expect(picker.next(null)).toEqual(null);
});
