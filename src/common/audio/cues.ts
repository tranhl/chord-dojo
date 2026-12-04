/**
 * Short sound cues. All pure tones between 1.4 and 2.5 kHz: above the band the chord
 * detector listens to and below the one the buzz detector uses, so the mic can't
 * mistake a cue for the guitar.
 */
import type { CueKind, CueTone } from './cues.types.ts';

const CUES: Record<CueKind, CueTone[]> = {
  tick: [{ hz: 1760, at: 0, length: 0.05, gain: 0.5 }],
  success: [
    { hz: 1568, at: 0, length: 0.06, gain: 0.55 },
    { hz: 2093, at: 0.06, length: 0.09, gain: 0.55 },
  ],
  miss: [{ hz: 1480, at: 0, length: 0.22, gain: 0.45 }],
};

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
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain * volume, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(env).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }
}
