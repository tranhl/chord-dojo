/** Which lessons of the Learn path are finished (see learn.js). */
import { loadProgress, saveProgress } from './learn.js';

class LearnProgress {
  done = $state(loadProgress().done);

  isDone(id) {
    return Boolean(this.done[id]);
  }

  /** Marks a lesson finished, the first time. */
  finish(id) {
    if (this.done[id]) return;
    this.done[id] = new Date().toISOString();
    saveProgress({ done: $state.snapshot(this.done) });
  }
}

export const progress = new LearnProgress();
