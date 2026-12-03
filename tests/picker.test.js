import { test, assert, assertEqual } from './harness.js';
import { ChordPicker } from '../js/picker.js';
import { mulberry32 } from './synth.js';

test('shuffle never repeats a chord back to back and covers the pool each round', () => {
  const picker = new ChordPicker(mulberry32(7));
  const pool = ['C', 'G', 'D', 'Em', 'Am'];
  picker.configure(pool, 'random');
  let previous = null;
  const seen = [];
  for (let i = 0; i < 500; i++) {
    const id = picker.next(previous);
    assert(id !== previous, `repeat of ${id} at pick ${i}`);
    seen.push(id);
    previous = id;
  }
  // Within any window of 2 rounds every chord must appear at least once.
  for (let i = 0; i + 2 * pool.length <= seen.length; i += pool.length) {
    const window = new Set(seen.slice(i, i + 2 * pool.length));
    assertEqual(window.size, pool.length, `coverage near pick ${i}`);
  }
});

test('shuffle with two chords alternates', () => {
  const picker = new ChordPicker(mulberry32(3));
  picker.configure(['G', 'C'], 'random');
  let previous = 'G';
  for (let i = 0; i < 50; i++) {
    const id = picker.next(previous);
    assertEqual(id, previous === 'G' ? 'C' : 'G');
    previous = id;
  }
});

test('in-order mode loops through the pool from the previous chord', () => {
  const picker = new ChordPicker();
  picker.configure(['G', 'C', 'D'], 'sequential');
  assertEqual(picker.next(null), 'G');
  assertEqual(picker.next('G'), 'C');
  assertEqual(picker.next('D'), 'G');
  assertEqual(picker.next('Em'), 'G', 'unknown previous restarts');
});

test('single chord and empty pools', () => {
  const picker = new ChordPicker();
  picker.configure(['E'], 'random');
  assertEqual(picker.next('E'), 'E');
  picker.configure([], 'random');
  assertEqual(picker.next(null), null);
});
