import { CHORD_MAP } from '../../common/chords/chords.js';
import { newCard } from './spaced.js';
import { storageKey } from '../../common/storage.js';

/**
 * Practice history, kept in this browser's localStorage next to the settings:
 *  - runs:  one record per run, oldest first, capped at MAX_RUNS
 *  - cards: spaced-repetition state per chord (see spaced.js)
 */
const RUNS_KEY = storageKey('runs:v1');
const CARDS_KEY = storageKey('chords:v1');
export const MAX_RUNS = 500;

const RESULTS = new Set(['correct', 'slow', 'wrong', 'buzz', 'silent', 'skipped']);

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // storage full or unavailable: keep going for this visit
  }
}

/**
 * A run: { started (ms since epoch), seconds, mode ('challenge' | 'practice'), limit (seconds per
 * chord, or the practice target), order, hard, planned (0 = endless), complete,
 * chords: [id], results: [result | null], times: [seconds | null] }.
 * results: 'correct' | 'slow' (right, but after the time) | 'wrong' | 'buzz' | 'silent' | 'skipped'.
 * times: how long each change took, for chords that were played. Runs from before the timer
 * (metronome versions) keep their bpm and beats instead of a limit.
 */
export function sanitizeRun(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.chords)) return null;
  const chords = raw.chords.filter((id) => CHORD_MAP.has(id));
  if (chords.length !== raw.chords.length || chords.length === 0) return null;
  const results = chords.map((_, i) => (RESULTS.has(raw.results?.[i]) ? raw.results[i] : null));
  const times = chords.map((_, i) => (Number.isFinite(raw.times?.[i]) && raw.times[i] >= 0 ? raw.times[i] : null));
  const num = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);
  const legacy = Number.isFinite(raw.bpm) && !Number.isFinite(raw.limit);
  return {
    started: num(raw.started),
    seconds: Math.max(0, num(raw.seconds)),
    mode: raw.mode === 'practice' ? 'practice' : 'challenge',
    limit: legacy ? null : num(raw.limit, 3),
    ...(legacy ? { bpm: raw.bpm, beats: num(raw.beats, 4) } : {}),
    order: typeof raw.order === 'string' ? raw.order : 'random',
    hard: Boolean(raw.hard),
    planned: Math.max(0, num(raw.planned)),
    complete: Boolean(raw.complete),
    chords,
    results,
    times,
  };
}

export function loadRuns() {
  const raw = read(RUNS_KEY);
  return Array.isArray(raw) ? raw.map(sanitizeRun).filter(Boolean).slice(-MAX_RUNS) : [];
}

export function addRun(runs, run) {
  const clean = sanitizeRun(run);
  if (!clean) return runs;
  const next = [...runs, clean].slice(-MAX_RUNS);
  write(RUNS_KEY, next);
  return next;
}

export function loadCards() {
  const raw = read(CARDS_KEY);
  const cards = {};
  if (!raw || typeof raw !== 'object') return cards;
  for (const [id, card] of Object.entries(raw)) {
    if (!CHORD_MAP.has(id) || !card || typeof card !== 'object') continue;
    const clean = { ...newCard() };
    for (const key of Object.keys(clean)) if (Number.isFinite(card[key])) clean[key] = card[key];
    cards[id] = clean;
  }
  return cards;
}

export function saveCards(cards) {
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
const TIMED_OUT = new Set(['wrong', 'buzz', 'silent']);

/**
 * Each chord's change time, or null. In a challenge, a chord whose time ran out counts as
 * taking the whole limit (the least it would have taken), so misses can't flatter the
 * average. Skips, and runs without a limit (older metronome runs), stay untimed.
 */
export function changeTimes(run) {
  return run.chords.map((_, i) => changeTime(run, run.results[i], run.times?.[i] ?? null));
}

/** One chord's change time in `run` (see changeTimes). */
export function changeTime(run, result, time) {
  if (time !== null) return time;
  const limit = run.mode === 'challenge' && Number.isFinite(run.limit) && run.limit > 0 ? run.limit : null;
  return limit !== null && TIMED_OUT.has(result) ? limit : null;
}

/**
 * Counts for one run. `accuracy` and `averageTime` are null when there is nothing to base
 * them on. `timedOut`: how many chords count at the full limit in `averageTime`.
 */
export function runSummary(run) {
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
export function historyTotals(runs) {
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
export function exportData(settings, runs, cards) {
  return { app: 'chord-dojo', version: 1, exported: new Date().toISOString(), settings, runs, cards };
}
