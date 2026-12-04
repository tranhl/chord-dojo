import { expect, test } from 'vitest';
import { CHORDS } from '../src/lib/chords.js';
import { magnitudeSpectrum } from '../src/lib/fft.js';
import { analyseSpectrum, judgeChroma, STRICTNESS } from '../src/lib/chroma.js';
import { strum } from './synth.js';
import { templates, VARIANTS } from './strums.js';

/**
 * The other tests run at 48 kHz; many devices record at 44.1 kHz, where the analyser's
 * bins fall at different frequencies. Judging must come out the same.
 */
const SR = 44100;
const heard = (frets, opts) => analyseSpectrum(magnitudeSpectrum(strum(frets, { sampleRate: SR, ...opts })), SR);
const judge = (frets, id, opts) => {
  const h = heard(frets, opts);
  return judgeChroma(h.chroma, id, templates, STRICTNESS.normal, h.notes);
};

test('at 44.1 kHz, chords played right are accepted and strings a fret off are caught', () => {
  const rejected = [];
  const missed = [];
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
