import type { Mode } from '../../settings/settings.types.ts';
import type { Result } from '../attempt.types.ts';

/**
 * A run, as saved. `results`: how each chord went, or null if it wasn't scored. `times`: how
 * long each change took, for chords that were played. Runs from before the timer (metronome
 * versions) keep their bpm and beats instead of a limit.
 */
export interface RunRecord {
  /** ms since epoch */
  started: number;
  seconds: number;
  mode: Mode;
  /** Seconds per chord, or the practice target; null in runs from the metronome version. */
  limit: number | null;
  bpm?: number;
  beats?: number;
  order: string;
  hard: boolean;
  /** 0 = endless */
  planned: number;
  complete: boolean;
  chords: string[];
  results: (Result | null)[];
  times: (number | null)[];
}

/**
 * Counts for one run. `accuracy` and `averageTime` are null when there is nothing to base
 * them on. `timedOut`: how many chords count at the full limit in `averageTime`.
 */
export interface RunSummary {
  played: number;
  scored: number;
  correct: number;
  accuracy: number | null;
  averageTime: number | null;
  timedOut: number;
}
