/**
 * The guitar's tone (clean or distorted), and the check of how distorted it really sounds:
 * measured on chords that were recognised, and a warning when that doesn't suit the setting.
 */
import { judgeChroma } from '../common/audio/chroma.js';
import { DistortionMeter } from './distortion.js';
import { live } from '../trainer/live.svelte.js';
import { mic } from '../common/audio/mic.svelte.js';
import { judgeLevel, settings, templates, updateSettings } from '../settings/settings.svelte.js';

class Tone {
  /** How distorted the guitar sounds: see DistortionMeter.reading. */
  reading = $state(null);
  #dismissed = $state.raw(new Set()); // warnings the player closed
  #distortion = new DistortionMeter();

  /**
   * The warning that applies, unless dismissed: 'clean-distorted' (distortion is being counted
   * as mistakes), 'heavy' (so distorted that judging is unreliable), or null.
   */
  get alert() {
    let key = null;
    if (settings.tone === 'clean' && (this.reading === 'distorted' || this.reading === 'heavy')) key = 'clean-distorted';
    else if (settings.tone === 'distorted' && this.reading === 'heavy') key = 'heavy';
    return key && !this.#dismissed.has(key) ? key : null;
  }

  set(tone) {
    updateSettings({ tone });
    mic.setTone(tone);
    this.#distortion.reset();
    this.reading = this.#distortion.reading;
    live.refresh();
  }

  dismiss(key) {
    this.#dismissed = new Set([...this.#dismissed, key]);
  }

  /** Measures the distortion on frames where the chord being played (`chordId`) is recognised. */
  frame(frame, chordId) {
    if (!chordId || !frame.voiced) return;
    const result = judgeChroma(frame.chroma, chordId, templates, judgeLevel(), frame.notes);
    if (!result.chordOk) return;
    this.#distortion.add(frame.notes, templates.find((t) => t.id === chordId).voicing);
    this.reading = this.#distortion.reading;
  }
}

export const tone = new Tone();
