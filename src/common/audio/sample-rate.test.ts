import { expect, test } from 'vitest';
import { CHORDS } from '../chords/chords.ts';
import { magnitudeSpectrum } from './fft.ts';
import { analyseSpectrum, judgeChroma, STRICTNESS } from './chroma.ts';
import { strum } from './testing/synth.ts';
import { templates, VARIANTS } from './testing/strums.ts';
import type { StrumOptions } from './testing/synth.types.ts';

/**
 * The other tests run at 48 kHz; many devices record at 44.1 kHz, where the analyser's
 * bins fall at different frequencies. Judging must come out the same.
 */
const SR = 44100;
const heard = (frets: number[], opts: StrumOptions) => analyseSpectrum(magnitudeSpectrum(strum(frets, { sampleRate: SR, ...opts })), SR);
const judge = (frets: number[], id: string, opts: StrumOptions) => {
  const h = heard(frets, opts);
  if (!h) throw new Error('Nothing stood out in the strum');
  return judgeChroma(h.chroma, id, templates, STRICTNESS.normal, h.notes);
};

test('at 44.1 kHz, chords played right are accepted and strings a fret off are caught', () => {
  const rejected = [];
  const missed: string[] = [];
  for (const chord of CHORDS) {
    for (const { label, opts } of VARIANTS.slice(0, 5)) {
      if (!judge(chord.frets, chord.id, opts).ok) rejected.push(`${chord.name} (${label})`);
    }
    chord.frets.forEach((fret, string) => {
      if (fret < 0) return;
      const off = chord.frets.map((f, s) => (s === string ? f + 1 : f));
      if (judge(off, chord.id, VARIANTS[0].opts).ok) missed.push(`${chord.name}, string ${string + 1}`);
    });
  }
  expect(rejected).toEqual([]);
  expect(missed.length, `strings a fret off accepted: ${missed.join('; ')}`).toBeLessThanOrEqual(2);
});
