/** How a finished Chords run went, as the results panel on the stage shows it. */
import { changeTimes, runSummary } from './history/history.ts';
import type { RunRecord } from './history/history.types.ts';
import type { ChordBreakdown, RunReport } from './run-report.types.ts';

/** The run's summary, its best streak, and the average change time of the last comparable run. */
export function reportRun(record: RunRecord, complete: boolean, runs: RunRecord[]): RunReport {
  let best = 0;
  let streak = 0;
  for (const result of record.results) {
    streak = result === 'correct' ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  const previous = runs
    .slice(0, -1)
    .reverse()
    .find((r) => r.mode === record.mode && runSummary(r).averageTime !== null);
  return {
    record,
    complete,
    summary: runSummary(record),
    best,
    previousTime: previous ? runSummary(previous).averageTime : null,
    chords: chordBreakdown(record),
  };
}

/** Per chord in a run: attempts, how they went, and the average change time. Slowest first. */
export function chordBreakdown(record: RunRecord): ChordBreakdown[] {
  const byChord = new Map<string, Omit<ChordBreakdown, 'average'>>();
  const times = changeTimes(record);
  record.chords.forEach((id, i) => {
    const result = record.results[i];
    if (!result) return;
    const entry = byChord.get(id) ?? { id, attempts: 0, correct: 0, slow: 0, missed: 0, timeSum: 0, timed: 0 };
    entry.attempts++;
    if (result === 'correct') entry.correct++;
    else if (result === 'slow') entry.slow++;
    else entry.missed++;
    if (times[i] !== null) {
      entry.timeSum += times[i];
      entry.timed++;
    }
    byChord.set(id, entry);
  });
  return [...byChord.values()]
    .map((entry) => ({ ...entry, average: entry.timed ? entry.timeSum / entry.timed : null }))
    .sort((a, b) => (b.average ?? Infinity) - (a.average ?? Infinity) || b.missed - a.missed);
}
