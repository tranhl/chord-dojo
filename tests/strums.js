import { CHORDS } from '../src/lib/chords.js';
import { magnitudeSpectrum } from '../src/lib/fft.js';
import { analyseSpectrum, buildTemplates, judgeChroma, spectrumToChroma, STRICTNESS } from '../src/lib/chroma.js';
import { strum } from './synth.js';

/** Shared by the chord-detection tests: synthesized strums under twelve playing conditions. */
export const SR = 48000;
export const templates = buildTemplates(CHORDS);

export const VARIANTS = [
  { label: 'clean', opts: { seed: 1 } },
  { label: '+18¢ sharp, laptop mic', opts: { seed: 2, cents: 18, lowCutHz: 200 } },
  { label: '−15¢ flat, noisy room', opts: { seed: 3, cents: -15, noiseDb: -40 } },
  { label: 'ringing out (0.8 s)', opts: { seed: 4, offset: 0.8 } },
  { label: 'slow strum', opts: { seed: 5, strumMs: 30, offset: 0.25 } },
  { label: 'clean, other hands', opts: { seed: 11 } },
  { label: '+10¢, small speaker mic', opts: { seed: 12, cents: 10, lowCutHz: 150 } },
  { label: 'half a second in', opts: { seed: 13, offset: 0.5 } },
  { label: '−25¢ flat', opts: { seed: 14, cents: -25 } },
  { label: 'thin and noisy', opts: { seed: 15, lowCutHz: 250, noiseDb: -45 } },
  { label: 'electric, clean amp', opts: { seed: 16, cabHz: 5000 } },
  { label: 'electric, crunch', opts: { seed: 17, drive: 2, cabHz: 4500 } },
];

export function chromaOf(chord, opts) {
  return spectrumToChroma(magnitudeSpectrum(strum(chord.frets, { sampleRate: SR, ...opts })), SR);
}

/** Chroma and note spectrum of a strum of these frets. */
export function heardOf(frets, opts) {
  return analyseSpectrum(magnitudeSpectrum(strum(frets, { sampleRate: SR, ...opts })), SR);
}

export const judgeFull = (heard, targetId, level = STRICTNESS.normal) => judgeChroma(heard.chroma, targetId, templates, level, heard.notes);
