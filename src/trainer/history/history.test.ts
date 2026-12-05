// @vitest-environment happy-dom
import { assert, expect, test } from 'vitest';
import { review } from './spaced.ts';
import {
  sanitizeRun,
  loadRuns,
  addRun,
  loadCards,
  saveCards,
  clearHistory,
  runSummary,
  changeTimes,
  historyTotals,
  MAX_RUNS,
} from './history.ts';
import { migrateLegacyKeys } from '../../common/storage.ts';
import type { RunRecord } from './history.types.ts';

const KEYS = ['helio:runs:v1', 'helio:chords:v1'];

/** Runs `fn` against empty storage, then puts back whatever was there. */
async function withCleanStorage(fn: () => void | Promise<void>) {
  const saved = KEYS.map((key) => localStorage.getItem(key));
  try {
    KEYS.forEach((key) => localStorage.removeItem(key));
    await fn();
  } finally {
    KEYS.forEach((key, i) => (saved[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, saved[i])));
  }
}

const sampleRun = (overrides = {}) => ({
  started: 1_700_000_000_000,
  seconds: 64,
  mode: 'challenge',
  limit: 3,
  order: 'random',
  hard: false,
  planned: 4,
  complete: true,
  chords: ['C', 'G', 'D', 'Em'],
  results: ['correct', 'wrong', 'correct', 'silent'],
  times: [1.5, null, 2.5, null],
  ...overrides,
});

/** A valid run, as read back (see sanitizeRun). */
function cleaned(raw: unknown): RunRecord {
  const run = sanitizeRun(raw);
  assert(run, 'not a valid run');
  return run;
}

test('runs are cleaned up when read back', () => {
  expect(sanitizeRun(null)).toEqual(null);
  expect(sanitizeRun({ chords: 'C' })).toEqual(null);
  expect(sanitizeRun(sampleRun({ chords: ['C', 'H#'] })), 'unknown chord').toEqual(null);
  expect(sanitizeRun(sampleRun({ chords: [] })), 'empty run').toEqual(null);
  const run = sanitizeRun(sampleRun({ results: ['correct', 'maybe'], limit: 'fast', times: [1, -2, 'x'] }));
  assert(run, 'a run with bad fields is still a run');
  expect(run.results, 'bad or missing results become unscored').toEqual(['correct', null, null, null]);
  expect(run.times, 'bad or missing times become null').toEqual([1, null, null, null]);
  expect(run.limit, 'bad numbers fall back').toEqual(3);
  expect(sanitizeRun(sampleRun({ mode: 'other' }))?.mode).toEqual('challenge');

  // Runs saved by the metronome version keep their tempo.
  const legacy = sanitizeRun({ ...sampleRun(), limit: undefined, times: undefined, bpm: 80, beats: 2 });
  assert(legacy, 'a metronome run is still a run');
  expect([legacy.limit, legacy.bpm, legacy.beats, legacy.times]).toEqual([null, 80, 2, [null, null, null, null]]);
});

test('runs and chord progress are saved in this browser', async () => {
  await withCleanStorage(() => {
    expect(loadRuns()).toEqual([]);
    let runs = addRun([], sampleRun());
    runs = addRun(runs, sampleRun({ results: [null, null, null, null] }));
    runs = addRun(runs, { chords: ['nope'] });
    expect(runs.length, 'invalid runs are skipped').toEqual(2);
    expect(loadRuns(), 'reloads what was saved').toEqual(runs);

    const cards = { C: review(undefined, 'correct', 5), G: review(undefined, 'wrong', 9) };
    saveCards(cards);
    expect(loadCards()).toEqual(cards);

    localStorage.setItem(KEYS[1], JSON.stringify({ C: { ease: 'x', reps: 2 }, Zz: {} }));
    const cleaned = loadCards();
    expect(Object.keys(cleaned), 'unknown chords dropped').toEqual(['C']);
    expect([cleaned.C.ease, cleaned.C.reps], 'bad fields fall back').toEqual([2.5, 2]);

    localStorage.setItem(KEYS[0], '{not json');
    expect(loadRuns(), 'corrupt storage reads as empty').toEqual([]);

    clearHistory();
    expect([loadRuns(), loadCards()]).toEqual([[], {}]);
  });
});

test('keeps the newest runs up to the cap', async () => {
  await withCleanStorage(() => {
    let runs: RunRecord[] = [];
    for (let i = 0; i < MAX_RUNS + 5; i++) runs = [...runs, cleaned(sampleRun({ started: i }))];
    runs = addRun(runs.slice(0, MAX_RUNS), sampleRun({ started: 99999 }));
    expect(runs.length).toEqual(MAX_RUNS);
    expect(runs[runs.length - 1].started).toEqual(99999);
    expect(runs[0].started, 'oldest dropped first').toEqual(1);
  });
});

test('run summaries and totals', () => {
  const scored = cleaned(sampleRun());
  // The two timed-out chords count at the 3 s limit: (1.5 + 3 + 2.5 + 3) / 4.
  expect(runSummary(scored)).toEqual({ played: 4, scored: 4, correct: 2, accuracy: 0.5, averageTime: 2.5, timedOut: 2 });
  const unscored = cleaned(sampleRun({ results: [], times: [], seconds: 30 }));
  expect([runSummary(unscored).accuracy, runSummary(unscored).averageTime]).toEqual([null, null]);
  const totals = historyTotals([scored, unscored]);
  expect(totals).toEqual({ runs: 2, seconds: 94, chords: 8, recentAccuracy: 0.5 });
});

test('challenge chords that time out count as taking the whole limit', () => {
  const challenge = cleaned(
    sampleRun({
      chords: ['C', 'G', 'D', 'Em', 'Am'],
      results: ['correct', 'wrong', 'slow', 'buzz', 'silent'],
      times: [1.5, null, 3.4, null, null],
    }),
  );
  expect(changeTimes(challenge), 'slow keeps its real time, misses count as 3 s').toEqual([1.5, 3, 3.4, 3, 3]);

  // Practice has no limit: skips and misses stay untimed.
  const practice = cleaned(sampleRun({ mode: 'practice', results: ['correct', 'skipped', 'correct', 'wrong'] }));
  expect(changeTimes(practice)).toEqual([1.5, null, 2.5, null]);
  expect([runSummary(practice).averageTime, runSummary(practice).timedOut]).toEqual([2, 0]);

  // Older metronome runs had no time limit to count misses at.
  const legacy = cleaned({ ...sampleRun(), limit: undefined, bpm: 60, beats: 4 });
  expect(changeTimes(legacy)).toEqual([1.5, null, 2.5, null]);

  // A run where nothing was played right still has an average: every chord took the limit.
  const allMissed = cleaned(sampleRun({ results: ['wrong', 'silent', 'wrong', 'silent'], times: [null, null, null, null] }));
  expect(runSummary(allMissed).averageTime).toEqual(3);
});

test('data saved under the old app names moves to the new one, the newest name first', async () => {
  const OLDEST = 'open-chord-trainer:runs:v1';
  const OLD = 'chord-dojo:runs:v1';
  const LESSON = 'chord-dojo:learn:v1';
  await withCleanStorage(() => {
    addRun([], sampleRun());
    const current = localStorage.getItem(KEYS[0]);
    assert(current !== null, 'run saved');
    localStorage.removeItem(KEYS[0]);
    localStorage.setItem(OLD, current);
    localStorage.setItem(OLDEST, '[]');
    localStorage.setItem(LESSON, '{"done":{}}');
    migrateLegacyKeys();
    for (const key of [OLD, OLDEST, LESSON]) expect(localStorage.getItem(key), `${key} removed`).toEqual(null);
    expect(loadRuns().length, 'the newer name\'s run carried over').toEqual(1);
    expect(localStorage.getItem('helio:learn:v1'), 'every key moves, not just the trainer\'s').toEqual('{"done":{}}');

    // Newer data under the new name wins.
    localStorage.setItem(OLD, '[]');
    migrateLegacyKeys();
    expect(loadRuns().length, 'newer data kept').toEqual(1);
    expect(localStorage.getItem(OLD), 'old key removed').toEqual(null);
    localStorage.removeItem('helio:learn:v1');
  });
});
