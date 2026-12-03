import { test, assert, assertEqual } from './harness.js';
import { review } from '../js/spaced.js';
import {
  sanitizeRun,
  loadRuns,
  addRun,
  loadCards,
  saveCards,
  clearHistory,
  runSummary,
  historyTotals,
  MAX_RUNS,
} from '../js/history.js';
import { migrateLegacyKeys } from '../js/storage.js';

const KEYS = ['chord-dojo:runs:v1', 'chord-dojo:chords:v1'];

/** Runs `fn` against empty storage, then puts back whatever was there. */
async function withCleanStorage(fn) {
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

test('history: runs are cleaned up when read back', () => {
  assertEqual(sanitizeRun(null), null);
  assertEqual(sanitizeRun({ chords: 'C' }), null);
  assertEqual(sanitizeRun(sampleRun({ chords: ['C', 'H#'] })), null, 'unknown chord');
  assertEqual(sanitizeRun(sampleRun({ chords: [] })), null, 'empty run');
  const run = sanitizeRun(sampleRun({ results: ['correct', 'maybe'], limit: 'fast', times: [1, -2, 'x'] }));
  assertEqual(run.results, ['correct', null, null, null], 'bad or missing results become unscored');
  assertEqual(run.times, [1, null, null, null], 'bad or missing times become null');
  assertEqual(run.limit, 3, 'bad numbers fall back');
  assertEqual(sanitizeRun(sampleRun({ mode: 'other' })).mode, 'challenge');

  // Runs saved by the metronome version keep their tempo.
  const legacy = sanitizeRun({ ...sampleRun(), limit: undefined, times: undefined, bpm: 80, beats: 2 });
  assertEqual([legacy.limit, legacy.bpm, legacy.beats, legacy.times], [null, 80, 2, [null, null, null, null]]);
});

test('history: runs and chord progress are saved in this browser', async () => {
  await withCleanStorage(() => {
    assertEqual(loadRuns(), []);
    let runs = addRun([], sampleRun());
    runs = addRun(runs, sampleRun({ results: [null, null, null, null] }));
    runs = addRun(runs, { chords: ['nope'] });
    assertEqual(runs.length, 2, 'invalid runs are skipped');
    assertEqual(loadRuns(), runs, 'reloads what was saved');

    const cards = { C: review(undefined, 'correct', 5), G: review(undefined, 'wrong', 9) };
    saveCards(cards);
    assertEqual(loadCards(), cards);

    localStorage.setItem(KEYS[1], JSON.stringify({ C: { ease: 'x', reps: 2 }, Zz: {} }));
    const cleaned = loadCards();
    assertEqual(Object.keys(cleaned), ['C'], 'unknown chords dropped');
    assertEqual([cleaned.C.ease, cleaned.C.reps], [2.5, 2], 'bad fields fall back');

    localStorage.setItem(KEYS[0], '{not json');
    assertEqual(loadRuns(), [], 'corrupt storage reads as empty');

    clearHistory();
    assertEqual([loadRuns(), loadCards()], [[], {}]);
  });
});

test('history: keeps the newest runs up to the cap', async () => {
  await withCleanStorage(() => {
    let runs = [];
    for (let i = 0; i < MAX_RUNS + 5; i++) runs = [...runs, sanitizeRun(sampleRun({ started: i }))];
    runs = addRun(runs.slice(0, MAX_RUNS), sampleRun({ started: 99999 }));
    assertEqual(runs.length, MAX_RUNS);
    assertEqual(runs[runs.length - 1].started, 99999);
    assertEqual(runs[0].started, 1, 'oldest dropped first');
  });
});

test('history: run summaries and totals', () => {
  const scored = sanitizeRun(sampleRun());
  assertEqual(runSummary(scored), { played: 4, scored: 4, correct: 2, accuracy: 0.5, averageTime: 2 });
  const unscored = sanitizeRun(sampleRun({ results: [], times: [], seconds: 30 }));
  assertEqual([runSummary(unscored).accuracy, runSummary(unscored).averageTime], [null, null]);
  const totals = historyTotals([scored, unscored]);
  assertEqual(totals, { runs: 2, seconds: 94, chords: 8, recentAccuracy: 0.5 });
});

test('history saved under the old app name moves to the new one', async () => {
  const OLD = 'open-chord-trainer:runs:v1';
  const savedOld = localStorage.getItem(OLD);
  try {
    await withCleanStorage(() => {
      addRun([], sampleRun());
      const current = localStorage.getItem(KEYS[0]);
      localStorage.removeItem(KEYS[0]);
      localStorage.setItem(OLD, current);
      migrateLegacyKeys();
      assertEqual(localStorage.getItem(OLD), null, 'old key removed');
      assertEqual(loadRuns().length, 1, 'run carried over');

      // Newer data under the new name wins.
      localStorage.setItem(OLD, '[]');
      migrateLegacyKeys();
      assertEqual(loadRuns().length, 1, 'newer data kept');
      assertEqual(localStorage.getItem(OLD), null, 'old key removed');
    });
  } finally {
    if (savedOld === null) localStorage.removeItem(OLD);
    else localStorage.setItem(OLD, savedOld);
  }
});
