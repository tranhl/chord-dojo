/**
 * Fret-buzz detection.
 *
 * A buzzing string slaps the fret on every cycle, which adds a broadband rattle on top
 * of the guitar's clean harmonics. A clean strum's 2.5–7 kHz range is mostly sparse,
 * fast-dying harmonics over background noise; a buzz fills the gaps between them.
 *
 * So for a short (~43 ms) slice of audio we take the *low* percentile of power in that
 * band (the floor between harmonic peaks), subtract the room's own noise floor, and
 * compare it with the chord's power. The result is a level in dB: around −90 for a
 * clean strum, rising by 20 dB or more when a string buzzes. Because both sides of the
 * ratio scale with how hard you play, it doesn't depend on volume.
 */
import { magnitudeSpectrum } from './fft.ts';
import { bandLevelDb, MIN_FREQ, MAX_FREQ } from './chroma.ts';
import type { BandPowers, BuzzLevel, BuzzSensitivity } from './buzz.types.ts';

export const BUZZ_LOW_HZ = 2500;
export const BUZZ_HIGH_HZ = 7000;
export const BUZZ_FLOOR_DB = -90;
const FLOOR_PERCENTILE = 0.25;
const NOISE_HEADROOM = 1.5; // room noise wobbles; only count what clearly rises above it

/** How far above your own clean sound counts as buzzing, and the lowest level that ever can. */
export const BUZZ_SENSITIVITY: Record<BuzzSensitivity, BuzzLevel> = {
  relaxed: { label: 'Relaxed', margin: 14, floor: -48 },
  normal: { label: 'Normal', margin: 10, floor: -54 },
  picky: { label: 'Picky', margin: 6, floor: -60 },
};
/** Until enough clean chords have been heard, only flag obvious buzz. */
export const LEARNING_THRESHOLD_DB = -40;
export const BASELINE_MIN_SAMPLES = 5;
export const BASELINE_MAX_SAMPLES = 30;

/** Analysis length: ~43 ms, short enough that one pick scrape or click only touches a frame or two. */
export const buzzFrameSize = (sampleRate: number) => 2 ** Math.round(Math.log2(sampleRate * 0.043));

/** Mean chord-band power per bin, and the low-percentile power of the buzz band. */
export function bandPowers(mag: Float32Array, sampleRate: number): BandPowers {
  const binHz = sampleRate / (mag.length * 2);
  let main = 0;
  let count = 0;
  for (let k = Math.ceil(MIN_FREQ / binHz); k <= Math.floor(MAX_FREQ / binHz); k++) {
    main += mag[k] * mag[k];
    count++;
  }
  const high: number[] = [];
  const top = Math.min(mag.length - 1, Math.floor(BUZZ_HIGH_HZ / binHz));
  for (let k = Math.ceil(BUZZ_LOW_HZ / binHz); k <= top; k++) high.push(mag[k] * mag[k]);
  high.sort((a, b) => a - b);
  return { main: main / count, floor: high.length ? high[Math.floor(high.length * FLOOR_PERCENTILE)] : 0 };
}

/** Buzz level in dB from band powers and the room's noise floor (same units as `floor`). */
export function buzzDb(main: number, floor: number, noise = 0): number {
  const excess = floor - NOISE_HEADROOM * noise;
  if (main <= 0 || excess <= 0) return BUZZ_FLOOR_DB;
  return Math.max(BUZZ_FLOOR_DB, 10 * Math.log10(excess / main));
}

/**
 * Measures buzz on the newest slice of each analysed buffer and keeps track of the
 * room's noise floor from the quiet moments in between.
 */
export class BuzzAnalyser {
  sampleRate: number;
  size: number;
  span: number;
  noise: number | null;
  quietest: number;

  constructor(sampleRate: number) {
    this.sampleRate = sampleRate;
    this.size = buzzFrameSize(sampleRate);
    this.span = this.size / sampleRate;
    this.noise = null; // from quiet frames
    this.quietest = Infinity; // fallback until a quiet frame has been heard
  }

  /** @returns buzz level in dB, or null when this slice is too quiet to judge */
  measure(samples: Float32Array, gateDb: number, quiet: boolean): number | null {
    if (this.sampleRate < 2 * BUZZ_HIGH_HZ) return null; // the band isn't captured at all
    const mag = magnitudeSpectrum(samples.subarray(samples.length - this.size));
    const { main, floor } = bandPowers(mag, this.sampleRate);
    if (quiet) {
      this.noise = this.noise === null ? floor : this.noise + (floor - this.noise) * 0.1;
      return null;
    }
    this.quietest = Math.min(this.quietest, floor);
    if (bandLevelDb(mag, this.sampleRate) <= gateDb) return null;
    return buzzDb(main, floor, this.noise ?? this.quietest);
  }
}

/** Picks the buzz threshold from the player's own recent clean-sounding chords. */
export function buzzThreshold(baseline: number[], sensitivity: BuzzSensitivity): number {
  const level = BUZZ_SENSITIVITY[sensitivity] ?? BUZZ_SENSITIVITY.normal;
  if (baseline.length < BASELINE_MIN_SAMPLES) return Math.max(level.floor, LEARNING_THRESHOLD_DB);
  const sorted = [...baseline].sort((a, b) => a - b);
  const typical = sorted[Math.floor(sorted.length * 0.3)];
  return Math.max(level.floor, typical + level.margin);
}

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
