/**
 * The intro shown on a first visit: which step is on show, and whether the microphone has
 * heard the guitar yet. It can be seen again from Settings.
 */
import { meterPercent, mic } from '../common/audio/mic.svelte.ts';
import { settings, updateSettings } from '../settings/settings.svelte.ts';
import type { Frame } from '../common/audio/listener.types.ts';
import type { IntroFinish, IntroStep } from './intro.types.ts';
import type { MicLevel } from '../common/audio/mic.types.ts';

export const INTRO_STEPS: readonly IntroStep[] = ['welcome', 'how', 'mic', 'guitar', 'ready'];

class Intro {
  open = $state(false);
  shown = $state(false); // it has been shown, this visit
  step = $state(0); // index into INTRO_STEPS
  heard = $state(false); // the microphone has heard a strum
  level = $state.raw<MicLevel | null>(null); // the meter on the microphone step, once heard
  onFinish: (how: IntroFinish) => void = () => {}; // once it closes
  #voicedRun = 0; // frames of guitar in a row

  show() {
    this.step = 0;
    this.heard = false;
    this.open = true;
    this.shown = true;
  }

  close(how: IntroFinish) {
    this.open = false;
    updateSettings({ introDone: true });
    this.onFinish(how);
  }

  go(step: number) {
    this.step = Math.min(INTRO_STEPS.length - 1, Math.max(0, step));
  }

  /** A frame from the microphone: moves the meter, and notices the first strum. */
  frame(frame: Frame) {
    if (!this.open || INTRO_STEPS[this.step] !== 'mic') return;
    this.level = { percent: meterPercent(frame.levelDb), voiced: frame.voiced };
    // A strum, or a few frames of guitar in a row (a strum the onset detector missed).
    this.#voicedRun = frame.voiced ? this.#voicedRun + 1 : 0;
    if (!this.heard && (frame.onset || this.#voicedRun >= 4)) this.heard = true;
  }

  /** The microphone stopped: it has to hear the guitar again. */
  micChanged() {
    if (mic.state !== 'on') this.heard = false;
  }
}

export const intro = new Intro();

/** On a first visit the intro; on later visits the microphone straight away, if the browser allows it. */
export function welcome() {
  if (!settings.introDone) intro.show();
  else mic.startIfAllowed();
}
