/** The barre shapes' types (see barre.ts). */
import type { BarreShape, Category } from './chords.types.ts';

/** A shape in one quality, from the index finger's fret: low E to high e. */
export interface ShapeVoicing {
  /** Each string's fret above the index finger's: -1 muted, 0 under the barre. */
  frets: number[];
  /** Each string's finger: 0 none, 1 index … 4 pinky. */
  fingers: number[];
}

/** A barre shape: the string its root is on, and its voicing in each quality. */
export interface ShapeDefinition {
  rootString: number;
  voicings: Record<Category, ShapeVoicing>;
}

/** How a quality is named: its label on a toggle, its suffix, and how each root is spelled. */
export interface BarreQuality {
  label: string;
  suffix: string;
  /** The root's name at each pitch class, C first. */
  roots: readonly string[];
}

/** The barre chords picked: every chord of these shapes and qualities with the barre between these frets. */
export interface BarreSelection {
  shapes: BarreShape[];
  qualities: Category[];
  from: number;
  to: number;
}
