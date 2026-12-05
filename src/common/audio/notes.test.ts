import { expect, test } from 'vitest';
import { detectPitch } from './pitch.ts';
import { mulberry32 } from './testing/synth.ts';
import { pluck, VOICES } from './notes.ts';

const hzOf = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const rms = (x: Float32Array) => Math.sqrt(x.reduce((sum, v) => sum + v * v, 0) / x.length);

test('notes: a plucked note is in tune, from the low E to the top of the neck, in every tone', () => {
  for (const [tone, { ring, soften }] of Object.entries(VOICES)) {
    for (const sampleRate of [44100, 48000]) {
      for (let midi = 40; midi <= 76; midi += 3) {
        const samples = pluck(hzOf(midi), sampleRate, { seconds: 0.4, ring, soften, random: mulberry32(midi) });
        const found = detectPitch(samples, sampleRate);
        if (!found) throw new Error(`${tone}, MIDI ${midi} at ${sampleRate} Hz: no pitch`);
        const cents = 1200 * Math.log2(found.hz / hzOf(midi));
        expect(Math.abs(cents), `${tone}, MIDI ${midi} at ${sampleRate} Hz is ${cents.toFixed(1)} cents off`).toBeLessThan(3);
      }
    }
  }
});

test('notes: a plucked note peaks at 1 and dies away over its ring', () => {
  const sampleRate = 48000;
  const second = (samples: Float32Array, at: number) => samples.subarray(at * sampleRate, (at + 0.1) * sampleRate);
  const short = pluck(hzOf(43), sampleRate, { seconds: 2, ring: 1, random: mulberry32(1) });
  const long = pluck(hzOf(43), sampleRate, { seconds: 2, ring: 3, random: mulberry32(1) });
  expect(Math.max(...short.map(Math.abs))).toBeCloseTo(1, 5);
  expect(rms(second(short, 1.8))).toBeLessThan(rms(second(short, 0)) / 100);
  expect(rms(second(long, 1.8)), 'a longer ring is still sounding').toBeGreaterThan(rms(second(short, 1.8)) * 10);
});
