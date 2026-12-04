import { expect, test } from 'vitest';
import { CHORDS } from '../chords/chords.ts';
import { describeStrings } from './chroma.ts';
import { VARIANTS, heardOf, judgeFull, templates } from './testing/strums.ts';

test('an extra open string ringing is rejected', () => {
  const accepted = [];
  let checks = 0;
  for (const chord of CHORDS) {
    const voicing = templates.find((t) => t.id === chord.id)?.voicing;
    if (!voicing) throw new Error(`No voicing for ${chord.id}`);
    for (const { string } of voicing.muted) {
      const frets = chord.frets.map((f, s) => (s === string ? 0 : f));
      for (const { label, opts } of VARIANTS) {
        checks++;
        const r = judgeFull(heardOf(frets, opts), chord.id);
        if (r.ok) accepted.push(`${chord.id} plus open ${describeStrings([string])} [${label}]`);
      }
    }
  }
  console.info(`${checks} strums with an extra open string`);
  expect(accepted.length === 0, accepted.join('\n')).toBeTruthy();
});
