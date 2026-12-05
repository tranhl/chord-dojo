/**
 * Every frame the microphone hears (see MicListener), and where it goes: calibration and the
 * intro always; then the view on show.
 */
import { intro } from '../intro/intro.svelte.ts';
import { LESSONS } from '../learn/lessons.ts';
import { live } from '../trainer/live.svelte.ts';
import { mic } from '../common/audio/mic.svelte.ts';
import { navigation } from './navigation.svelte.ts';
import { rhythm } from '../rhythm/rhythm.svelte.ts';
import { tone } from '../tone/tone.svelte.ts';
import { trainer } from '../trainer/trainer.svelte.ts';
import { tuner } from '../tuner/tuner.svelte.ts';
import type { Frame } from '../common/audio/listener.types.ts';

export function routeFrame(frame: Frame) {
  mic.measure(frame);
  if (intro.open) intro.frame(frame);
  if (navigation.view !== 'tuner' || intro.open) mic.showLevel(frame);
  if (navigation.view === 'tuner') {
    tuner.frame(frame);
    return;
  }
  if (navigation.view === 'learn') {
    if (navigation.lesson) LESSONS[navigation.lesson].frame?.(frame);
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
