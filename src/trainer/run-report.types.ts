import type { RunRecord, RunSummary } from './history/history.types.ts';

/** One chord in a run: attempts, how they went, and the average change time (null if never timed). */
export interface ChordBreakdown {
  id: string;
  attempts: number;
  correct: number;
  slow: number;
  missed: number;
  timeSum: number;
  timed: number;
  average: number | null;
}

/** How a finished run went (see reportRun). `previousTime`: the last comparable run's average change time. */
export interface RunReport {
  record: RunRecord;
  complete: boolean;
  summary: RunSummary;
  /** The best streak. */
  best: number;
  previousTime: number | null;
  chords: ChordBreakdown[];
}
