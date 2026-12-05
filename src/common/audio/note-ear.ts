/**
 * Hears single notes, for the lessons that ask for one at a time. A note is heard once its
 * pitch has held for STEADY frames in a row (≈0.12 s), once each time it settles. Until the
 * strings go quiet or are picked again, the note heard last is still ringing: heard again,
 * it isn't `fresh`.
 */
import { audioContext } from './audio.svelte.ts';
import { detectPitch } from './pitch.ts';
import { hzToMidi } from '../../tuner/tuner.ts';
import { settings } from '../../settings/settings.svelte.ts';
import type { Frame } from './listener.types.ts';

const STEADY = 3;

export class NoteEar {
  #candidate: number | null = null; // the note the last frames heard, and how many agreed
  #count = 0;
  #held: number | null = null; // the note still ringing from before

  /** A microphone frame: the note (MIDI number) that just settled, or null. */
  hear(frame: Frame): { midi: number; fresh: boolean } | null {
    if (!frame.voiced) {
      this.#candidate = null;
      this.#held = null; // silence: whatever rang has stopped
      return null;
    }
    if (frame.onset) this.#held = null; // a new pluck
    const ctx = audioContext(); // there is one while frames arrive
    const pitch = ctx ? detectPitch(frame.samples, ctx.sampleRate) : null;
    const midi = pitch ? Math.round(hzToMidi(pitch.hz, settings.a4)) : null;
    if (midi !== this.#candidate) {
      this.#candidate = midi;
      this.#count = 0;
    }
    if (midi === null || ++this.#count !== STEADY) return null;
    const fresh = midi !== this.#held;
    this.#held = midi;
    return { midi, fresh };
  }

  /** Takes the note ringing now as heard already, as when a new note is asked for. */
  hold() {
    this.#held = this.#candidate;
  }
}
