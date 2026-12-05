/** The Learn path's types (see learn.ts and learn.svelte.ts). */

/** The lessons there are, by id, as in the address (#learn/barre-basics). */
export type LessonId = 'barre-basics' | 'two-strings' | 'two-shapes' | 'find-it';

/** The Learn path's progress: when each lesson was finished (an ISO date), by lesson id. */
export interface Progress {
  done: Record<string, string>;
}
