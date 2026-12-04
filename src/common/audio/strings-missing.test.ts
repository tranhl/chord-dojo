import { expect, test } from 'vitest';
import { CHORDS } from '../chords/chords.ts';
import { describeStrings } from './chroma.ts';
import { VARIANTS, heardOf, judgeFull, templates } from './testing/strums.ts';

test('a chord with a string left out is rejected', () => {
  const accepted = [];
  let checks = 0;
  let unchecked = 0;
  for (const chord of CHORDS) {
    const voicing = templates.find((t) => t.id === chord.id)?.voicing;
    if (!voicing) throw new Error(`No voicing for ${chord.id}`);
    unchecked += chord.frets.filter((f) => f >= 0).length - voicing.sounding.length;
    for (const { string } of voicing.sounding) {
      for (const { label, opts } of VARIANTS) {
        checks++;
        const r = judgeFull(heardOf(chord.frets, { ...opts, muted: [string] }), chord.id);
        if (r.ok) accepted.push(`${chord.id} without ${describeStrings([string])} [${label}]`);
      }
    }
  }
  console.info(`${checks} strums with a string left out; ${unchecked} strings can't be checked (an octave above another string in the chord)`);
  expect(accepted.length === 0, accepted.join('\n')).toBeTruthy();
});
