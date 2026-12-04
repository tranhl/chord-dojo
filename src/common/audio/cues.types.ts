export type CueKind = 'tick' | 'success' | 'miss';

/** One tone of a cue: its pitch, when it starts and how long it lasts (seconds), and its level. */
export interface CueTone {
  hz: number;
  at: number;
  length: number;
  gain: number;
}
