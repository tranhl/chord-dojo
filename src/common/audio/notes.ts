/**
 * Plays notes one after another, plucked on one string: for a lesson to let the player hear
 * what it asks for. Each note is a Karplus–Strong string: a burst of noise going round a delay
 * line one period long, smoothed a little each time round, so it starts bright and mellows as
 * it rings, as a plucked string does. A new note on the string stops the one before. The
 * microphone hears them too, so a lesson playing notes ignores what it hears until they've died
 * away (see playNotes's return).
 */
import type { PlayOptions, PluckOptions } from './notes.types.ts';

/** How much of each new noise sample the pluck takes in: lower is a softer, warmer pluck. */
const SOFTEN = 0.12;

/** One note at `hz`, plucked: `seconds` of samples, at most 1 loud. */
export function pluck(
  hz: number,
  sampleRate: number,
  { seconds = 1.5, ring = 3, random = Math.random }: PluckOptions = {},
): Float32Array<ArrayBuffer> {
  // Round the loop once a period: whole samples in the line, half a sample in the smoothing,
  // and the fraction left over in an all-pass filter, so the note is in tune.
  const period = sampleRate / hz;
  let length = Math.floor(period - 0.5);
  let fraction = period - 0.5 - length;
  if (fraction < 0.1) {
    length -= 1;
    fraction += 1;
  }
  const allPass = (1 - fraction) / (1 + fraction);
  const loss = 10 ** (-3 / (ring * hz)); // down 60 dB in `ring` seconds

  // The pluck: noise, softened twice over (a fingertip or a pick, not a blade), plucked a
  // fifth of the way along.
  const noise = new Float32Array(length);
  let soft = 0;
  let softer = 0;
  for (let i = 0; i < length; i++) {
    soft += SOFTEN * (random() * 2 - 1 - soft);
    noise[i] = softer += SOFTEN * (soft - softer);
  }
  const at = Math.round(length / 5);
  const line = noise.map((x, i) => x - (i >= at ? noise[i - at] : 0));
  const mean = line.reduce((sum, x) => sum + x, 0) / length;
  for (let i = 0; i < length; i++) line[i] -= mean;

  const out = new Float32Array(Math.round(sampleRate * seconds));
  let previous = 0;
  let passIn = 0;
  let passOut = 0;
  let peak = 0;
  for (let t = 0, i = 0; t < out.length; t++, i = i + 1 === length ? 0 : i + 1) {
    const x = line[i];
    out[t] = x;
    peak = Math.max(peak, Math.abs(x));
    const smoothed = loss * 0.5 * (x + previous);
    previous = x;
    passOut = allPass * smoothed + passIn - allPass * passOut;
    passIn = smoothed;
    line[i] = passOut;
  }
  if (peak > 0) for (let t = 0; t < out.length; t++) out[t] /= peak;
  return out;
}

/**
 * Plays `midis` from now, `gap` seconds apart, at `volume` (0–1). Returns when (AudioContext
 * time) the last has died away.
 */
export function playNotes(
  ctx: AudioContext,
  midis: number[],
  { gap = 0.45, volume = 0.6, a4 = 440, hold = 1.2 }: PlayOptions = {},
): number {
  const start = ctx.currentTime + 0.05;
  const fade = 0.03; // each note is let go of this gently
  const out = ctx.createGain();
  out.gain.value = 0.7 * volume;
  out.connect(ctx.destination);
  midis.forEach((midi, i) => {
    const hz = a4 * 2 ** ((midi - 69) / 12);
    const seconds = (i === midis.length - 1 ? hold : gap) + fade;
    const samples = pluck(hz, ctx.sampleRate, { seconds });
    const fadeLength = Math.round(ctx.sampleRate * fade);
    for (let k = 0; k < fadeLength; k++) samples[samples.length - 1 - k] *= k / fadeLength;
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.copyToChannel(samples, 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(out);
    source.start(start + i * gap);
  });
  return start + (midis.length - 1) * gap + hold + fade;
}
