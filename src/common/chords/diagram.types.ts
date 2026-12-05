/** The chord chart's types (see diagram.ts). */

/** How a chord chart is drawn. */
export interface DiagramOptions {
  /** Finger numbers in the dots. */
  fingers?: boolean;
  /** Under each string, low E first: its name (true), these labels, or nothing (false). */
  labels?: boolean | readonly string[];
  /** Strings whose label stands out. */
  marked?: readonly number[];
  /** Hollow dots, where a finger was before it moved. */
  ghosts?: readonly { string: number; fret: number }[];
}
