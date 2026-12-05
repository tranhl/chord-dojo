/** How quickly the Chords view's live feedback follows the sound: at once, or once it has settled (see RESPONSE). */
export type ResponseName = 'fast' | 'balanced' | 'steady';

export interface Response {
  label: string;
  /** Seconds a new reading of a chord must last before it is shown in place of the last. */
  hold: number;
}
