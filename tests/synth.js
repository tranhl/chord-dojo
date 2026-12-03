import { STRING_MIDI } from '../js/chords.js';

export function mulberry32(seed) {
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
 * playing volume (`level`), and fret buzz on some strings (`buzz`, `buzzAmount`).
 */
export function strum(
  frets,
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
  } = {},
) {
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
  const noiseAmp = 10 ** (noiseDb / 20) * Math.sqrt(3);
  for (let i = 0; i < length; i++) out[i] = out[i] * 0.2 * level + noiseAmp * (2 * rand() - 1);
  return out;
}

export function sine(freq, { sampleRate = 48000, length = 8192, amplitude = 1 } = {}) {
  return Float32Array.from({ length }, (_, i) => amplitude * Math.sin((2 * Math.PI * freq * i) / sampleRate));
}
