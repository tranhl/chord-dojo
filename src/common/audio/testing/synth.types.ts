/** How a synthesized strum is played and heard (see strum()). Strings are indices, low E = 0. */
export interface StrumOptions {
  sampleRate?: number;
  /** Seconds after the lowest string is struck that the samples start. */
  offset?: number;
  /** How many samples. */
  length?: number;
  /** Milliseconds between one string and the next. */
  strumMs?: number;
  /** How far out of tune. */
  cents?: number;
  noiseDb?: number;
  seed?: number;
  /** A laptop mic's low cut. */
  lowCutHz?: number;
  /** Strings that don't sound, though the chord has them. */
  muted?: number[];
  maxHarmonic?: number;
  /** How hard it's played. */
  level?: number;
  /** How loud the pick's scrape is. */
  pick?: number;
  /** Strings that buzz against a fret, and how much. */
  buzz?: number[];
  buzzAmount?: number;
  /** An electric guitar's amp (see amp()). */
  drive?: number;
  cabHz?: number;
  /** How loud an acoustic's body thumps as the strum lands. */
  body?: number;
  /** Open strings left out of the chord that ring along quietly. */
  ringAlong?: number[];
}

export interface AmpOptions {
  sampleRate?: number;
  drive?: number;
  cabHz?: number;
}

export interface SineOptions {
  sampleRate?: number;
  length?: number;
  amplitude?: number;
}
