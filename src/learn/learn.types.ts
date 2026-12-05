/** The Learn view's types (see learn.ts, learn.svelte.ts and lessons.ts). */
import type { Frame } from '../common/audio/listener.types.ts';

/** The paths there are: barre chords (#learn) and the major scale (#learn/major-scale). */
export type PathId = 'barre-chords' | 'major-scale';

/** The lessons there are, by id, as in the address (#learn/barre-basics). */
export type LessonId =
  | 'barre-basics'
  | 'two-strings'
  | 'two-shapes'
  | 'find-it'
  | 'scale-basics'
  | 'scale-hand'
  | 'scale-box-1'
  | 'scale-box-2'
  | 'scale-boxes-3-5'
  | 'scale-climb'
  | 'scale-any-key';

/** A path: its name, and its address. */
export interface Path {
  name: string;
  href: string;
}

/**
 * A lesson, to the rest of the app: the path it's on, its name in the top bar, and what it
 * does as the player comes and goes. `open` starts it afresh; `stop` ends a run under way,
 * saying why; `frame` is each microphone frame while it's on show; `tick` each animation
 * frame, for a clock. A lesson with runs to start has `toggle`, for Space, and one with hints
 * `hint`, for H.
 */
export interface Lesson {
  path: PathId;
  crumb: string;
  open?: () => void;
  stop?: (message: string) => void;
  frame?: (frame: Frame) => void;
  tick?: () => void;
  toggle?: () => void;
  hint?: () => void;
}

/** The Learn path's progress: when each lesson was finished (an ISO date), by lesson id. */
export interface Progress {
  done: Record<string, string>;
}
