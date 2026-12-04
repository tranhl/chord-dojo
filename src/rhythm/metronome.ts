import type { Click } from './metronome.types.ts';

/**
 * Rhythm mode's metronome. Its clicks are pure tones well above the notes the app listens
 * for and above the band the strum detector watches (up to 3 kHz). The strum locator
 * notches them out too (locateOnset's ignoreHz), so a click the mic picks up through the
 * speakers is never taken for a strum, or for when one began.
 */
export const CLICK = { accent: 8400, beat: 7000 }; // Hz: the bar's first beat, and the others
export const CLICK_HZ = [CLICK.beat, CLICK.accent];
export const CLICK_ATTACK = 0.005; // seconds; a gentle attack keeps the click's energy near its pitch
export const CLICK_LENGTH = 0.045;
const CLICK_GAIN = { accent: 0.6, beat: 0.38 };

export class Metronome {
  ctx: AudioContext;
  out: GainNode | null;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.out = null;
  }

  /** Schedules every click up front. Replaces any already scheduled. */
  schedule(clicks: Click[], volume: number): void {
    this.stop();
    const { ctx } = this;
    const out = ctx.createGain();
    out.gain.value = volume;
    out.connect(ctx.destination);
    this.out = out;
    for (const { time, accent } of clicks) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = accent ? CLICK.accent : CLICK.beat;
      env.gain.setValueAtTime(0.0001, time);
      env.gain.exponentialRampToValueAtTime(accent ? CLICK_GAIN.accent : CLICK_GAIN.beat, time + CLICK_ATTACK);
      env.gain.exponentialRampToValueAtTime(0.0001, time + CLICK_LENGTH);
      osc.connect(env).connect(out);
      osc.start(time);
      osc.stop(time + CLICK_LENGTH + 0.02);
    }
  }

  /** Silences every click still to come. */
  stop(): void {
    this.out?.disconnect();
    this.out = null;
  }
}
