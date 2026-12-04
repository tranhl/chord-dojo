import { STRING_MIDI } from '../common/chords/chords.js';

export const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
/** Within this many cents of the target counts as in tune. */
export const IN_TUNE_CENTS = 5;

const SMOOTH_READINGS = 5; // ≈0.2 s of readings averaged
const JUMP = 0.5; // semitones: a bigger change is a new note (or a glitch, until it repeats)
const FORGET = 0.6; // seconds without a reading before the display clears
const HOLD = 0.5; // seconds in (or out of) tune before a string is marked tuned (or not)
const DRIFT_CENTS = 15; // a tuned string this far off for HOLD seconds is unmarked

export const midiToHz = (midi, a4 = 440) => a4 * 2 ** ((midi - 69) / 12);
export const hzToMidi = (hz, a4 = 440) => 69 + 12 * Math.log2(hz / a4);

/** The nearest note to a frequency: { midi, name, octave, cents } (cents −50…+50). */
export function noteOf(hz, a4 = 440) {
  const exact = hzToMidi(hz, a4);
  const midi = Math.round(exact);
  return { midi, name: NOTE_NAMES[((midi % 12) + 12) % 12], octave: Math.floor(midi / 12) - 1, cents: (exact - midi) * 100 };
}

/** Index of the open string (standard tuning) closest to a pitch given in MIDI note numbers. */
export function nearestString(midi, strings = STRING_MIDI) {
  let best = 0;
  for (let i = 1; i < strings.length; i++) if (Math.abs(midi - strings[i]) < Math.abs(midi - strings[best])) best = i;
  return best;
}

const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;

/**
 * Turns pitch readings into what the tuner shows. Readings are averaged over a fifth of a
 * second, and a one-off jump (an octave glitch, the pick scraping) is ignored unless the
 * next reading agrees with it. The target is the nearest string, or the one chosen with
 * `lock`. A string held in tune for half a second is marked as tuned.
 */
export class Tuner {
  constructor(a4 = 440, strings = STRING_MIDI) {
    this.a4 = a4;
    this.strings = strings;
    this.locked = null;
    this.tuned = new Set();
    this.clear();
  }

  clear() {
    this.readings = [];
    this.pending = [];
    this.lastHeard = -Infinity;
    this.timing = null; // { target, inSince, offSince }
  }

  setA4(a4) {
    this.a4 = a4;
    this.tuned.clear();
    this.clear();
  }

  /** @param index string index, or null to pick the nearest string */
  lock(index) {
    this.locked = index;
    this.timing = null;
  }

  /**
   * @param hz   this frame's reading, or null if no clear pitch was heard
   * @param time seconds
   */
  update(hz, time) {
    if (hz) {
      const midi = hzToMidi(hz, this.a4);
      this.lastHeard = time;
      if (!this.readings.length || Math.abs(midi - mean(this.readings)) <= JUMP) {
        this.readings.push(midi);
        if (this.readings.length > SMOOTH_READINGS) this.readings.shift();
        this.pending = [];
      } else {
        const last = this.pending[this.pending.length - 1];
        if (last !== undefined && Math.abs(midi - last) <= JUMP) {
          this.readings = [last, midi]; // two in a row agree: a new note
          this.pending = [];
        } else {
          this.pending = [midi];
        }
      }
    } else if (time - this.lastHeard > FORGET) {
      this.readings = [];
      this.pending = [];
      this.timing = null;
    }

    if (!this.readings.length) return { heard: false, target: this.locked, tuned: this.tuned };

    const midi = mean(this.readings);
    const target = this.locked ?? nearestString(midi, this.strings);
    const cents = (midi - this.strings[target]) * 100;
    const inTune = Math.abs(cents) <= IN_TUNE_CENTS;
    if (hz) this.track(target, cents, inTune, time);
    return {
      heard: true,
      hz: midiToHz(midi, this.a4),
      note: noteOf(midiToHz(midi, this.a4), this.a4),
      target,
      targetHz: midiToHz(this.strings[target], this.a4),
      cents,
      inTune,
      tuned: this.tuned,
    };
  }

  track(target, cents, inTune, time) {
    if (this.timing?.target !== target) this.timing = { target, inSince: null, offSince: null };
    const t = this.timing;
    t.inSince = inTune ? (t.inSince ?? time) : null;
    t.offSince = Math.abs(cents) > DRIFT_CENTS ? (t.offSince ?? time) : null;
    if (t.inSince !== null && time - t.inSince >= HOLD) this.tuned.add(target);
    if (t.offSince !== null && time - t.offSince >= HOLD) this.tuned.delete(target);
  }
}
