import { expect, test } from 'vitest';
import { CHORDS } from '../chords/chords.ts';
import { describeStrings } from './chroma.ts';
import { VARIANTS, heardOf, judgeFull } from './testing/strums.ts';

test('a string fretted a semitone off is rejected', () => {
  const accepted: string[] = [];
  let checks = 0;
  for (const chord of CHORDS) {
    chord.frets.forEach((fret, string) => {
      if (fret < 0) return;
      for (const step of [-1, 1]) {
        if (fret + step < 0) continue;
        // G with its top string a fret down is Gmaj7, and back: a known limit (see above).
        if ((chord.id === 'G' || chord.id === 'Gmaj7') && string === 5) continue;
        const frets = chord.frets.map((f, s) => (s === string ? f + step : f));
        for (const { label, opts } of VARIANTS.slice(0, 5)) {
          checks++;
          const r = judgeFull(heardOf(frets, opts), chord.id);
          if (r.ok) accepted.push(`${chord.id} with ${describeStrings([string])} at fret ${fret + step} [${label}]`);
        }
      }
    });
  }
  console.info(`${checks} strums with one string a fret off`);
  expect(accepted.length === 0, accepted.join('\n')).toBeTruthy();
});
