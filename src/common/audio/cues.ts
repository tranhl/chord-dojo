/**
 * Short sound cues. All pure tones between 1.4 and 2.5 kHz: above the band the chord
 * detector listens to and below the one the buzz detector uses, so the mic can't
 * mistake a cue for the guitar. Pure tones can't get louder by adding overtones, so they
 * hold at full strength for most of their length before dying away, and at the top of
 * the volume slider they peak just short of the most the speakers take.
 */
import type { CueKind, CueTone } from './cues.types.ts';

const CUES: Record<CueKind, CueTone[]> = {
  tick: [{ hz: 1760, at: 0, length: 0.05, gain: 0.82 }],
  success: [
    { hz: 1568, at: 0, length: 0.06, gain: 0.9 },
    { hz: 2093, at: 0.06, length: 0.09, gain: 0.9 },
  ],
  miss: [{ hz: 1480, at: 0, length: 0.22, gain: 0.74 }],
};

/** How much of a tone it holds at full strength before dying away. */
const HOLD = 0.6;

/**
 * The volume slider (0–1) as a gain. Ears hear loudness on a log scale, so the slider's top
 * end does more than its bottom, and the whole of it is a usable range.
 */
const level = (volume: number) => volume ** 3;

export function playCue(ctx: AudioContext | null, kind: CueKind, volume = 0.6): void {
  const notes = CUES[kind];
  if (!ctx || !notes || volume <= 0) return;
  const start = ctx.currentTime + 0.005;
  for (const { hz, at, length, gain } of notes) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const t = start + at;
    osc.type = 'sine';
    osc.frequency.value = hz;
    const peak = gain * level(volume);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(peak, t + 0.004);
    env.gain.setValueAtTime(peak, t + HOLD * length);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(env).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }
}
