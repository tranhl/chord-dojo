/**
 * Every frame the microphone hears (see MicListener), and where it goes: calibration and the
 * intro always; then the view on show.
 */
import { basics, BASICS } from './basics.svelte.js';
import { intro } from './intro.svelte.js';
import { live } from './live.svelte.js';
import { mic } from './mic.svelte.js';
import { navigation } from './navigation.svelte.js';
import { rhythm } from './rhythm.svelte.js';
import { tone } from './tone.svelte.js';
import { trainer } from './trainer.svelte.js';
import { tuner } from './tuner.svelte.js';
import { twoStrings, TWO_STRINGS } from './two-strings.svelte.js';

export function routeFrame(frame) {
  mic.measure(frame);
  if (intro.open) intro.frame(frame);
  if (navigation.view === 'tuner') {
    tuner.frame(frame);
    return;
  }
  mic.showLevel(frame);
  if (navigation.view === 'learn') {
    if (navigation.lesson === BASICS) basics.frame(frame);
    else if (navigation.lesson === TWO_STRINGS) twoStrings.frame(frame);
    return;
  }
  const rhythmView = navigation.view === 'rhythm';
  tone.frame(frame, rhythmView ? rhythm.chordAt(frame) : trainer.phase === 'playing' ? trainer.chordId : null);
  if (rhythmView) {
    rhythm.frame(frame);
    return;
  }
  trainer.frame(frame);
  live.frame(frame);
}
