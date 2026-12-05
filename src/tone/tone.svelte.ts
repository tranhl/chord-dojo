/**
 * The guitar's tone (acoustic, clean or distorted), and the check of how distorted it really
 * sounds: measured on chords that were recognised, and a warning when that doesn't suit the
 * setting. An acoustic can't be distorted, so on Acoustic there is nothing to warn of.
 */
import { judgeChroma } from '../common/audio/chroma.ts';
import { DistortionMeter } from './distortion.ts';
import { live } from '../trainer/live.svelte.ts';
import { mic } from '../common/audio/mic.svelte.ts';
import { judgeLevel, settings, templates, updateSettings } from '../settings/settings.svelte.ts';
import type { DistortionReading } from './distortion.types.ts';
import type { Frame } from '../common/audio/listener.types.ts';
import type { ToneAlertKey } from './tone.types.ts';
import type { ToneName } from '../common/audio/chroma.types.ts';

class Tone {
  /** How distorted the guitar sounds: see DistortionMeter.reading. */
  reading = $state<DistortionReading | null>(null);
  #dismissed = $state.raw(new Set<ToneAlertKey>()); // warnings the player closed
  #distortion = new DistortionMeter();

  /**
   * The warning that applies, unless dismissed: 'clean-distorted' (distortion is being counted
   * as mistakes), 'heavy' (so distorted that judging is unreliable), or null.
   */
  get alert(): ToneAlertKey | null {
    let key: ToneAlertKey | null = null;
    if (settings.tone === 'clean' && (this.reading === 'distorted' || this.reading === 'heavy')) key = 'clean-distorted';
    else if (settings.tone === 'distorted' && this.reading === 'heavy') key = 'heavy';
    return key && !this.#dismissed.has(key) ? key : null;
  }

  set(tone: ToneName) {
    updateSettings({ tone });
    mic.setTone(tone);
    this.#distortion.reset();
    this.reading = this.#distortion.reading;
    live.refresh();
  }

  dismiss(key: ToneAlertKey) {
    this.#dismissed = new Set([...this.#dismissed, key]);
  }

  /** Measures the distortion on frames where the chord being played (`chordId`) is recognised. */
  frame(frame: Frame, chordId: string | null) {
    if (!chordId || !frame.voiced || !frame.chroma) return;
    const result = judgeChroma(frame.chroma, chordId, templates, judgeLevel(), frame.notes);
    if (!result.chordOk) return;
    const voicing = templates.find((t) => t.id === chordId)?.voicing;
    if (!voicing) return;
    this.#distortion.add(frame.notes, voicing);
    this.reading = this.#distortion.reading;
  }
}

export const tone = new Tone();
