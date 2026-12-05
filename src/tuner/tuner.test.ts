import { expect, test } from 'vitest';
import { STRING_MIDI, STRING_NAMES } from '../common/chords/chords.ts';
import { detectPitch } from '../common/audio/pitch.ts';
import { Tuner, noteOf, midiToHz, hzToMidi, nearestString } from './tuner.ts';
import { strum, sine, mulberry32 } from '../common/audio/testing/synth.ts';
import type { StrumOptions } from '../common/audio/testing/synth.types.ts';
import type { Variant } from '../common/audio/testing/strums.types.ts';
import type { Heard, Reading } from './tuner.types.ts';

const centsOff = (hz: number, expected: number) => 1200 * Math.log2(hz / expected);

/** One open string plucked on its own, `offset` seconds after the pluck. */
function pluck(string: number, opts: StrumOptions = {}) {
  const frets = STRING_MIDI.map((_, s) => (s === string ? 0 : -1));
  return strum(frets, { length: 8192, seed: 20 + string, ...opts });
}

test('pitch: pure tones read to within half a cent', () => {
  for (const sampleRate of [44100, 48000]) {
    for (const hz of [65.41, 82.41, 110, 146.83, 196, 246.94, 329.63, 440, 987.77]) {
      const found = detectPitch(sine(hz, { sampleRate, length: 8192 }), sampleRate);
      if (!found) throw new Error(`${hz} Hz at ${sampleRate} Hz: nothing found`);
      const off = centsOff(found.hz, hz);
      expect(Math.abs(off) < 0.5, `${hz} Hz at ${sampleRate} Hz read ${off.toFixed(2)} cents off`).toBeTruthy();
    }
  }
});

// The synth's strings are slightly stiff, like real ones, so their upper harmonics run sharp:
// readings must follow the fundamental, even just after the pluck when those harmonics are loud.
test('pitch: every open string reads within 1.5 cents, in tune or not, on a thin mic', () => {
  const conditions: Variant[] = [
    { label: 'clean', opts: {} },
    { label: 'laptop mic (low cut 200 Hz)', opts: { lowCutHz: 200 } },
    { label: '25¢ flat, noisy', opts: { cents: -25, noiseDb: -45 } },
    { label: '40¢ sharp, ringing 1 s', opts: { cents: 40, offset: 1 } },
    { label: 'just plucked, pick scrape', opts: { offset: 0.03, pick: 0.6 } },
  ];
  let worst = 0;
  for (const sampleRate of [44100, 48000]) {
    for (const { label, opts } of conditions) {
      STRING_MIDI.forEach((midi, s) => {
        const expected = midiToHz(midi + (opts.cents ?? 0) / 100);
        const found = detectPitch(pluck(s, { sampleRate, ...opts }), sampleRate);
        if (!found) throw new Error(`${STRING_NAMES[s]} string, ${label}, ${sampleRate} Hz: nothing found`);
        const off = centsOff(found.hz, expected);
        worst = Math.max(worst, Math.abs(off));
        expect(Math.abs(off) < 1.5, `${STRING_NAMES[s]} string, ${label}, ${sampleRate} Hz: ${off.toFixed(1)} cents off`).toBeTruthy();
      });
    }
  }
  console.info(`worst reading ${worst.toFixed(2)} cents off`);
});

// A tuner that reads a shade flat or sharp on every string is out by that much on all of them.
test('pitch: no bias, on average, across the strings and through the ring', () => {
  const offs: number[] = [];
  STRING_MIDI.forEach((midi, s) => {
    for (let seed = 1; seed <= 6; seed++) {
      for (const offset of [0.05, 0.3, 1]) {
        const found = detectPitch(pluck(s, { sampleRate: 48000, length: 16384, seed, offset }), 48000);
        if (found) offs.push(centsOff(found.hz, midiToHz(midi)));
      }
    }
  });
  const mean = offs.reduce((a, b) => a + b, 0) / offs.length;
  expect(offs.length, 'every pluck read').toBe(108);
  expect(Math.abs(mean), `mean ${mean.toFixed(2)} cents`).toBeLessThan(0.5);
});

test('pitch: silence and noise have no pitch', () => {
  expect(detectPitch(new Float32Array(8192), 48000)).toEqual(null);
  const rand = mulberry32(5);
  const noise = Float32Array.from({ length: 8192 }, () => 0.1 * (2 * rand() - 1));
  expect(detectPitch(noise, 48000)).toEqual(null);
  expect(detectPitch(new Float32Array(512), 48000), 'too short').toEqual(null);
});

test('notes, cents and the nearest string', () => {
  expect(noteOf(440)).toEqual({ midi: 69, name: 'A', octave: 4, cents: 0 });
  const e2 = noteOf(82.41);
  expect([e2.name, e2.octave, Math.round(e2.cents)]).toEqual(['E', 2, 0]);
  const flatA = noteOf(435);
  expect([flatA.name, Math.round(flatA.cents)]).toEqual(['A', -20]);
  expect(Math.round(noteOf(432, 432).cents), 'A4 = 432 Hz reference').toEqual(0);
  expect(noteOf(midiToHz(61)).name).toEqual('C♯');
  expect(STRING_MIDI.map((midi) => nearestString(midi + 0.4))).toEqual([0, 1, 2, 3, 4, 5]);
  expect(nearestString(hzToMidi(92)), 'F♯2 is nearest the low E string').toEqual(0);
});

test('smooths readings, ignores glitches, marks strings tuned', () => {
  const tuner = new Tuner();
  const a2 = midiToHz(45);
  const at = (cents: number) => a2 * 2 ** (cents / 1200);
  let t = 0;
  const feed = (hz: number | null, seconds: number): Reading => {
    let state: Reading | null = null;
    for (const end = t + seconds; t < end - 1e-9; t += 0.04) state = tuner.update(hz, t);
    if (!state) throw new Error(`Nothing fed in ${seconds} s`);
    return state;
  };
  /** The same, for a note that must be heard. */
  const hear = (hz: number, seconds: number): Heard => {
    const state = feed(hz, seconds);
    if (!state.heard) throw new Error(`${hz.toFixed(1)} Hz not heard`);
    return state;
  };

  let state: Reading = hear(at(-12), 0.3);
  expect([state.heard, state.target, state.note.name, Math.round(state.cents)]).toEqual([true, 1, 'A', -12]);
  expect(!state.inTune && !state.tuned.has(1)).toBeTruthy();

  state = tuner.update(at(1200 - 12), (t += 0.04)); // one reading an octave up
  if (!state.heard) throw new Error('Not heard');
  expect(Math.round(state.cents), 'a single octave glitch is ignored').toEqual(-12);

  state = hear(at(2), 0.7);
  expect(state.inTune && state.tuned.has(1), 'held in tune for half a second: marked tuned').toBeTruthy();
  expect(Math.abs(state.cents - 2) < 0.01).toBeTruthy();

  state = feed(at(30), 0.3);
  expect(state.tuned.has(1), 'a moment off does not unmark it').toBeTruthy();
  state = feed(at(30), 0.4);
  expect(!state.tuned.has(1), 'drifting off for half a second unmarks it').toBeTruthy();

  tuner.lock(0);
  state = hear(at(0), 0.32); // long enough for the last +30 cents readings to leave the average
  expect([state.target, Math.round(state.cents)], 'locked to low E: A2 is 5 semitones sharp').toEqual([0, 500]);
  tuner.lock(null);

  state = feed(null, 0.4);
  expect(state.heard, 'short gaps keep the reading').toBeTruthy();
  state = feed(null, 0.4);
  expect(state.heard, 'cleared after silence').toEqual(false);

  state = hear(midiToHz(64), 0.2);
  expect([state.target, state.note.octave], 'a new string after silence is picked up straight away').toEqual([5, 4]);
  tuner.setA4(442);
  state = hear(442, 0.2);
  expect([state.target, state.tuned.size], 'new reference: tuned marks cleared').toEqual([5, 0]);
  expect(Math.abs(state.cents - 500) < 0.01, 'cents measured against the new reference').toBeTruthy();
});

test('a wavering pitch wavers far less on the needle, and a new string still takes over in a moment', () => {
  // A2 read ±8 cents at random (±4.6 cents spread), an octave glitch now and then, then D3 from frame 60.
  const tuner = new Tuner();
  const rand = mulberry32(7);
  const shown: number[] = [];
  let followed: number | null = null;
  for (let i = 0; i < 80; i++) {
    const midi = i < 60 ? 45 : 50;
    const glitch = i < 60 && i % 13 === 12 ? 12 : 0;
    const state = tuner.update(midiToHz(midi + glitch + (rand() - 0.5) * 0.16), i * 0.04);
    if (!state.heard) throw new Error(`nothing heard at frame ${i}`);
    if (i >= 15 && i < 60) shown.push(state.cents);
    if (i >= 60 && followed === null && state.target === 2) followed = (i - 59) * 0.04;
  }
  const mean = shown.reduce((a, b) => a + b, 0) / shown.length;
  const spread = Math.sqrt(shown.reduce((a, b) => a + (b - mean) ** 2, 0) / shown.length);
  expect(spread, 'cents spread on the needle').toBeLessThan(2);
  expect(shown.every((c) => Math.abs(c) < 100), 'octave glitches never show').toBe(true);
  expect(followed, 'seconds for a new string to take over').toBe(0.12);
});
