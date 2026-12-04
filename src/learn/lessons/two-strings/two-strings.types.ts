/** Lesson 1's types (see two-strings.ts and two-strings.svelte.ts). */

/** The two strings, by name: the low E and the A. */
export type StringId = 'E' | 'A';

/** One of the two strings, by its open note's MIDI number. */
export interface LessonString {
  id: StringId;
  label: string;
  open: number;
}

/** A note to find: its string, pitch class and name, and the lowest fret it is at (0–11). */
export interface Target {
  id: string;
  string: StringId;
  pc: number;
  name: string;
  fret: number;
}

/** The strings a drill asks on: one, or both. */
export type StringsOption = StringId | 'both';
/** The notes a drill asks for: the naturals, or all 12. */
export type NotesOption = 'naturals' | 'all';

/** The drill's options: its strings and notes, and the seconds to find each note. */
export interface DrillOptions {
  strings: StringsOption;
  notes: NotesOption;
  time: number;
}

/** A note heard that is the one asked for, at `fret` (0 to 12) on the string asked about. */
export interface RightNote {
  right: true;
  name: string;
  fret: number;
  message: string;
}

/** A note heard that isn't: where it sits on the string asked about (null if it isn't there), and what's wrong. */
export interface WrongNote {
  right: false;
  name: string;
  fret: number | null;
  message: string;
}

/** A note heard against the one asked for (see judgeNote). */
export type Verdict = RightNote | WrongNote;

/** Each note's record: its streak of quick finds, whether it is solid, and how often it was asked and found. */
export interface Stat {
  streak: number;
  solid: boolean;
  seen: number;
  right: number;
}

/** Each note's record, by note id. */
export type Stats = Record<string, Stat>;

/** What this browser keeps of the drill. */
export interface Drill {
  stats: Stats;
  options: DrillOptions;
}

/** 'idle', 'starting' (waiting for the microphone), 'playing', or 'answer' (a missed note shown). */
export type Phase = 'idle' | 'starting' | 'playing' | 'answer';

/** Where a note sits on the fretboard. */
export interface Place {
  string: StringId;
  fret: number;
}

/** A note on the fretboard: one played that was wrong, the one found, or where a missed one was. */
export interface Mark extends Place {
  name: string;
  kind: 'wrong' | 'right' | 'answer';
}

/** The note before: found (and how fast), or not in time. */
export type LastNote = { name: string; right: true; seconds: number } | { name: string; right: false };

/** A run just ended: the notes found of those asked, and their average time (null if none was found). */
export interface Summary {
  right: number;
  asked: number;
  seconds: number | null;
}

/** A note asked for in a run: found or not, and in how long. */
export interface Result {
  id: string;
  right: boolean;
  seconds: number;
}
