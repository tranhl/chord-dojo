/** Lesson 0's types (see basics.svelte.ts). */
import type { ShapeHeard } from './barre.types.ts';

/** What the listening bar says was heard: an E shape (see hearEShape), or another chord, by id. */
export type Heard = Omit<ShapeHeard, 'score'> | { chord: string };
