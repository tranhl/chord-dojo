/** The Tuner view's reading: the note heard, how far off it is, and which strings are in tune. */
import { STRING_MIDI } from '../common/chords/chords.ts';
import { detectPitch } from '../common/audio/pitch.ts';
import { A4_MAX, A4_MIN } from '../settings/settings.ts';
import { Tuner } from './tuner.ts';
import { audioContext } from '../common/audio/audio.svelte.ts';
import { meterPercent } from '../common/audio/mic.svelte.ts';
import { settings, updateSettings } from '../settings/settings.svelte.ts';
import type { Frame } from '../common/audio/listener.types.ts';
import type { Reading, TunerLevel } from './tuner.types.ts';

export const STRING_LABELS = ['low E', 'A', 'D', 'G', 'B', 'high E'];

class TunerState {
  tuner = new Tuner(settings.a4);
  /** A Tuner reading (see Tuner.update), or nothing heard; null until the view is first shown. */
  reading = $state.raw<Reading | null>(null);
  locked = $state<number | null>(null); // the string chosen, or null for whichever is played
  level = $state.raw<TunerLevel | null>(null); // the level meter, once heard
  announce = $state(''); // said to screen readers as each string gets in tune
  #tuned = new Set<number>(); // strings shown as in tune

  /** What the tuner shows when it hears nothing. */
  #idle(): Reading {
    return { heard: false, target: this.tuner.locked, tuned: this.tuner.tuned };
  }

  /** Starts the reading afresh (on opening the view, or when the microphone changes). */
  reset() {
    this.tuner.clear();
    this.#show(this.#idle());
  }

  /** Tunes one string (or, given the one already chosen, whichever is played). */
  lock(index: number | null) {
    this.tuner.lock(index === this.tuner.locked ? null : index);
    this.locked = this.tuner.locked;
    this.#show(this.#idle());
  }

  setA4(value: number) {
    const a4 = Math.min(A4_MAX, Math.max(A4_MIN, Math.round(value)));
    updateSettings({ a4 });
    if (this.tuner.a4 !== a4) {
      this.tuner.setA4(a4);
      this.#show(this.#idle());
    }
  }

  /** A microphone frame: the pitch heard, if loud enough. */
  frame(frame: Frame) {
    const loud = frame.levelDb > settings.gateDb;
    this.level = { percent: meterPercent(frame.levelDb), loud };
    const ctx = audioContext(); // there is one while frames arrive
    const pitch = loud && ctx ? detectPitch(frame.samples, ctx.sampleRate) : null;
    this.#show(this.tuner.update(pitch?.hz ?? null, frame.time));
  }

  #show(reading: Reading) {
    // Announce each string as it gets in tune.
    for (const index of reading.tuned) {
      if (this.#tuned.has(index)) continue;
      this.announce = reading.tuned.size === STRING_MIDI.length ? 'All six strings in tune.' : `${STRING_LABELS[index]} string in tune.`;
    }
    this.#tuned = new Set(reading.tuned);
    this.reading = { ...reading, tuned: new Set(reading.tuned) };
  }
}

export const tuner = new TunerState();
