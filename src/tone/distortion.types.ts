/** How distorted the guitar sounds (see DistortionMeter.reading). */
export type DistortionReading = 'clean' | 'distorted' | 'heavy';

/** A voicing's foreign notes: those only distortion would make, and the rest. */
export interface ForeignSplit {
  distortion: Set<number>;
  other: number[];
}

/** Shares of the note spectrum's energy in notes the voicing can't make (see foreignShares). */
export interface ForeignShares {
  distortion: number;
  other: number;
  oneNote: number;
}
