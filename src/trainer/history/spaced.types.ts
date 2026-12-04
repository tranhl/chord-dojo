/** A chord's spaced-repetition card (see spaced.ts). Times are in seconds. */
export interface Card {
  ease: number;
  interval: number;
  /** Right this many times running. */
  reps: number;
  /** When it was last scored (wall clock). */
  last: number;
  seen: number;
  correct: number;
  lapses: number;
  /** The change times summed, and how many there were. */
  timeSum: number;
  timeCount: number;
}

/** Cards by chord id. */
export type Cards = Record<string, Card>;

/** 'new' (never scored), 'missed' (last attempt missed), 'learning' (right 1–2 times running), 'solid' (3+). */
export type CardStatus = 'new' | 'missed' | 'learning' | 'solid';
