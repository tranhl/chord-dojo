/**
 * Lesson 1, the notes on two strings: the low E and A strings, up to the 12th fret, where
 * the root of every barre chord sits. A drill names a note and a string; the app hears the
 * note's pitch, as the tuner does, and says how far off a wrong one is. A note is solid once
 * it is found first time, in under SOLID_SECONDS, SOLID_RUN times running.
 *
 * The pitch says which note, and which octave, but not which string: the C at fret 3 on the
 * A string is the same note as the C at fret 8 on the low E, and either is heard as right.
 */
import { storageKey } from '../../../common/storage.ts';
import type { Drill, DrillOptions, LessonString, NotesOption, Stat, Stats, StringId, StringsOption, Target, Verdict } from './two-strings.types.ts';

/** Each pitch class's name, spelled as the lessons name the chords on the low E string. */
export const PITCH_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const NATURALS = new Set([0, 2, 4, 5, 7, 9, 11]);

/** The two strings, by the open note's MIDI number. */
export const STRINGS: Record<StringId, LessonString> = {
  E: { id: 'E', label: 'low E', open: 40 },
  A: { id: 'A', label: 'A', open: 45 },
};
export const TOP_FRET = 12;
/** The frets with a dot inlaid on the neck: the landmarks. Fret 12 has two. */
export const DOTS = [3, 5, 7, 9, 12];

export const RUN_LENGTH = 20;
export const SOLID_SECONDS = 3;
export const SOLID_RUN = 3;
export const TIME_PER_NOTE = { min: 2, max: 8, step: 0.5, start: 4 };

/** A note to find (`fret`: the lowest it is at, 0–11). */
function target(string: StringId, fret: number): Target {
  const pc = (STRINGS[string].open + fret) % 12;
  return { id: `${string}:${PITCH_NAMES[pc]}`, string, pc, name: PITCH_NAMES[pc], fret };
}

/** All 24, each string's in fret order. */
export const TARGETS = (['E', 'A'] satisfies StringId[]).flatMap((string) => Array.from({ length: 12 }, (_, fret) => target(string, fret)));
const BY_ID = new Map(TARGETS.map((t) => [t.id, t]));
export const targetById = (id: string) => BY_ID.get(id);

/** The frets a note is at on its string, to the 12th: one, or two for the open string's note. */
export const fretsOf = (note: Target) => (note.fret === 0 ? [0, TOP_FRET] : [note.fret]);

/** The notes a drill asks for: strings 'E', 'A' or 'both'; notes 'naturals' or 'all'. */
export function poolOf({ strings, notes }: Pick<DrillOptions, 'strings' | 'notes'>): Target[] {
  return TARGETS.filter((t) => (strings === 'both' || t.string === strings) && (notes === 'all' || NATURALS.has(t.pc)));
}

const ONE_TO_TWELVE = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const frets = (n: number) => `${ONE_TO_TWELVE[n]} fret${n === 1 ? '' : 's'}`;

/**
 * A note heard (MIDI number) against the one asked for. `fret` is where the note heard sits
 * on the string asked about (null if it isn't there, fret 0 to 12); `message` says what's
 * wrong and which way to go.
 */
export function judgeNote(midi: number, note: Target): Verdict {
  const name = PITCH_NAMES[((midi % 12) + 12) % 12];
  const { open, label } = STRINGS[note.string];
  const at = midi - open;
  const fret = at >= 0 && at <= TOP_FRET ? at : null;
  if (name === note.name) {
    if (fret !== null) return { right: true, name, fret, message: '' };
    return { right: false, name, fret, message: `${name}, but an octave too ${at > TOP_FRET ? 'high' : 'low'}. Find the one on the ${label} string.` };
  }
  if (at < 0) return { right: false, name, fret, message: `${name}: lower than the open ${label} string.` };
  if (at > TOP_FRET) return { right: false, name, fret, message: `${name}: past fret 12 on the ${label} string.` };
  const goal = fretsOf(note).reduce((best, f) => (Math.abs(f - at) < Math.abs(best - at) ? f : best));
  const by = goal - at;
  return { right: false, name, fret, message: `${name}: that's fret ${at}. Go ${frets(Math.abs(by))} ${by > 0 ? 'higher' : 'lower'}.` };
}

/** Each note's record, before it is first asked for. */
export const newStat = (): Stat => ({ streak: 0, solid: false, seen: 0, right: 0 });

/**
 * A note's record after it was asked for: found (`right`), first time (`clean`), in
 * `seconds`. Found first time and fast enough, the streak grows, and at SOLID_RUN the note
 * is solid, and stays so; anything else starts the streak again.
 */
export function record(stat = newStat(), { right, clean, seconds }: { right: boolean; clean: boolean; seconds: number }): Stat {
  const fast = right && clean && seconds < SOLID_SECONDS;
  const streak = fast ? stat.streak + 1 : 0;
  return { streak, solid: stat.solid || streak >= SOLID_RUN, seen: stat.seen + 1, right: stat.right + (right ? 1 : 0) };
}

export const solidCount = (stats: Stats) => TARGETS.filter((t) => stats[t.id]?.solid).length;

/**
 * The next note to ask for: never the one just asked (if there's another), and notes not
 * yet solid three times as often as those that are. Undefined only if the pool is empty.
 */
export function pickNext(pool: Target[], stats: Stats, lastId: string | null | undefined, random = Math.random): Target | undefined {
  const choices = pool.length > 1 ? pool.filter((t) => t.id !== lastId) : pool;
  const weights = choices.map((t) => (stats[t.id]?.solid ? 1 : 3));
  let r = random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < choices.length; i++) {
    r -= weights[i];
    if (r < 0) return choices[i];
  }
  return choices.at(-1);
}

const KEY = storageKey('learn:two-strings:v1');
export const DEFAULT_OPTIONS: DrillOptions = { strings: 'both', notes: 'naturals', time: TIME_PER_NOTE.start };

/** Whether a value read back is an object, to look inside. */
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isNumber = (value: unknown): value is number => Number.isFinite(value);
const isStrings = (value: unknown): value is StringsOption => value === 'E' || value === 'A' || value === 'both';
const isNotes = (value: unknown): value is NotesOption => value === 'naturals' || value === 'all';

/** Whether a note's record read back can be kept: any of its fields that are there have the right types. */
function isSavedStat(value: unknown): value is Partial<Stat> {
  if (!isRecord(value)) return false;
  const { streak, solid, seen, right } = value;
  return [streak, seen, right].every((n) => n === undefined || isNumber(n)) && (solid === undefined || typeof solid === 'boolean');
}

/** What this browser has kept. */
export function loadDrill(): Drill {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const savedStats = isRecord(saved) && isRecord(saved.stats) ? saved.stats : {};
    const savedOptions: Record<string, unknown> = isRecord(saved) && isRecord(saved.options) ? saved.options : {};
    const stats: Stats = {};
    for (const [id, stat] of Object.entries(savedStats)) {
      if (BY_ID.has(id) && isSavedStat(stat)) stats[id] = { ...newStat(), ...stat };
    }
    const options = { ...DEFAULT_OPTIONS };
    if (isStrings(savedOptions.strings)) options.strings = savedOptions.strings;
    if (isNotes(savedOptions.notes)) options.notes = savedOptions.notes;
    if (isNumber(savedOptions.time)) options.time = clampTime(savedOptions.time);
    return { stats, options };
  } catch {
    return { stats: {}, options: { ...DEFAULT_OPTIONS } };
  }
}

export function saveDrill(drill: Drill) {
  try {
    localStorage.setItem(KEY, JSON.stringify(drill));
  } catch {
    // Storage full or unavailable: this visit keeps it.
  }
}

export function clampTime(seconds: number): number {
  const { min, max, step } = TIME_PER_NOTE;
  return Math.min(max, Math.max(min, Math.round(seconds / step) * step));
}
