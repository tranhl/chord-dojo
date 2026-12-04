/** Test helpers: a synthesized guitar, and a seeded random number generator. The unit tests use them, and so does the end-to-end tests' fake microphone (e2e/fake-mic.ts). */
import { STRING_MIDI } from '../../chords/chords.ts';
import type { AmpOptions, SineOptions, StrumOptions } from './synth.types.ts';

export function mulberry32(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Additive model of a strummed chord. Each string is a damped, slightly inharmonic
 * harmonic series shaped by where it was plucked. Returns `length` samples starting
 * `offset` seconds after the first (lowest) string is struck.
 *
 * Options mimic real-world mess: tuning offset (cents), a laptop-style low cut,
 * background noise, muted strings, uneven string volumes, pick scrape (`pick`),
 * playing volume (`level`), fret buzz on some strings (`buzz`, `buzzAmount`), an
 * acoustic guitar's body thumping as the strum lands (`body`), open strings left out of the
 * chord ringing along quietly (`ringAlong`), and an electric guitar's amp (`drive`,
 * `cabHz`: see amp()).
 */
export function strum(
  frets: number[],
  {
    sampleRate = 48000,
    offset = 0.15,
    length = 16384,
    strumMs = 10,
    cents = 0,
    noiseDb = -60,
    seed = 1,
    lowCutHz = 0,
    muted = [],
    maxHarmonic = 24,
    level = 1,
    pick = 0,
    buzz = [],
    buzzAmount = 1,
    drive = 0,
    cabHz = 0,
    body = 0,
    ringAlong = [],
  }: StrumOptions = {},
): Float32Array {
  const rand = mulberry32(seed);
  const out = new Float32Array(length);
  const string = new Float32Array(length);
  frets.forEach((fret, s) => {
    const gain = 0.5 + 0.5 * rand();
    const pluck = 0.1 + 0.12 * rand();
    const inharmonicity = 0.00005 + 0.0001 * rand();
    if (fret < 0 || muted.includes(s)) return;
    const f0 = 440 * 2 ** ((STRING_MIDI[s] + fret - 69 + cents / 100) / 12);
    const sinceStrike = offset - (s * strumMs) / 1000;
    string.fill(0);
    const fundamental = gain * Math.abs(Math.sin(Math.PI * pluck));
    for (let h = 1; h <= maxHarmonic; h++) {
      const fh = h * f0 * Math.sqrt(1 + inharmonicity * h * h);
      if (fh > sampleRate / 2 - 500) break;
      let amp = (gain * Math.abs(Math.sin(Math.PI * h * pluck))) / h;
      if (lowCutHz && fh < lowCutHz) amp *= (fh / lowCutHz) ** 2;
      const decay = 0.8 + 0.5 * h;
      const phase = rand() * 2 * Math.PI;
      for (let i = 0; i < length; i++) {
        const t = sinceStrike + i / sampleRate;
        if (t < 0) continue;
        string[i] += amp * Math.exp(-decay * t) * Math.sin(2 * Math.PI * fh * t + phase);
      }
    }
    // Extra randomness comes from its own generator so these options never shift the base sound.
    const noise = mulberry32(seed * 7919 + s * 131 + 17);
    if (buzz.includes(s)) {
      // The string slaps a fret on one side of each cycle while it swings wider than the
      // gap (until it has decayed to about a fifth): the swing is cut short and each contact rattles.
      const gap = 0.25 * fundamental;
      for (let i = 0; i < length; i++) {
        const contact = string[i] - gap;
        if (contact <= 0) continue;
        string[i] = gap + contact * 0.2 + buzzAmount * contact * 3 * (2 * noise() - 1);
      }
    }
    if (pick) {
      // Pick scrape: a few milliseconds of noise as each string is struck.
      for (let i = 0; i < length; i++) {
        const t = sinceStrike + i / sampleRate;
        if (t >= 0 && t < 0.015) string[i] += pick * gain * Math.exp(-t / 0.004) * (2 * noise() - 1);
      }
    }
    for (let i = 0; i < length; i++) out[i] += string[i];
  });
  // An acoustic's body thumps as the strum lands: its air (≈110 Hz) and top (≈200 Hz)
  // resonances, as loud as a string at first, dying away within half a second.
  if (body) {
    for (const [hz, gain, tau] of [
      [110, 0.8, 0.2],
      [198, 0.6, 0.12],
    ]) {
      for (let i = 0; i < length; i++) {
        const t = offset + i / sampleRate;
        if (t >= 0) out[i] += body * gain * Math.exp(-t / tau) * Math.sin(2 * Math.PI * hz * t);
      }
    }
  }
  // Open strings left out of the chord, ringing along quietly (set off by the others, or brushed).
  const along = mulberry32(seed * 104729 + 3);
  for (const s of ringAlong) {
    const f0 = 440 * 2 ** ((STRING_MIDI[s] - 69 + cents / 100) / 12);
    const sinceStrike = offset - (s * strumMs) / 1000;
    for (let h = 1; h <= maxHarmonic && h * f0 < sampleRate / 2 - 500; h++) {
      const amp = (0.12 * Math.abs(Math.sin(Math.PI * h * 0.15))) / h;
      const decay = 0.8 + 0.5 * h;
      const phase = along() * 2 * Math.PI;
      for (let i = 0; i < length; i++) {
        const t = sinceStrike + i / sampleRate;
        if (t >= 0) out[i] += amp * Math.exp(-decay * t) * Math.sin(2 * Math.PI * h * f0 * t + phase);
      }
    }
  }
  const noiseAmp = 10 ** (noiseDb / 20) * Math.sqrt(3);
  for (let i = 0; i < length; i++) out[i] *= 0.2 * level;
  amp(out, { sampleRate, drive, cabHz });
  for (let i = 0; i < length; i++) out[i] += noiseAmp * (2 * rand() - 1);
  return out;
}

/**
 * An electric guitar amp, in place: `drive` > 0 overdrives it (soft clipping, which
 * squashes the dynamics and adds the intermodulation notes that make distortion sound
 * the way it does: about 2 is crunch, 10 high gain), and `cabHz` is where the speaker
 * cabinet rolls the top end off (two second-order low-passes).
 */
export function amp(samples: Float32Array, { sampleRate = 48000, drive = 0, cabHz = 0 }: AmpOptions = {}): Float32Array {
  if (drive > 0) for (let i = 0; i < samples.length; i++) samples[i] = 0.25 * Math.tanh(drive * samples[i]);
  if (cabHz > 0) {
    lowPass(samples, sampleRate, cabHz);
    lowPass(samples, sampleRate, cabHz);
  }
  return samples;
}

function lowPass(x: Float32Array, sampleRate: number, hz: number): void {
  const w = (2 * Math.PI * hz) / sampleRate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / Math.SQRT2;
  const b0 = (1 - cos) / 2 / (1 + alpha);
  const b1 = (1 - cos) / (1 + alpha);
  const a1 = (-2 * cos) / (1 + alpha);
  const a2 = (1 - alpha) / (1 + alpha);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const y = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = y;
    x[i] = y;
  }
}

export function sine(freq: number, { sampleRate = 48000, length = 8192, amplitude = 1 }: SineOptions = {}): Float32Array {
  return Float32Array.from({ length }, (_, i) => amplitude * Math.sin((2 * Math.PI * freq * i) / sampleRate));
}
