import { describe, expect, it } from 'vitest';
import { BOX_NUMBERS, KEYS } from '../scale.ts';
import { rootHint } from './any-key.ts';

const key = (name: string) => KEYS.find((k) => k.name === name) ?? KEYS[0];

describe('any key: the first hint', () => {
  it('says where the root is, under which finger', () => {
    expect(rootHint({ key: key('A'), box: 3 })).toBe('In box 3 the root is under your pinky on the A string. On that string, A is at fret 12.');
    expect(rootHint({ key: key('G'), box: 1 })).toBe('In box 1 the root is under your middle finger on the low E string. On that string, G is at fret 3.');
    expect(rootHint({ key: key('E'), box: 2 })).toBe(
      "Box 2 has no root on the low E or A strings. E on the low E string is the open string; box 2's index finger goes two frets above it.",
    );
  });

  it('finds a fret for every box in every key', () => {
    for (const k of KEYS) for (const box of BOX_NUMBERS) expect(rootHint({ key: k, box })).not.toContain('undefined');
  });
});
