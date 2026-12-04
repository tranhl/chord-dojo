/** Which lessons of the Learn path are finished (see learn.ts). */
import { loadProgress, saveProgress } from './learn.ts';
import type { LessonId } from './learn.types.ts';

class LearnProgress {
  done = $state(loadProgress().done);

  isDone(id: LessonId) {
    return Boolean(this.done[id]);
  }

  /** Marks a lesson finished, the first time. */
  finish(id: LessonId) {
    if (this.done[id]) return;
    this.done[id] = new Date().toISOString();
    saveProgress({ done: $state.snapshot(this.done) });
  }
}

export const progress = new LearnProgress();
