/** The Learn path's types (see LearnPath.svelte). */
import type { LessonId } from '../learn.types.ts';

/**
 * A lesson's card on the path: what it teaches, how far it's got (`share`, 0–1, and `meta`,
 * in words), and `key`, the start of its elements' ids.
 */
export interface PathLesson {
  id: LessonId;
  key: string;
  title: string;
  text: string;
  share: number;
  meta: string;
  started: boolean;
}
