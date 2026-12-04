import type { Mode } from '../settings/settings.types.ts';
import type { Result } from './attempt.types.ts';
import type { PickOrder } from './picker.types.ts';

/** Where a run is: none, waiting for the microphone, counting in, or a chord up for playing. */
export type Phase = 'idle' | 'starting' | 'countin' | 'playing';

/** The last chord put on screen (null for none); `advance` when the carousel turns. */
export interface Shown {
  id: string | null;
  advance: boolean;
}

/** The bar under the stage: 0–1, or null until a run; `low` when time is running out. */
export interface Progress {
  value: number | null;
  low: boolean;
}

/** The countdown before the first chord: when it ends (audio clock), and the second last shown. */
export interface Countdown {
  end: number;
  shown: number | null;
}

/**
 * The run in progress: what was shown and how each chord went (saved as a RunRecord).
 * `startTime` and `endTime` are audio-clock times: the first chord shown, the last judged.
 */
export interface Run {
  started: number;
  startTime: number | null;
  endTime: number | null;
  mode: Mode;
  limit: number;
  order: PickOrder;
  /** Judged for buzz. */
  hard: boolean;
  planned: number;
  chords: string[];
  results: Result[];
  times: (number | null)[];
}
