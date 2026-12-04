/** The score for the run in progress: accuracy, streaks, average change time, and each chord's record. */
import { changeTime } from '../history/history.ts';
import type { Verdict } from '../attempt.types.ts';
import type { Run } from '../trainer.types.ts';

const LATEST_SIZE = 64; // latest chords kept

export class Score {
  total = $state(0);
  correct = $state(0);
  streak = $state(0);
  best = $state(0);
  timeSum = $state(0);
  timed = $state(0);
  perChord = $state.raw(new Map<string, { attempts: number; correct: number }>()); // by chord id
  latest = $state.raw<Verdict[]>([]); // the latest verdicts, oldest first

  reset() {
    this.total = this.correct = this.streak = this.best = this.timeSum = this.timed = 0;
    this.perChord = new Map();
    this.latest = [];
  }

  /** Counts a judged chord from `run`. */
  add(verdict: Verdict, run: Run | null) {
    this.total++;
    const entry = { ...(this.perChord.get(verdict.chordId) ?? { attempts: 0, correct: 0 }) };
    entry.attempts++;
    if (verdict.result === 'correct') {
      this.correct++;
      this.streak++;
      this.best = Math.max(this.best, this.streak);
      entry.correct++;
    } else {
      this.streak = 0;
    }
    // In a challenge, a chord whose time ran out counts as taking the whole limit.
    const time = run ? changeTime(run, verdict.result, verdict.time) : verdict.time;
    if (time !== null) {
      this.timeSum += time;
      this.timed++;
    }
    this.perChord = new Map(this.perChord).set(verdict.chordId, entry);
    this.latest = [...this.latest, verdict].slice(-LATEST_SIZE);
  }

  get averageTime() {
    return this.timed ? this.timeSum / this.timed : null;
  }

  /** Up to five chords missed more than once, worst first: [id, { attempts, correct }]. */
  get trouble() {
    return [...this.perChord.entries()]
      .filter(([, e]) => e.attempts >= 2 && e.correct < e.attempts)
      .sort(([, a], [, b]) => a.correct / a.attempts - b.correct / b.attempts || b.attempts - a.attempts)
      .slice(0, 5);
  }
}
