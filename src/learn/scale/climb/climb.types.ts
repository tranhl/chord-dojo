/** The climb's types (see climb.svelte.ts). */
import type { BoxNumber, Note } from '../scale.types.ts';

/** A part of the climb: a box, played up or down. */
export interface ClimbPart {
  box: BoxNumber;
  up: boolean;
}

/** A note of the climb, and the part (index into PARTS) it's in. */
export interface ClimbNote extends Note {
  part: number;
}
