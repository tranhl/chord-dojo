import type { Chord } from '../chords/chords.types.ts';

/** How spectra are read and templates built (see TUNING). */
export interface Tuning {
  templateHarmonics: number;
  harmonicRolloff: number;
  compression: number;
  peakRangeDb: number;
  localHalfWidth: number;
  localRatio: number;
}

export type StrictnessName = 'lenient' | 'normal' | 'strict';

/** How strictly a chord is judged (see STRICTNESS); `distorted` once adjusted for the tone (see withTone). */
export interface Strictness {
  label: string;
  minScore: number;
  margin: number;
  minString: number;
  maxExtra: number;
  maxStray: number;
  distorted?: boolean;
}

export type ToneName = 'acoustic' | 'clean' | 'distorted';

export interface Tone {
  label: string;
  distorted: boolean;
}

/** A spectrum's peaks two ways: 12 pitch classes (unit length), and magnitude per semitone from NOTE_LOW. */
export interface Spectrum {
  chroma: Float64Array;
  notes: Float64Array;
}

/** A string that sounds, and its note (MIDI). */
export interface StringNote {
  string: number;
  midi: number;
}

/** A string that shouldn't sound, and the notes (MIDI) its open string would add. */
export interface MutedString {
  string: number;
  notes: number[];
}

/** What can be checked string by string, from the sound alone (see voicingChecks). */
export interface VoicingChecks {
  sounding: StringNote[];
  muted: MutedString[];
  foreign: number[];
  distorted: { muted: MutedString[]; foreign: number[] };
}

/** What a template is built from: a chord of the library, or any voicing with an id. */
export type TemplateSource = Pick<Chord, 'id' | 'notes'> & Partial<Pick<Chord, 'frets'>>;

export interface Template {
  id: string;
  vector: Float64Array;
  voicing: VoicingChecks | null;
  /** The pitch classes it sounds, one bit each (C = bit 0): every voicing of a chord has the same. */
  pitchClasses: number;
}

/** The voicing checked: strings missing or ringing that shouldn't (indices), stray notes (MIDI). */
export interface VoicingResult {
  ok: boolean;
  missing: number[];
  extra: number[];
  stray: number[];
}

/** How well the chroma matches a chord: cosine similarity, 0–1. */
export interface Ranked {
  id: string;
  score: number;
}

/** A chord judged (see judgeChroma); `chordOk`: the chroma matches, whatever the strings. */
export interface Judgement extends VoicingResult {
  chordOk: boolean;
  targetScore: number;
  best: Ranked;
  ranked: Ranked[];
}

/** A voicing the sound fits: its template's id, and its strings that don't ring (indices). */
export interface VoicingMatch {
  id: string;
  missing: number[];
}

/**
 * A voicing heard (see hearVoicing): whether nothing was out of place, how well the chord
 * matched (0–1), and `alike`, the other voicings of the chord the sound fits just as well.
 */
export interface VoicingHeard extends VoicingMatch {
  placed: boolean;
  score: number;
  alike: VoicingMatch[];
}
