/**
 * Plays notes one after another, plucked on one string: for a lesson to let the player hear
 * what it asks for, in the guitar tone picked in Settings. Each note is a Karplus–Strong string:
 * a burst of noise going round a delay line one period long, smoothed a little each time round,
 * so it starts bright and mellows as it rings, as a plucked string does. A new note on the string
 * stops the one before. The microphone hears them too, so a lesson playing notes ignores what it
 * hears until they've died away (see playNotes's return).
 */
import type { ToneName } from './chroma.types.ts';
import type { PlayOptions, PluckOptions, Voice } from './notes.types.ts';

/**
 * Each tone's voice. An electric guitar's strings ring on longer than an acoustic's, and its amp
 * takes the top off; driven hard, it squashes each note flat and loud.
 */
export const VOICES: Record<ToneName, Voice> = {
  acoustic: { soften: 0.12, ring: 3, drive: 0, cutHz: 0, level: 0.7 },
  clean: { soften: 0.08, ring: 5, drive: 0, cutHz: 3200, level: 0.55 },
  distorted: { soften: 0.1, ring: 6, drive: 12, cutHz: 3800, level: 0.16 },
};

/** One note at `hz`, plucked: `seconds` of samples, at most 1 loud. */
export function pluck(
  hz: number,
  sampleRate: number,
  { seconds = 1.5, ring = 3, soften = 0.12, random = Math.random }: PluckOptions = {},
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
    soft += soften * (random() * 2 - 1 - soft);
    noise[i] = softer += soften * (soft - softer);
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

/** A drive's transfer curve: soft clipping, harder as `drive` goes up. */
function driveCurve(drive: number): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(drive * ((2 * i) / (curve.length - 1) - 1)) / Math.tanh(drive);
  return curve;
}

/** Where the notes go in on their way to `out`: for an electric guitar, through its amp. */
function amp(ctx: BaseAudioContext, { drive, cutHz }: Voice, out: AudioNode): AudioNode {
  let input = out;
  if (cutHz) {
    const speaker = ctx.createBiquadFilter();
    speaker.type = 'lowpass';
    speaker.frequency.value = cutHz;
    speaker.Q.value = 0.7;
    speaker.connect(input);
    input = speaker;
  }
  if (drive) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = driveCurve(drive);
    shaper.oversample = '4x';
    shaper.connect(input);
    input = shaper;
  }
  return input;
}

/**
 * Plays `midis` from now, `gap` seconds apart, at `volume` (0–1), in `tone`. Returns when
 * (AudioContext time) the last has died away.
 */
export function playNotes(
  ctx: AudioContext,
  midis: number[],
  { gap = 0.45, volume = 0.6, a4 = 440, hold = 1.2, tone = 'acoustic' }: PlayOptions = {},
): number {
  const voice = VOICES[tone];
  const start = ctx.currentTime + 0.05;
  const fade = 0.03; // each note is let go of this gently
  const out = ctx.createGain();
  out.gain.value = voice.level * volume;
  out.connect(ctx.destination);
  const input = amp(ctx, voice, out);
  midis.forEach((midi, i) => {
    const hz = a4 * 2 ** ((midi - 69) / 12);
    const seconds = (i === midis.length - 1 ? hold : gap) + fade;
    const samples = pluck(hz, ctx.sampleRate, { seconds, ring: voice.ring, soften: voice.soften });
    const fadeLength = Math.round(ctx.sampleRate * fade);
    for (let k = 0; k < fadeLength; k++) samples[samples.length - 1 - k] *= k / fadeLength;
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.copyToChannel(samples, 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(input);
    source.start(start + i * gap);
  });
  return start + (midis.length - 1) * gap + hold + fade;
}
