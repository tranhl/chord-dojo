/** The player's saved runs and each chord's spaced-repetition card, kept in this browser. */
import { addRun, clearHistory, exportData, loadCards, loadRuns, saveCards } from './history.ts';
import { review } from './spaced.ts';
import type { RunRecord } from './history.types.ts';
import type { Settings } from '../../settings/settings.types.ts';
import type { Verdict } from '../attempt.types.ts';

class History {
  runs = $state.raw(loadRuns());
  cards = $state.raw(loadCards()); // spaced-repetition state per chord

  /** Saves a finished run. Returns the stored record, or null if it wasn't kept. */
  record(run: RunRecord): RunRecord | null {
    const previousLast = this.runs[this.runs.length - 1];
    this.runs = addRun(this.runs, run);
    const last = this.runs[this.runs.length - 1];
    return last && last !== previousLast ? last : null;
  }

  /** Updates a chord's spaced-repetition card with how it was just played. */
  review(verdict: Verdict) {
    const card = review(this.cards[verdict.chordId], verdict.result, Date.now() / 1000, verdict.time);
    this.cards = { ...this.cards, [verdict.chordId]: card };
    saveCards(this.cards);
  }

  /** Deletes every saved run and card (the settings are kept). */
  clear() {
    clearHistory();
    this.runs = [];
    this.cards = {};
  }

  /** Everything saved, with the settings, for downloading. */
  export(settings: Settings) {
    return exportData(settings, this.runs, this.cards);
  }
}

export const history = new History();
