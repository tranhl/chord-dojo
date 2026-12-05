/** Any key's first hint: where the box's root is, and so where the hand goes. */
import { boxIn, degreeOf, midiAt, STRING_LABELS } from '../scale.ts';
import type { Ask } from './any-key.types.ts';
import type { BoxNumber } from '../scale.types.ts';

/** Where each box has a root on the low E or A string, and the finger on it. Box 2 has none. */
const ANCHORS: Record<BoxNumber, { string: number; finger: string } | null> = {
  1: { string: 0, finger: 'middle finger' },
  2: null,
  3: { string: 1, finger: 'pinky' },
  4: { string: 1, finger: 'middle finger' },
  5: { string: 0, finger: 'pinky' },
};

export function rootHint({ key, box }: Ask): string {
  const placed = boxIn(box, key);
  const anchor = ANCHORS[box];
  if (!anchor) {
    const fret = placed.index - 2;
    return `Box 2 has no root on the low E or A strings. ${key.name} on the low E string is ${fret === 0 ? 'the open string' : `at fret ${fret}`}; box 2's index finger goes two frets above it.`;
  }
  const { string, finger } = anchor;
  const fret = placed.frets[string].find((f) => degreeOf(midiAt({ string, fret: f }), key) === 1);
  return `In box ${box} the root is under your ${finger} on the ${STRING_LABELS[string]} string. On that string, ${key.name} is at fret ${fret}.`;
}
