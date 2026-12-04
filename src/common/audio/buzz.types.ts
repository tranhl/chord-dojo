export type BuzzSensitivity = 'relaxed' | 'normal' | 'picky';

/** How far above the player's own clean sound counts as buzzing (dB), and the lowest level that ever can. */
export interface BuzzLevel {
  label: string;
  margin: number;
  floor: number;
}

/** Mean chord-band power per bin, and the low-percentile power of the buzz band. */
export interface BandPowers {
  main: number;
  floor: number;
}
