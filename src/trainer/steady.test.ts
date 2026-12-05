import { expect, test } from 'vitest';
import { Steady } from './steady.ts';

/** Feeds `values` 40 ms apart, from `start`, and returns what was shown after each. */
function shown(steady: Steady<string>, values: string[], hold: number, start = 0): string[] {
  return values.map((value, i) => steady.update(value, start + i * 0.04, hold));
}

test('a reading that comes and goes is never shown; one that lasts is, once it has held', () => {
  const steady = new Steady<string>((a, b) => a === b);
  expect(shown(steady, ['right', 'missing', 'right', 'missing', 'right'], 0.2), 'flickering').toEqual(Array(5).fill('right'));
  // 'missing' from 0.2 s: shown once it has lasted 0.2 s.
  expect(shown(steady, ['missing', 'missing', 'missing', 'missing', 'missing', 'missing', 'missing'], 0.2, 0.2)).toEqual([
    'right',
    'right',
    'right',
    'right',
    'right',
    'missing',
    'missing',
  ]);
});

test('with no hold, every reading is shown as it comes; the first is always shown at once', () => {
  expect(shown(new Steady<string>((a, b) => a === b), ['right', 'missing', 'right'], 0)).toEqual(['right', 'missing', 'right']);
  expect(shown(new Steady<string>((a, b) => a === b), ['missing'], 0.4)).toEqual(['missing']);
});

test('a reading the same as the one shown brings its latest details at once', () => {
  const steady = new Steady<{ id: string; score: number }>((a, b) => a.id === b.id);
  steady.update({ id: 'G', score: 0.8 }, 0, 0.2);
  expect(steady.update({ id: 'G', score: 0.9 }, 0.04, 0.2)).toEqual({ id: 'G', score: 0.9 });
  expect(steady.update({ id: 'G7', score: 0.91 }, 0.08, 0.2), 'another chord waits').toEqual({ id: 'G', score: 0.9 });
});
