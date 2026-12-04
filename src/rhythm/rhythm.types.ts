import type { Strictness, Template } from '../common/audio/chroma.types.ts';
import type { OnsetDetector } from '../common/audio/listener.ts';
import type { BarJudge } from './rhythm.ts';

/** Which way a strum goes: down or up. */
export type Stroke = 'D' | 'U';

/** A slot of a bar's pattern: a strum, or a rest. */
export type Slot = Stroke | null;

/** A strumming pattern: a bar of eighths (8 slots) or sixteenths (16). */
export interface Pattern {
  id: string;
  label: string;
  slots: Slot[];
}

/** A chord progression: chord ids, one a bar. */
export interface Progression {
  id: string;
  label: string;
  chords: string[];
}

/** What a run is laid out from (see planRun). */
export interface RunOptions {
  progression: Pick<Progression, 'chords'>;
  pattern: Pick<Pattern, 'slots'>;
  bpm: number;
  /** Times through the progression. */
  repeats?: number;
}

/** A bar of a run and its chord; `start` and `end` in seconds from the first bar's downbeat. */
export interface Bar {
  index: number;
  chordId: string;
  start: number;
  end: number;
}

/** A strum the pattern asks for: its bar, its slot in the bar, which way, and when (seconds from the first downbeat). */
export interface PlannedStrum {
  bar: number;
  slot: number;
  dir: Stroke;
  at: number;
}

/** A run laid out in time (see planRun), all in seconds: a beat, a slot, a bar, and the whole run. */
export interface RunPlan {
  beat: number;
  slot: number;
  barLength: number;
  bars: Bar[];
  strums: PlannedStrum[];
  length: number;
}

/** A planned strum paired with the strum heard nearest to it: `offset` in seconds (+ = late), or null if none was. */
export type MatchedStrum<T = PlannedStrum> = T & { offset: number | null };

/** Planned strums matched with those heard (see matchStrums). */
export interface Matched<T = PlannedStrum> {
  strums: MatchedStrum<T>[];
  /** Times heard but not asked for. */
  extras: number[];
}

/** How close a strum came to its slot (see gradeStrum). */
export type StrumGrade = 'tight' | 'close' | 'early' | 'late' | 'missed';

/** How the timing went (see timingSummary). */
export interface TimingSummary {
  planned: number;
  heard: number;
  missed: number;
  extra: number;
  tight: number;
  close: number;
  /** Share of planned strums within CLOSE of the beat; null with none planned. */
  onBeat: number | null;
  /** Mean offset of the strums heard (+ = behind the beat), seconds; null with none heard. */
  lean: number | null;
  /** Their standard deviation (how steady), seconds; null with fewer than two heard. */
  spread: number | null;
}

/** What BarJudge needs: the chord templates, and how strictly to judge right now. */
export interface BarJudgeOptions {
  templates: Template[];
  getLevel: () => Strictness;
}

/** A bar as BarJudge knows it. */
export type BarRef = Pick<Bar, 'index' | 'chordId'>;

/** What BarJudge has heard of a bar so far. */
export interface BarState {
  chordId: string;
  /** Frames with something to judge. */
  voiced: number;
  /** Frames in a row the chord matched. */
  streak: number;
  clean: boolean;
  /** What was wrong ('missing:1,2', 'wrong:Em', …), and in how many frames. */
  issues: Map<string, number>;
  heard: Map<string, number>;
}

/**
 * How a bar's chord went (see BarJudge.verdict). `detail` is string indices (missing,
 * extra), pitch classes (stray) or the chord heard (wrong).
 */
export type BarVerdict = BarRef &
  (
    | { result: 'clean' | 'silent'; detail: null }
    | { result: 'missing' | 'extra' | 'stray'; detail: number[] }
    | { result: 'wrong'; detail: string | null }
  );

/** A slot of the lane while a run plays: whether it's strummed, whether it's being played, and how its strum went. */
export interface LaneSlot {
  strum: boolean;
  now: boolean;
  grade: StrumGrade | '';
}

/** Where the player is while a run plays (see Rhythm.tick). */
export interface Position {
  /** In the count-in bar. */
  counting: boolean;
  /** The beat of the bar, from 1. */
  beat: number;
  /** The bar being played (negative in the count-in), and the one on show (the first, in the count-in). */
  bar: number;
  shownBar: number;
  bars: Bar[];
  /** Past the last bar's end. */
  over: boolean;
  slots: LaneSlot[];
}

/** How a run went (see Rhythm.result). */
export interface RunResult {
  /** Played to the end, not stopped. */
  complete: boolean;
  progression: Progression;
  pattern: Pattern;
  bpm: number;
  summary: TimingSummary;
  verdicts: BarVerdict[];
  /** Each bar's strums. */
  strums: MatchedStrum[][];
}

/** A run under way (see Rhythm.start). Times in seconds: `t0` on the audio clock, the rest in plan time. */
export interface Run {
  ctx: AudioContext;
  plan: RunPlan;
  pattern: Pattern;
  bpm: number;
  progression: Progression;
  /** When the first downbeat is played (audio clock). */
  t0: number;
  outputLatency: number;
  /** From the click being played to the guitar played with it reaching the analyser. */
  latency: number;
  onsets: OnsetDetector;
  judge: BarJudge;
  /** Strum times, in plan time. */
  heard: number[];
  matched: Matched;
  verdicts: BarVerdict[];
}
