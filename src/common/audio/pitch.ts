import type { Period, Pitch, PitchOptions } from './pitch.types.ts';

/**
 * The pitch of a single note, by YIN (de Cheveigné & Kawahara, 2002): find the shortest lag
 * at which the waveform nearly repeats itself. It measures the period of the whole waveform
 * rather than looking for the loudest frequency, so a low string still reads at its true
 * pitch on a mic that barely picks up its fundamental, and a strong second harmonic
 * doesn't make it jump an octave.
 *
 * A real string is slightly stiff, so its upper harmonics run a little sharp and pull the
 * period short: by several cents just after the pluck, while they're loud. So the first
 * estimate is refined on a copy filtered down to the lowest two or three harmonics, which
 * is the pitch the string is tuned by.
 *
 * @param samples mono audio, newest last; only the newest `window + 1/minHz` seconds are used
 * @returns { hz, clarity } (clarity 0–1, 1 = perfectly periodic), or null if no clear pitch
 */
export function detectPitch(
  samples: Float32Array,
  sampleRate: number,
  { minHz = 60, maxHz = 1100, window = 0.045, threshold = 0.15, maxAperiodicity = 0.35 }: PitchOptions = {},
): Pitch | null {
  const maxLag = Math.ceil(sampleRate / minHz);
  const minLag = Math.max(2, Math.floor(sampleRate / maxHz));
  const size = Math.round(sampleRate * window);
  const length = size + maxLag + 2;
  if (samples.length < length) return null;
  const x = samples.subarray(samples.length - length);

  const coarse = yin(x, size, minLag, maxLag, threshold, maxAperiodicity);
  if (!coarse) return null;

  // Keep the fundamental and the next harmonic or two; filter a little extra first so the
  // filter has settled by the part that is measured.
  const warmUp = Math.min(samples.length - length, Math.round(sampleRate * 0.02));
  const filtered = lowPass(samples.subarray(samples.length - length - warmUp), (2 * sampleRate) / coarse.lag, sampleRate);
  const lo = Math.max(2, Math.floor(coarse.lag / 1.06));
  const hi = Math.min(maxLag, Math.ceil(coarse.lag * 1.06));
  const fine = yin(filtered.subarray(warmUp), size, lo, hi, -1, maxAperiodicity);
  const lag = fine?.lag ?? coarse.lag;
  return { hz: sampleRate / lag, clarity: coarse.clarity };
}

/**
 * The YIN period search over lags minLag…maxLag. With threshold < 0 it takes the deepest
 * dip in the range instead of the first one below the threshold.
 * @returns { lag (fractional samples), clarity } or null
 */
function yin(x: Float32Array, size: number, minLag: number, maxLag: number, threshold: number, maxAperiodicity: number): Period | null {
  // Squared difference between the waveform and itself shifted by each lag.
  const diff = new Float64Array(maxLag + 2);
  for (let lag = 1; lag <= maxLag + 1; lag++) {
    let sum = 0;
    for (let i = 0; i < size; i++) {
      const d = x[i] - x[i + lag];
      sum += d * d;
    }
    diff[lag] = sum;
  }

  // Normalised by the running mean, so the dip at the true period stands out below 1
  // whatever the level, and the trivial match at lag 0 is ruled out.
  const norm = new Float64Array(maxLag + 2);
  norm[0] = 1;
  let running = 0;
  for (let lag = 1; lag <= maxLag + 1; lag++) {
    running += diff[lag];
    norm[lag] = running > 0 ? (diff[lag] * lag) / running : 1;
  }

  // The first dip below the threshold is the period (a later, deeper one is a multiple of it).
  let lag = -1;
  for (let t = minLag; t <= maxLag && threshold > 0; t++) {
    if (norm[t] < threshold) {
      while (t < maxLag && norm[t + 1] < norm[t]) t++;
      lag = t;
      break;
    }
  }
  if (lag < 0) {
    let best = minLag;
    for (let t = minLag + 1; t <= maxLag; t++) if (norm[t] < norm[best]) best = t;
    if (norm[best] > maxAperiodicity) return null;
    lag = best;
  }

  // The true period falls between samples: fit a parabola through the dip.
  const a = diff[lag - 1];
  const b = diff[lag];
  const c = diff[lag + 1];
  const curve = a - 2 * b + c;
  const shift = curve > 0 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * curve))) : 0;
  return { lag: lag + shift, clarity: Math.max(0, 1 - norm[lag]) };
}

/** Two cascaded Butterworth low-pass biquads (24 dB per octave). */
function lowPass(input: Float32Array, cutoff: number, sampleRate: number): Float32Array {
  const w0 = (2 * Math.PI * Math.min(cutoff, 0.45 * sampleRate)) / sampleRate;
  const alpha = Math.sin(w0) / Math.SQRT2;
  const cos = Math.cos(w0);
  const a0 = 1 + alpha;
  const b0 = (1 - cos) / 2 / a0;
  const b1 = (1 - cos) / a0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  let out = input;
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(out.length);
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < out.length; i++) {
      const x0 = out[i];
      const y0 = b0 * x0 + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
      next[i] = y0;
      x2 = x1;
      x1 = x0;
      y2 = y1;
      y1 = y0;
    }
    out = next;
  }
  return out;
}
