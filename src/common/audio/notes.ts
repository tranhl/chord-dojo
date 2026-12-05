/**
 * Plays notes one after another, plucked: for a lesson to let the player hear what it asks
 * for. The microphone hears them too, so a lesson playing notes ignores what it hears until
 * they've died away (see playNotes's return).
 */

/**
 * Plays `midis` from now, `gap` seconds apart, at `volume` (0–1). Returns when (AudioContext
 * time) the last has died away.
 */
export function playNotes(ctx: AudioContext, midis: number[], { gap = 0.45, volume = 0.6, a4 = 440 } = {}): number {
  const start = ctx.currentTime + 0.05;
  const ring = 0.9;
  midis.forEach((midi, i) => {
    const hz = a4 * 2 ** ((midi - 69) / 12);
    const at = start + i * gap;
    const osc = ctx.createOscillator();
    const tone = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = hz;
    tone.type = 'lowpass';
    tone.frequency.setValueAtTime(hz * 8, at);
    tone.frequency.exponentialRampToValueAtTime(hz * 1.5, at + 0.4);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(0.4 * Math.max(volume, 0.001), at + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, at + ring);
    osc.connect(tone).connect(env).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + ring + 0.05);
  });
  return start + (midis.length - 1) * gap + ring;
}
