/**
 * The page's one AudioContext, shared by the microphone, the metronome and the sound cues.
 * Browsers keep it paused until the page is first clicked or a key is pressed.
 */
import { playCue } from './cues.ts';
import type { CueKind } from './cues.types.ts';
import { settings } from '../../settings/settings.svelte.ts';

let ctx: AudioContext | null = null;

/** Whether the audio is running (not waiting for a click). */
export const audio = $state({ running: false });

/** The AudioContext, created on first use, and asked to run. */
export function ensureAudio(): AudioContext {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const context = new AudioCtx({ latencyHint: 'interactive' });
    context.addEventListener?.('statechange', () => (audio.running = context.state === 'running'));
    audio.running = context.state === 'running';
    ctx = context;
  }
  resumeAudio();
  return ctx;
}

/** The AudioContext, or null before anything needed it. */
export const audioContext = () => ctx;

/** Asks a paused context to run (it only will after a click or key press). */
export function resumeAudio() {
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
}

/** Plays a sound cue ('success', 'miss', 'tick') at the player's volume. */
export const cue = (kind: CueKind) => playCue(ctx, kind, settings.volume);
