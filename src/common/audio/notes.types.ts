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
}

/** One plucked note's samples. */
export interface PluckOptions {
  /** How many seconds of it. */
  seconds?: number;
  /** Seconds for the string to die away by 60 dB. */
  ring?: number;
  /** Random numbers in [0, 1), for the pluck's noise. */
  random?: () => number;
}

