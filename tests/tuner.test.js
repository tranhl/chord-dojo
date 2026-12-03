import { test, assert, assertEqual, note } from './harness.js';
import { STRING_MIDI, STRING_NAMES } from '../js/chords.js';
import { detectPitch } from '../js/pitch.js';
import { Tuner, noteOf, midiToHz, hzToMidi, nearestString } from '../js/tuner.js';
import { strum, sine, mulberry32 } from './synth.js';

const centsOff = (hz, expected) => 1200 * Math.log2(hz / expected);

/** One open string plucked on its own, `offset` seconds after the pluck. */
function pluck(string, opts = {}) {
  const frets = STRING_MIDI.map((_, s) => (s === string ? 0 : -1));
  return strum(frets, { length: 8192, seed: 20 + string, ...opts });
}

test('pitch: pure tones read to within half a cent', () => {
  for (const sampleRate of [44100, 48000]) {
    for (const hz of [65.41, 82.41, 110, 146.83, 196, 246.94, 329.63, 440, 987.77]) {
      const found = detectPitch(sine(hz, { sampleRate, length: 8192 }), sampleRate);
      assert(found, `${hz} Hz at ${sampleRate} Hz: nothing found`);
      const off = centsOff(found.hz, hz);
      assert(Math.abs(off) < 0.5, `${hz} Hz at ${sampleRate} Hz read ${off.toFixed(2)} cents off`);
    }
  }
});

// The synth's strings are slightly stiff, like real ones, so their upper harmonics run sharp:
// readings must follow the fundamental, even just after the pluck when those harmonics are loud.
test('pitch: every open string reads within 1.5 cents, in tune or not, on a thin mic', () => {
  const conditions = [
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
        assert(found, `${STRING_NAMES[s]} string, ${label}, ${sampleRate} Hz: nothing found`);
        const off = centsOff(found.hz, expected);
        worst = Math.max(worst, Math.abs(off));
        assert(Math.abs(off) < 1.5, `${STRING_NAMES[s]} string, ${label}, ${sampleRate} Hz: ${off.toFixed(1)} cents off`);
      });
    }
  }
  note(`worst reading ${worst.toFixed(2)} cents off`);
});

test('pitch: silence and noise have no pitch', () => {
  assertEqual(detectPitch(new Float32Array(8192), 48000), null);
  const rand = mulberry32(5);
  const noise = Float32Array.from({ length: 8192 }, () => 0.1 * (2 * rand() - 1));
  assertEqual(detectPitch(noise, 48000), null);
  assertEqual(detectPitch(new Float32Array(512), 48000), null, 'too short');
});

test('tuner: notes, cents and the nearest string', () => {
  assertEqual(noteOf(440), { midi: 69, name: 'A', octave: 4, cents: 0 });
  const e2 = noteOf(82.41);
  assertEqual([e2.name, e2.octave, Math.round(e2.cents)], ['E', 2, 0]);
  const flatA = noteOf(435);
  assertEqual([flatA.name, Math.round(flatA.cents)], ['A', -20]);
  assertEqual(Math.round(noteOf(432, 432).cents), 0, 'A4 = 432 Hz reference');
  assertEqual(noteOf(midiToHz(61)).name, 'C♯');
  assertEqual(STRING_MIDI.map((midi) => nearestString(midi + 0.4)), [0, 1, 2, 3, 4, 5]);
  assertEqual(nearestString(hzToMidi(92)), 0, 'F♯2 is nearest the low E string');
});

test('tuner: smooths readings, ignores glitches, marks strings tuned', () => {
  const tuner = new Tuner();
  const a2 = midiToHz(45);
  const at = (cents) => a2 * 2 ** (cents / 1200);
  let t = 0;
  const feed = (hz, seconds) => {
    let state;
    for (const end = t + seconds; t < end - 1e-9; t += 0.04) state = tuner.update(hz, t);
    return state;
  };

  let state = feed(at(-12), 0.3);
  assertEqual([state.heard, state.target, state.note.name, Math.round(state.cents)], [true, 1, 'A', -12]);
  assert(!state.inTune && !state.tuned.has(1));

  state = tuner.update(at(1200 - 12), (t += 0.04)); // one reading an octave up
  assertEqual(Math.round(state.cents), -12, 'a single octave glitch is ignored');

  state = feed(at(2), 0.7);
  assert(state.inTune && state.tuned.has(1), 'held in tune for half a second: marked tuned');
  assert(Math.abs(state.cents - 2) < 0.01);

  state = feed(at(30), 0.3);
  assert(state.tuned.has(1), 'a moment off does not unmark it');
  state = feed(at(30), 0.4);
  assert(!state.tuned.has(1), 'drifting off for half a second unmarks it');

  tuner.lock(0);
  state = feed(at(0), 0.2);
  assertEqual([state.target, Math.round(state.cents)], [0, 500], 'locked to low E: A2 is 5 semitones sharp');
  tuner.lock(null);

  state = feed(null, 0.4);
  assert(state.heard, 'short gaps keep the reading');
  state = feed(null, 0.4);
  assertEqual(state.heard, false, 'cleared after silence');

  state = feed(midiToHz(64), 0.2);
  assertEqual([state.target, state.note.octave], [5, 4], 'a new string after silence is picked up straight away');
  tuner.setA4(442);
  state = feed(442, 0.2);
  assertEqual([state.target, state.tuned.size], [5, 0], 'new reference: tuned marks cleared');
  assert(Math.abs(state.cents - 500) < 0.01, 'cents measured against the new reference');
});
