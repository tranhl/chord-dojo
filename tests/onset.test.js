import { test, assert, assertEqual } from './harness.js';
import { CHORD_MAP } from '../js/chords.js';
import { magnitudeSpectrum } from '../js/fft.js';
import { bandLevelDb } from '../js/chroma.js';
import { OnsetDetector } from '../js/listener.js';
import { strum, mulberry32 } from './synth.js';

const SR = 48000;
const WINDOW = 16384;
const HOP = 1920; // 40 ms

const ring = (id, seed, seconds) => strum(CHORD_MAP.get(id).frets, { sampleRate: SR, length: SR * seconds, offset: 0, seed });

/** Mixes strums into one recording: [{ id, at, gain }], each left to ring. */
function record(seconds, strums) {
  const out = new Float32Array(SR * seconds);
  for (const { id, at, gain = 1 } of strums) {
    const start = Math.round(at * SR);
    const sound = ring(id, start % 97, seconds);
    for (let i = start; i < out.length; i++) out[i] += gain * sound[i - start];
  }
  return out;
}

/** Runs the detector as the listener does: every 40 ms over the newest window. Returns onset times. */
function onsets(audio) {
  const detector = new OnsetDetector(SR);
  const found = [];
  for (let end = WINDOW; end <= audio.length; end += HOP) {
    const window = audio.subarray(end - WINDOW, end);
    const voiced = bandLevelDb(magnitudeSpectrum(window), SR) > -50;
    if (detector.detect(window, end / SR, voiced)) found.push(end / SR);
  }
  return found;
}

const near = (found, at) => found.filter((t) => t >= at && t < at + 0.1);

test('onsets: one per strum, from silence and over a ringing chord', () => {
  const found = onsets(record(4, [{ id: 'Am', at: 0.6 }, { id: 'Dm', at: 1.8 }, { id: 'C', at: 3.0, gain: 0.5 }]));
  assertEqual(found.length, 3, `onsets at ${found.map((t) => t.toFixed(2)).join(', ')}`);
  for (const at of [0.6, 1.8, 3.0]) assertEqual(near(found, at).length, 1, `no onset within 0.1 s of the strum at ${at} s`);
});

test('onsets: a chord ringing out is not a strum', () => {
  assertEqual(onsets(record(3, [{ id: 'G', at: 0.4 }])).filter((t) => t > 0.55), []);
});

test('onsets: a soft strum over a loud chord, and not the hiss of a noisy room', () => {
  const found = onsets(record(3, [{ id: 'C', at: 0.4 }, { id: 'G', at: 1.6, gain: 0.3 }]));
  assertEqual(near(found, 1.6).length, 1, `onsets at ${found.map((t) => t.toFixed(2)).join(', ')}`);
  assertEqual(found.filter((t) => t > 0.55 && (t < 1.6 || t > 1.75)), [], 'a ringing chord set one off');

  const noisy = record(3, [{ id: 'Am', at: 0.4 }]);
  const rand = mulberry32(9);
  for (let i = 0; i < noisy.length; i++) noisy[i] += 0.006 * (2 * rand() - 1); // about −35 dB below the chord
  assertEqual(onsets(noisy).filter((t) => t > 0.55), []);
});
