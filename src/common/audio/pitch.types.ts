/** A note's pitch: its frequency, and how periodic the waveform is (0–1, 1 = perfectly). */
export interface Pitch {
  hz: number;
  clarity: number;
}

export interface PitchOptions {
  /** The lowest and highest pitch to look for. */
  minHz?: number;
  maxHz?: number;
  /** Seconds of audio compared with itself at each lag. */
  window?: number;
  /** How deep a dip must be to count as the period. */
  threshold?: number;
  /** Past this, a dip is too shallow to be a note at all. */
  maxAperiodicity?: number;
}

/** A period found: the lag in fractional samples, and its clarity (0–1). */
export interface Period {
  lag: number;
  clarity: number;
}
