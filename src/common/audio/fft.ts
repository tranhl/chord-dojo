/** Radix-2 FFT with cached plans (bit-reversal table, twiddles, Hann window). */
import type { FftPlan } from './fft.types.ts';

const plans = new Map<number, FftPlan>();

function getPlan(n: number): FftPlan {
  let plan = plans.get(n);
  if (plan) return plan;
  const levels = Math.log2(n);
  if (!Number.isInteger(levels)) throw new Error(`FFT size must be a power of two, got ${n}`);

  const reverse = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let bit = 0, x = i; bit < levels; bit++, x >>>= 1) r = (r << 1) | (x & 1);
    reverse[i] = r;
  }
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = Math.sin((2 * Math.PI * i) / n);
  }
  const window = new Float64Array(n);
  let windowSum = 0;
  for (let i = 0; i < n; i++) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
    windowSum += window[i];
  }
  plan = { reverse, cos, sin, window, windowSum, re: new Float64Array(n), im: new Float64Array(n) };
  plans.set(n, plan);
  return plan;
}

/** In-place forward FFT of (re, im). Both arrays must have the plan's length. */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  const { reverse, cos, sin } = getPlan(n);
  for (let i = 0; i < n; i++) {
    const j = reverse[i];
    if (j > i) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let j = 0, k = 0; j < half; j++, k += step) {
        const a = start + j;
        const b = a + half;
        const tre = re[b] * cos[k] + im[b] * sin[k];
        const tim = im[b] * cos[k] - re[b] * sin[k];
        re[b] = re[a] - tre;
        im[b] = im[a] - tim;
        re[a] += tre;
        im[a] += tim;
      }
    }
  }
}

/**
 * Hann-windowed magnitude spectrum (bins 0 … n/2 − 1), scaled so a sine of
 * amplitude A centred on a bin reads A.
 */
export function magnitudeSpectrum(samples: Float32Array): Float32Array {
  const n = samples.length;
  const plan = getPlan(n);
  const { re, im, window, windowSum } = plan;
  for (let i = 0; i < n; i++) {
    re[i] = samples[i] * window[i];
    im[i] = 0;
  }
  fft(re, im);
  const scale = 2 / windowSum;
  const out = new Float32Array(n / 2);
  for (let k = 0; k < n / 2; k++) out[k] = Math.hypot(re[k], im[k]) * scale;
  return out;
}
