import { CHORD_MAP } from '../../chords/chords.ts';
import { magnitudeSpectrum } from '../fft.ts';
import { analyseSpectrum, buildTemplates, judgeChroma, spectrumToChroma, STRICTNESS } from '../chroma.ts';
import { strum } from './synth.ts';
import type { Chord } from '../../chords/chords.types.ts';
import type { Spectrum } from '../chroma.types.ts';
import type { StrumOptions } from './synth.types.ts';
import type { Variant } from './strums.types.ts';

/** Shared by the chord-detection tests: synthesized strums under twelve playing conditions. */
export const SR = 48000;
/** Every chord the app knows, open and barre, as the app judges against them. */
export const templates = buildTemplates([...CHORD_MAP.values()]);

export const VARIANTS: Variant[] = [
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

/** Chroma of a strum of this chord (a test fails if nothing stands out). */
export function chromaOf(chord: Pick<Chord, 'frets'>, opts?: StrumOptions): Float64Array {
  const chroma = spectrumToChroma(magnitudeSpectrum(strum(chord.frets, { sampleRate: SR, ...opts })), SR);
  if (!chroma) throw new Error('Nothing stood out in the strum');
  return chroma;
}

/** Chroma and note spectrum of a strum of these frets (a test fails if nothing stands out). */
export function heardOf(frets: number[], opts?: StrumOptions): Spectrum {
  const heard = analyseSpectrum(magnitudeSpectrum(strum(frets, { sampleRate: SR, ...opts })), SR);
  if (!heard) throw new Error('Nothing stood out in the strum');
  return heard;
}

export const judgeFull = (heard: Spectrum, targetId: string, level = STRICTNESS.normal) => judgeChroma(heard.chroma, targetId, templates, level, heard.notes);
