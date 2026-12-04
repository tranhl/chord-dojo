/** What the microphone heard over one frame (see MicListener). */
export interface Frame {
  /** The middle of the audio analysed (AudioContext time, seconds), and how long it is. */
  time: number;
  span: number;
  /** In-band level, dB (see bandLevelDb). */
  levelDb: number;
  /** Whether anything stood out to judge: `chroma` and `notes` are null when not. */
  voiced: boolean;
  /** Whether a strum began in this frame. */
  onset: boolean;
  chroma: Float64Array | null;
  /** Peak level per semitone from NOTE_LOW (see analyseSpectrum), for checking each string. */
  notes: Float64Array | null;
  /** Fret buzz, dB, or null when the slice is too quiet to judge; `buzzTime` is that slice's middle. */
  buzzDb: number | null;
  buzzTime: number;
  /** The audio analysed. It is reused, so it is only valid during the callback. */
  samples: Float32Array;
}

export interface ListenerCallbacks {
  onFrame?: (frame: Frame) => void;
  /** The microphone went away (unplugged, or the permission taken back). */
  onEnded?: () => void;
}

export interface OnsetOptions {
  /** How much of the newest sound must be new (0–1). */
  threshold?: number;
  /** Seconds after a strum before another can start. */
  holdOff?: number;
  minHz?: number;
  maxHz?: number;
}

export type FilterType = 'highpass' | 'lowpass' | 'notch';
