import type { ToneName } from './chroma.types.ts';

/** How playNotes plays its notes. */
export interface PlayOptions {
  /** Seconds from one note to the next. */
  gap?: number;
  /** The player's volume, 0–1. */
  volume?: number;
  /** The pitch of A4, in Hz. */
  a4?: number;
  /** Seconds the last note is held for. */
  hold?: number;
  /** The guitar tone to play them in, as in Settings. */
  tone?: ToneName;
}

/** One plucked note's samples. */
export interface PluckOptions {
  /** How many seconds of it. */
  seconds?: number;
  /** Seconds for the string to die away by 60 dB. */
  ring?: number;
  /** How much of each new noise sample the pluck takes in, 0–1: lower is a softer, warmer pluck. */
  soften?: number;
  /** Random numbers in [0, 1), for the pluck's noise. */
  random?: () => number;
}

/** How a guitar tone sounds when the app plays notes in it. */
export interface Voice {
  /** The pluck's softness (see PluckOptions.soften). */
  soften: number;
  /** Seconds for a string to die away by 60 dB. */
  ring: number;
  /** For an electric guitar, how hard its amp is driven: 0 is clean. */
  drive: number;
  /** For an electric guitar, where its amp and speaker roll off the top, in Hz; 0 for none. */
  cutHz: number;
  /** How loud, before the player's volume. */
  level: number;
}
