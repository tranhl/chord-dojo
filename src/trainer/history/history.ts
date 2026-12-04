import { CHORD_MAP } from '../../common/chords/chords.ts';
import { newCard } from './spaced.ts';
import { storageKey } from '../../common/storage.ts';
import type { Result } from '../attempt.types.ts';
import type { RunRecord, RunSummary } from './history.types.ts';
import type { Card, Cards } from './spaced.types.ts';
import type { Settings } from '../../settings/settings.types.ts';

/**
 * Practice history, kept in this browser's localStorage next to the settings:
 *  - runs:  one record per run, oldest first, capped at MAX_RUNS
 *  - cards: spaced-repetition state per chord (see spaced.ts)
 */
const RUNS_KEY = storageKey('runs:v1');
const CARDS_KEY = storageKey('chords:v1');
export const MAX_RUNS = 500;

const RESULTS: ReadonlySet<string> = new Set<Result>(['correct', 'slow', 'wrong', 'buzz', 'silent', 'skipped']);

const isResult = (value: unknown): value is Result => typeof value === 'string' && RESULTS.has(value);
const isChordId = (value: unknown): value is string => typeof value === 'string' && CHORD_MAP.has(value);
/** A number, and not NaN or ±Infinity. */
const isFiniteNumber = (value: unknown): value is number => Number.isFinite(value);
/** Anything stored that can have fields (an object or an array). */
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
/** `list[i]`, whatever `list` turned out to be. */
const itemAt = (list: unknown, i: number): unknown => (isRecord(list) ? list[i] : undefined);
/** Narrows a key (from Object.keys) to one of `object`'s. */
const isKeyOf = <T extends object>(object: T, key: PropertyKey): key is keyof T => key in object;

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // storage full or unavailable: keep going for this visit
  }
}

/**
 * A run as stored (see RunRecord), cleaned up: unknown results and bad times become null, bad
 * numbers fall back. Null if it isn't a run, or names a chord there isn't.
 */
export function sanitizeRun(raw: unknown): RunRecord | null {
  if (!isRecord(raw) || !Array.isArray(raw.chords)) return null;
  const chords = raw.chords.filter(isChordId);
  if (chords.length !== raw.chords.length || chords.length === 0) return null;
  const results = chords.map((_, i) => {
    const result = itemAt(raw.results, i);
    return isResult(result) ? result : null;
  });
  const times = chords.map((_, i) => {
    const time = itemAt(raw.times, i);
    return isFiniteNumber(time) && time >= 0 ? time : null;
  });
  const num = (v: unknown, fallback = 0) => (isFiniteNumber(v) ? v : fallback);
  const { bpm } = raw;
  const legacy = isFiniteNumber(bpm) && !Number.isFinite(raw.limit);
  return {
    started: num(raw.started),
    seconds: Math.max(0, num(raw.seconds)),
    mode: raw.mode === 'practice' ? 'practice' : 'challenge',
    limit: legacy ? null : num(raw.limit, 3),
    ...(legacy ? { bpm, beats: num(raw.beats, 4) } : {}),
    order: typeof raw.order === 'string' ? raw.order : 'random',
    hard: Boolean(raw.hard),
    planned: Math.max(0, num(raw.planned)),
    complete: Boolean(raw.complete),
    chords,
    results,
    times,
  };
}

export function loadRuns(): RunRecord[] {
  const raw = read(RUNS_KEY);
  return Array.isArray(raw) ? raw.map(sanitizeRun).filter((run) => run !== null).slice(-MAX_RUNS) : [];
}

/** Adds a run, if it is one (see sanitizeRun), and saves them all. */
export function addRun(runs: RunRecord[], run: unknown): RunRecord[] {
  const clean = sanitizeRun(run);
  if (!clean) return runs;
  const next = [...runs, clean].slice(-MAX_RUNS);
  write(RUNS_KEY, next);
  return next;
}

export function loadCards(): Cards {
  const raw = read(CARDS_KEY);
  const cards: Cards = {};
  if (!isRecord(raw)) return cards;
  for (const [id, card] of Object.entries(raw)) {
    if (!CHORD_MAP.has(id) || !isRecord(card)) continue;
    const clean: Card = { ...newCard() };
    for (const key of Object.keys(clean)) {
      const value = card[key];
      if (isKeyOf(clean, key) && isFiniteNumber(value)) clean[key] = value;
    }
    cards[id] = clean;
  }
  return cards;
}

export function saveCards(cards: Cards): void {
  write(CARDS_KEY, cards);
}

export function clearHistory() {
  try {
    localStorage.removeItem(RUNS_KEY);
    localStorage.removeItem(CARDS_KEY);
  } catch {
    // nothing stored
  }
}

/** Results that mean a challenge chord's time ran out before it was played right. */
const TIMED_OUT: ReadonlySet<Result | null> = new Set<Result>(['wrong', 'buzz', 'silent']);

/**
 * Each chord's change time, or null. In a challenge, a chord whose time ran out counts as
 * taking the whole limit (the least it would have taken), so misses can't flatter the
 * average. Skips, and runs without a limit (older metronome runs), stay untimed.
 */
export function changeTimes(run: RunRecord): (number | null)[] {
  return run.chords.map((_, i) => changeTime(run, run.results[i], run.times?.[i] ?? null));
}

/** One chord's change time in `run` (see changeTimes). */
export function changeTime(run: Pick<RunRecord, 'mode' | 'limit'>, result: Result | null, time: number | null): number | null {
  if (time !== null) return time;
  const limit = run.mode === 'challenge' && isFiniteNumber(run.limit) && run.limit > 0 ? run.limit : null;
  return limit !== null && TIMED_OUT.has(result) ? limit : null;
}

/** Counts for one run (see RunSummary). */
export function runSummary(run: RunRecord): RunSummary {
  const scored = run.results.filter(Boolean).length;
  const correct = run.results.filter((r) => r === 'correct').length;
  const all = changeTimes(run);
  const times = all.filter((t) => t !== null);
  return {
    played: run.chords.length,
    scored,
    correct,
    accuracy: scored ? correct / scored : null,
    averageTime: times.length ? times.reduce((a, b) => a + b, 0) / times.length : null,
    timedOut: all.filter((t, i) => t !== null && (run.times?.[i] ?? null) === null).length,
  };
}

/** Totals across runs, for the history header. */
export function historyTotals(runs: RunRecord[]) {
  const seconds = runs.reduce((sum, run) => sum + run.seconds, 0);
  const chords = runs.reduce((sum, run) => sum + run.chords.length, 0);
  const recent = runs
    .map(runSummary)
    .filter((s) => s.accuracy !== null)
    .slice(-10);
  const scored = recent.reduce((sum, s) => sum + s.scored, 0);
  const correct = recent.reduce((sum, s) => sum + s.correct, 0);
  return { runs: runs.length, seconds, chords, recentAccuracy: scored ? correct / scored : null };
}

/** Everything stored, as one JSON-ready object. */
export function exportData(settings: Settings, runs: RunRecord[], cards: Cards) {
  return { app: 'chord-dojo', version: 1, exported: new Date().toISOString(), settings, runs, cards };
}
