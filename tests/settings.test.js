import { afterEach, expect, test, vi } from 'vitest';
import { loadSettings } from '../src/lib/settings.js';

const saved = (settings) => {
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
