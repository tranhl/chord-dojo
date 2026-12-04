import type { Ranked, Strictness, Template } from '../common/audio/chroma.types.ts';
import type { Frame } from '../common/audio/listener.types.ts';

/**
 * How a chord went: 'correct' | 'slow' (right, but after the time was up: the trainer's call) |
 * 'wrong' | 'buzz' | 'silent' | 'skipped'.
 */
export type Result = 'correct' | 'slow' | 'wrong' | 'buzz' | 'silent' | 'skipped';

/** The chord to listen for: its place in the run, and the audio-clock time it appeared. */
export interface Attempt {
  index: number;
  chordId: string;
  shownAt: number;
}

/**
 * What the judge reads of a microphone frame (see Frame). It copes without the level, the
 * strum, the note spectrum and the buzz reading.
 */
export type HeardFrame = Pick<Frame, 'time' | 'span' | 'voiced' | 'chroma'> &
  Partial<Pick<Frame, 'levelDb' | 'onset' | 'notes' | 'buzzDb'>>;

export interface JudgeOptions {
  templates: Template[];
  getLevel: () => Strictness;
  /** The buzz level (dB) above which a chord counts as buzzing, or null to ignore buzz. */
  getBuzzThreshold?: () => number | null;
}

/** Strings missing or ringing that shouldn't (indices), and stray notes (MIDI). */
export interface WrongStrings {
  missing: number[];
  extra: number[];
  stray: number[];
}

/** The right chord, heard buzzing: how well it matched, the best matches, and the buzz level. */
export interface Buzzing {
  score: number;
  ranked: Ranked[];
  buzzDb: number;
}

/** The chord being listened for, and what has been heard of it (see AttemptJudge.begin). */
export interface Listening extends Attempt {
  streak: number;
  streakStart: number | null;
  streakOnset: number | null;
  streakFrom: number | null;
  lastOnset: number | null;
  lastLevel: number;
  risen: boolean;
  fresh: boolean;
  sum: Float64Array;
  voiced: number;
  buzz: number[];
  buzzing: Buzzing | null;
  strings: WrongStrings | null;
  done: boolean;
}

interface Judged {
  index: number;
  chordId: string;
  /** How well the chord matched (cosine similarity, 0–1), and the best matches. */
  score: number;
  ranked: Ranked[];
  buzzDb: number | null;
}

/** Played: `time` is the seconds from the chord appearing to the strum that played it. */
interface Played<R extends Result> extends Judged {
  result: R;
  time: number;
}

interface Unplayed<R extends Result> extends Judged {
  result: R;
  time: null;
}

/** Played right, in time or too slowly (one type per result, so each check narrows). */
export type PlayedVerdict = Played<'correct'> | Played<'slow'>;

/** The wrong chord, or the right one with a string missing, one too many or a wrong note. */
export interface WrongVerdict extends Unplayed<'wrong'>, WrongStrings {}

/** Still buzzing when the time ran out, nothing heard, or skipped. */
export type MissedVerdict = Unplayed<'buzz'> | Unplayed<'silent'> | Unplayed<'skipped'>;

/** A chord judged (see AttemptJudge). */
export type Verdict = PlayedVerdict | WrongVerdict | MissedVerdict;
