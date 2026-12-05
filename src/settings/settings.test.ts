import { afterEach, expect, test, vi } from 'vitest';
import { currentPattern, currentProgression, planRun } from '../rhythm/rhythm.ts';
import { loadSettings } from './settings.ts';

const saved = (settings: Record<string, unknown>) => {
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(settings) });
  return loadSettings();
};

afterEach(() => vi.unstubAllGlobals());

test("the player's own progression and pattern are kept, and checked", () => {
  const settings = saved({
    progression: 'custom',
    pattern: 'custom',
    customProgression: ['G', 'nope', 'C'],
    customPattern: ['D', 'X', 'U', null, 'D', null, 'U', null],
  });
  expect(settings.progression).toBe('custom');
  expect(settings.pattern).toBe('custom');
  expect(settings.customProgression).toEqual(['G', 'C']);
  expect(settings.customPattern).toEqual(['D', null, 'U', null, 'D', null, 'U', null]);
});

test('a broken custom progression or pattern is dropped', () => {
  const settings = saved({ progression: 'nope', customProgression: ['nope'], customPattern: ['D', 'U'] });
  expect(settings.progression).toBe('pop');
  expect(settings.customProgression).toBeNull();
  expect(settings.customPattern).toBeNull();
  expect(saved({ customProgression: Array(40).fill('G') }).customProgression).toHaveLength(16);
});

test('a pattern of your own saved in eighths, before sixteenths, loads and plays as before', () => {
  const slots = ['D', null, 'D', 'U', null, 'U', 'D', 'U'];
  const settings = saved({ progression: 'pop', pattern: 'custom', customPattern: slots, bpm: 120 });
  expect(settings.customPattern).toEqual(slots);
  expect(settings.bpm).toBe(120);
  const plan = planRun({ progression: currentProgression(settings), pattern: currentPattern(settings), bpm: settings.bpm });
  expect(plan.slot).toBe(0.25);
  expect(plan.strums.filter((s) => s.bar === 0).map((s) => s.at)).toEqual([0, 0.5, 0.75, 1.25, 1.5, 1.75]);
});

test('a pattern in sixteenths is kept, at a tempo it can be played at', () => {
  const slots = Array.from({ length: 16 }, (_, i) => (i % 3 ? null : 'D'));
  const settings = saved({ pattern: 'custom', customPattern: slots, bpm: 120 });
  expect(settings.customPattern).toEqual(slots);
  expect(settings.bpm).toBe(70);
  // With a preset picked, the eighths' tempo stands.
  expect(saved({ pattern: 'folk', customPattern: slots, bpm: 120 }).bpm).toBe(120);
  expect(saved({ pattern: 'custom', customPattern: Array(12).fill('D') }).customPattern).toBeNull();
});

test('barre chords are off until picked, and the Chords card keeps only open chords', () => {
  expect(saved({}).barre).toEqual({ shapes: [], qualities: ['major', 'minor'], from: 1, to: 7 });
  expect(saved({ pool: ['G', 'barre-E-major-3', 'nope', 'G'] }).pool).toEqual(['G']);
});

test('how quickly readings follow the sound is read back, and checked', () => {
  expect(saved({}).response).toBe('balanced');
  expect(saved({ response: 'steady' }).response).toBe('steady');
  expect(saved({ response: 'nope' }).response).toBe('balanced');
});

test('the side panels folded away are read back, and checked', () => {
  expect(saved({}).collapsed).toEqual([]);
  expect(saved({ collapsed: ['barre', 'nope', 'barre'] }).collapsed).toEqual(['barre']);
  expect(saved({ collapsed: 'chords' }).collapsed).toEqual([]);
});

test('the barre chords picked are read back, and checked', () => {
  const barre = { shapes: ['A', 'E'], qualities: ['min7', 'major'], from: 3, to: 9 };
  expect(saved({ barre }).barre, 'in the library’s order').toEqual({ shapes: ['E', 'A'], qualities: ['major', 'min7'], from: 3, to: 9 });
  expect(saved({ barre: 'nope' }).barre).toEqual(saved({}).barre);
  expect(saved({ barre: { shapes: ['E', 'X', 'E', 4], qualities: ['minor', 'dim', 7, null] } }).barre).toEqual({
    shapes: ['E'],
    qualities: ['minor'],
    from: 1,
    to: 7,
  });
  expect(saved({ barre: { shapes: 'E', qualities: {} } }).barre, 'not lists: the defaults').toMatchObject({ shapes: [], qualities: ['major', 'minor'] });
});

test('a barre fret range out of order or out of reach is put right', () => {
  const range = (from: unknown, to: unknown) => {
    const { barre } = saved({ barre: { shapes: ['E'], qualities: ['major'], from, to } });
    return [barre.from, barre.to];
  };
  expect(range(9, 3), 'the lower fret first').toEqual([3, 9]);
  expect(range(0, 40), 'frets 1 to 12').toEqual([1, 12]);
  expect(range(-5, -2)).toEqual([1, 1]);
  expect(range('5', 5.6), 'a fret is a whole number').toEqual([1, 6]);
  expect(range(Number.NaN, null)).toEqual([1, 7]);
});
