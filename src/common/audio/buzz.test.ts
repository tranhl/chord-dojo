import { expect, test } from 'vitest';
import { chordOf } from '../chords/chords.ts';
import { BuzzAnalyser, BUZZ_SENSITIVITY, LEARNING_THRESHOLD_DB, buzzThreshold, median } from './buzz.ts';
import { strum } from './testing/synth.ts';
import type { Chord } from '../chords/chords.types.ts';
import type { StrumOptions } from './testing/synth.types.ts';

const SR = 48000;
const HOP = 0.04;
const BEGINNER = ['C', 'G', 'D', 'Em', 'Am', 'A', 'E', 'Dm'].map((id) => chordOf(id));
const CONDITIONS = [
  { label: 'quiet room', opts: {} },
  { label: 'noisy room', opts: { noiseDb: -45 } },
  { label: 'soft playing, laptop mic', opts: { level: 0.3, lowCutHz: 200 } },
  { label: 'bright strings', opts: { maxHarmonic: 48 } },
];

/** An analyser that has already heard a moment of the room's background noise. */
function analyserFor(opts: StrumOptions) {
  const analyser = new BuzzAnalyser(SR);
  const room = strum([-1, -1, -1, -1, -1, -1], { sampleRate: SR, offset: 0, length: SR / 2, seed: 99, ...opts });
  for (let t = 0.1; t < 0.5; t += HOP) analyser.measure(room.subarray(0, Math.round(t * SR)), -70, true);
  return analyser;
}

/** The window's typical buzz level, measured the way the app does: a reading every 40 ms. */
function windowBuzz(samples: Float32Array, analyser: BuzzAnalyser, from: number, to: number) {
  const readings = [];
  for (let t = from; t < to; t += HOP) {
    const db = analyser.measure(samples.subarray(0, Math.round(t * SR)), -70, false);
    if (db != null) readings.push(db);
  }
  return median(readings);
}

function measure(chord: Chord, opts: StrumOptions, extra: StrumOptions = {}) {
  const x = strum(chord.frets, { sampleRate: SR, offset: 0, length: Math.round(0.9 * SR), seed: 3, ...opts, ...extra });
  return windowBuzz(x, analyserFor(opts), 0.2, 0.9);
}

const playedStrings = (chord: Chord) => chord.frets.flatMap((f, s) => (f >= 0 ? [s] : []));

test('thresholds: learning, your own baseline, and the floor', () => {
  expect(buzzThreshold([], 'normal') === LEARNING_THRESHOLD_DB, 'learning threshold').toBeTruthy();
  expect(buzzThreshold(Array(10).fill(-60), 'normal') === -50, 'baseline + margin').toBeTruthy();
  expect(buzzThreshold(Array(10).fill(-90), 'normal') === BUZZ_SENSITIVITY.normal.floor, 'never below the floor').toBeTruthy();
  expect(buzzThreshold(Array(10).fill(-60), 'picky') < buzzThreshold(Array(10).fill(-60), 'relaxed'), 'picky is lower').toBeTruthy();
});

test('clean strums are not flagged, buzzing strings are', () => {
  const problems = [];
  const lines = [];
  for (const { label, opts } of CONDITIONS) {
    const clean = [];
    const buzz = [];
    const light = [];
    for (const chord of BEGINNER) {
      const strings = playedStrings(chord);
      clean.push(measure(chord, opts));
      // One string buzzing: a different one per chord, from the bass to the treble.
      buzz.push(measure(chord, opts, { buzz: [strings[clean.length % strings.length]] }));
      light.push(measure(chord, opts, { buzz: [strings[(clean.length + 2) % strings.length]], buzzAmount: 0.3 }));
    }
    const worstClean = Math.max(...clean);
    const quietestBuzz = Math.min(...buzz);
    lines.push(`${label}: clean ≤ ${worstClean.toFixed(0)} dB, buzz ≥ ${quietestBuzz.toFixed(0)} dB, light buzz ≥ ${Math.min(...light).toFixed(0)} dB`);
    if (worstClean > BUZZ_SENSITIVITY.picky.floor) problems.push(`${label}: a clean strum reads ${worstClean.toFixed(1)} dB`);
    if (quietestBuzz <= BUZZ_SENSITIVITY.relaxed.floor) problems.push(`${label}: a buzzing strum reads only ${quietestBuzz.toFixed(1)} dB`);
    const missedLight = light.filter((db) => db <= BUZZ_SENSITIVITY.picky.floor).length;
    if (missedLight > 1) problems.push(`${label}: ${missedLight}/8 light buzzes missed on Picky`);
  }
  console.info(lines.join('\n'));
  expect(problems.length === 0, problems.join('\n')).toBeTruthy();
});

test('pick scrape and high clicks over four strums are not mistaken for buzz', () => {
  const beat = 0.6;
  const length = Math.round(4 * beat * SR);
  const chord = chordOf('G');
  const x = new Float32Array(length);
  for (let b = 0; b < 4; b++) {
    const s = strum(chord.frets, { sampleRate: SR, offset: -b * beat, length, seed: 3 + b, pick: 0.8, noiseDb: -90 });
    for (let i = 0; i < length; i++) x[i] += s[i];
    // A loud 2 kHz click on every beat, as heard through laptop speakers.
    const start = Math.round(b * beat * SR);
    for (let i = 0; i < 0.05 * SR; i++) x[start + i] += 0.3 * Math.exp(-i / (0.006 * SR)) * Math.sin((2 * Math.PI * 2000 * i) / SR);
  }
  const db = windowBuzz(x, analyserFor({ noiseDb: -90 }), 0.15, 4 * beat - 0.03);
  console.info(`typical level with pick noise and clicks: ${db.toFixed(1)} dB`);
  expect(db <= BUZZ_SENSITIVITY.picky.floor, `read as ${db.toFixed(1)} dB`).toBeTruthy();
});
