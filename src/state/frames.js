/**
 * Every frame the microphone hears (see MicListener), and where it goes: calibration and the
 * intro always; then the view on show.
 */
import { intro } from './intro.svelte.js';
import { live } from './live.svelte.js';
import { mic } from './mic.svelte.js';
import { navigation } from './navigation.svelte.js';
import { rhythm } from './rhythm.svelte.js';
import { tone } from './tone.svelte.js';
import { trainer } from './trainer.svelte.js';
import { tuner } from './tuner.svelte.js';

export function routeFrame(frame) {
  mic.measure(frame);
  if (intro.open) intro.frame(frame);
  if (navigation.view === 'tuner') {
    tuner.frame(frame);
    return;
  }
  mic.showLevel(frame);
  const rhythmView = navigation.view === 'rhythm';
  tone.frame(frame, rhythmView ? rhythm.chordAt(frame) : trainer.phase === 'playing' ? trainer.chordId : null);
  if (rhythmView) {
    rhythm.frame(frame);
    return;
  }
  trainer.frame(frame);
  live.frame(frame);
}
