/** The box lessons' types (see box-drill.svelte.ts). */

/** The lessons that drill boxes: box 1, box 2, and boxes 3 to 5. */
export type BoxLessonId = 'scale-box-1' | 'scale-box-2' | 'scale-boxes-3-5';

/** Clean runs played, by box number. */
export type Clean = Record<string, number>;

/** How a run went: clean, or with how many wrong notes. */
export interface RunEnd {
  clean: boolean;
  wrong: number;
}
