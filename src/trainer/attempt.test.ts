import { assert, expect, test } from 'vitest';
import { CHORDS, chordOf } from '../common/chords/chords.ts';
import { magnitudeSpectrum } from '../common/audio/fft.ts';
import { analyseSpectrum, bandLevelDb, buildTemplates, judgeChroma, spectrumToChroma, STRICTNESS } from '../common/audio/chroma.ts';
import { OnsetDetector } from '../common/audio/listener.ts';
import { AttemptJudge, GRACE, SETTLE } from './attempt.ts';
import { strum } from '../common/audio/testing/synth.ts';

const SR = 48000;
const SPAN = 0.34;
const HOP = 0.04;
const LATENCY = 0.02;
const templates = buildTemplates(CHORDS);

const chromaCache = new Map<string, Float64Array>();
/** @param id a chord id, or frets */
function chromaOf(id: string | number[], seed = 1): Float64Array {
  const key = `${id}:${seed}`;
  const cached = chromaCache.get(key);
  if (cached) return cached;
  const frets = Array.isArray(id) ? id : chordOf(id).frets;
  const samples = strum(frets, { sampleRate: SR, seed });
  const chroma = spectrumToChroma(magnitudeSpectrum(samples), SR);
  if (!chroma) throw new Error(`Nothing stood out in a strum of ${id}`);
  chromaCache.set(key, chroma);
  return chroma;
}

function makeJudge(threshold: number | null = null) {
  return new AttemptJudge({ templates, getLevel: () => STRICTNESS.normal, getBuzzThreshold: () => threshold });
}

/**
 * Feeds frames as the listener would: every 40 ms, each covering the last 0.34 s of audio.
 * `heard(start, end)` describes the audio in a frame (real-world times) and returns
 * { chroma, onset, levelDb, buzzDb } or null for silence. Returns the first verdict, if any.
 */
function play(
  judge: AttemptJudge,
  from: number,
  to: number,
  heard: (start: number, end: number) => { chroma?: Float64Array; onset?: boolean; levelDb?: number; buzzDb?: number } | null,
) {
  for (let now = from; now < to; now += HOP) {
    const start = now - SPAN;
    const sound = heard(start, now);
    const frame = {
      time: now - SPAN / 2 + LATENCY, // as reported: centre of the window, before latency correction
      span: SPAN,
      levelDb: sound?.levelDb,
      voiced: Boolean(sound?.chroma),
      onset: Boolean(sound?.onset),
      chroma: sound?.chroma ?? null,
      buzzDb: sound?.buzzDb ?? null,
    };
    const verdict = judge.addFrame(frame, LATENCY);
    if (verdict) return { verdict, at: now };
  }
  return { verdict: null, at: to };
}

/** The level of a chord strummed at `at`, as the window reads it: fading 6 dB a second. */
const fading = (at: number, end: number) => -20 - 6 * Math.max(0, end - at);

/**
 * The previous chord (strummed at `previousAt`) rings until `strumAt`, then the new one:
 * the window reads as whichever fills most of it.
 */
const change =
  (previous: string | number[], next: string | number[], strumAt: number, buzzDb = -60, previousAt = strumAt - 1.5) =>
  (start: number, end: number) => {
    const newPart = Math.max(0, end - Math.max(start, strumAt));
    const onset = end >= strumAt && end - strumAt < HOP;
    const levelDb = newPart > 0 ? fading(strumAt, end) : fading(previousAt, end);
    return { chroma: chromaOf(newPart > SPAN / 2 ? next : previous), onset, levelDb, buzzDb };
  };

test('a chord is accepted moments after the strum, timed from the strum', () => {
  const judge = makeJudge();
  judge.begin({ index: 0, chordId: 'C', shownAt: 10 });
  const { verdict, at } = play(judge, 9.6, 14, change('G', 'C', 11.2));
  assert(verdict, 'C was never recognised');
  expect([verdict.result, verdict.chordId, verdict.index]).toEqual(['correct', 'C', 0]);
  expect(Math.abs(verdict.time - 1.2) < 0.05, `change time ${verdict.time.toFixed(3)} s, expected 1.2 s`).toBeTruthy();
  expect(at - 11.2 < GRACE, `accepted ${(at - 11.2).toFixed(2)} s after the strum: too slow to fit the grace period`).toBeTruthy();
  expect(judge.addFrame({ time: 13, span: SPAN, voiced: true, chroma: chromaOf('C') }, LATENCY), 'only once').toEqual(null);
});

test('a stray onset just after the chord appears does not set the time', () => {
  const judge = makeJudge();
  judge.begin({ index: 0, chordId: 'C', shownAt: 10 });
  // A knock (or the sound cue) right after the change, then a strum whose onset went
  // unnoticed: it still counts, as it is louder than G was, and the time comes from when
  // C filled the window, not the knock.
  const sound = (start: number, end: number) => {
    const heard = change('G', 'C', 11.2)(start, end);
    return { ...heard, onset: end >= 10.05 && end < 10.05 + HOP, levelDb: heard.levelDb + (end > 11.2 ? 4 : 0) };
  };
  const { verdict } = play(judge, 9.6, 14, sound);
  assert(verdict, 'C was never recognised');
  expect(Math.abs(verdict.time - 1.2) < 0.06, `change time ${verdict.time.toFixed(3)} s, expected about 1.2 s`).toBeTruthy();
});

test('the previous chord ringing on never counts, and time-out reports what was heard', () => {
  const judge = makeJudge();
  judge.begin({ index: 3, chordId: 'C', shownAt: 10 });
  expect(play(judge, 9.6, 13, () => ({ chroma: chromaOf('G') })).verdict).toEqual(null);
  const verdict = judge.timeout();
  assert(verdict, 'no verdict');
  expect([verdict.result, verdict.ranked[0].id, verdict.time]).toEqual(['wrong', 'G', null]);
});

test('the chord has to be strummed after it appears', () => {
  const judge = makeJudge();
  // The same chord was already ringing (a single-chord pool): it has to be strummed again.
  judge.begin({ index: 0, chordId: 'E', shownAt: 10 });
  expect(play(judge, 9.5, 12, (start: number, end: number) => ({ chroma: chromaOf('E'), levelDb: fading(9.7, end) })).verdict).toEqual(null);
  const { verdict } = play(judge, 12, 14, change('E', 'E', 12.5, -60, 9.7));
  expect(verdict && Math.abs(verdict.time - 2.5) < 0.05, JSON.stringify(verdict)).toBeTruthy();
});

test('the last chord ringing on, or the fingers leaving it, never count as the next', () => {
  // Dm, fingers lifting off the top string as the hand moves to D: it sounds nearly like D.
  const dmLifted = [-1, -1, 0, 2, 3, -1];
  const dmTrail = chromaOf(dmLifted);
  expect(judgeChroma(dmTrail, 'D', templates, STRICTNESS.normal).ok, 'the trail matches D, or this test proves nothing').toBeTruthy();

  const judge = makeJudge();
  judge.begin({ index: 0, chordId: 'D', shownAt: 10 });
  // A knock as the fingers leave the strings, inside the settling time.
  const trail = (start: number, end: number) => ({ chroma: dmTrail, levelDb: fading(9.75, end), onset: end >= 10 + SETTLE / 2 && end < 10 + SETTLE / 2 + HOP });
  expect(play(judge, 9.6, 12, trail).verdict, 'the Dm trail counted as D').toEqual(null);

  // Then D is strummed for real.
  const { verdict } = play(judge, 12, 14, change(dmLifted, 'D', 12.3, -60, 9.75));
  expect(verdict?.result === 'correct' && Math.abs(verdict.time - 2.3) < 0.05, JSON.stringify(verdict)).toBeTruthy();
});

test('silence, skipping, and nothing after the verdict', () => {
  const judge = makeJudge();
  judge.begin({ index: 1, chordId: 'D', shownAt: 0 });
  play(judge, 0, 2, () => null);
  expect(judge.timeout()?.result).toEqual('silent');
  expect(judge.timeout(), 'one verdict per attempt').toEqual(null);

  // The last chord stopped as this one appeared: its tail isn't a wrong chord.
  judge.begin({ index: 1, chordId: 'D', shownAt: 10 });
  play(judge, 9.5, 12, (start: number) => (start < 10 ? { chroma: chromaOf('G') } : null));
  expect(judge.timeout()?.result).toEqual('silent');

  judge.begin({ index: 2, chordId: 'D', shownAt: 5 });
  expect(judge.skip()?.result).toEqual('skipped');
  judge.begin({ index: 3, chordId: 'D', shownAt: 9 });
  judge.cancel();
  expect(judge.timeout()).toEqual(null);
});

test('with buzz detection, the chord must ring clean before it counts', () => {
  const buzzing = makeJudge(-50);
  buzzing.begin({ index: 0, chordId: 'G', shownAt: 0 });
  expect(play(buzzing, 0, 3, change('C', 'G', 0.5, -20)).verdict, 'buzzing G accepted').toEqual(null);
  const verdict = buzzing.timeout();
  assert(verdict, 'no verdict');
  expect([verdict.result, verdict.buzzDb]).toEqual(['buzz', -20]);

  const fixed = makeJudge(-50);
  fixed.begin({ index: 0, chordId: 'G', shownAt: 0 });
  // Buzzes at first, then the player presses harder at 1.5 s without strumming again.
  const sound = (start: number, end: number) => ({ ...change('C', 'G', 0.5)(start, end), buzzDb: end < 1.5 ? -20 : -60 });
  const result = play(fixed, 0, 3, sound);
  assert(result.verdict?.result === 'correct' && result.at >= 1.5, JSON.stringify(result));
  expect(Math.abs(result.verdict.time - 0.5) < 0.05, 'still timed from the strum').toBeTruthy();

  const off = makeJudge(null);
  off.begin({ index: 0, chordId: 'G', shownAt: 0 });
  expect(play(off, 0, 3, change('C', 'G', 0.5, -20)).verdict?.result, 'without buzz detection (a distorted tone), buzz is ignored').toEqual('correct');
});

/**
 * Runs real audio through the listener's analysis: silence, then `frets` strummed at
 * `strumAt` (one string every `strumMs`), framed every 40 ms over the last 16384 samples.
 */
function listenTo(judge: AttemptJudge, frets: number[], { strumAt = 1, strumMs = 10, seed = 1 } = {}) {
  const size = 16384;
  const end = strumAt + 1.5;
  const audio = strum(frets, { sampleRate: SR, offset: -strumAt, length: Math.ceil(end * SR), strumMs, seed });
  const onsets = new OnsetDetector(SR);
  for (let now = size / SR; now < end; now += HOP) {
    const window = audio.subarray(Math.round(now * SR) - size, Math.round(now * SR));
    const mag = magnitudeSpectrum(window);
    const levelDb = bandLevelDb(mag, SR);
    const voiced = levelDb > -50;
    const heard = voiced ? analyseSpectrum(mag, SR) : null;
    const frame = {
      time: now - size / SR / 2,
      span: size / SR,
      levelDb,
      voiced,
      onset: onsets.detect(window, now, voiced),
      chroma: heard?.chroma ?? null,
      notes: heard?.notes ?? null,
      buzzDb: null,
    };
    const verdict = judge.addFrame(frame, 0);
    if (verdict) return { verdict, at: now };
  }
  return { verdict: null, at: end };
}

test('a slow strum is judged on every string, not just the first ones to sound', () => {
  // G with the B string a fret too high: the first frames hear only the low strings, which are right.
  const wrong = [3, 2, 0, 0, 1, 3];
  for (const strumMs of [10, 25, 40]) {
    for (const seed of [1, 2, 3]) {
      const judge = makeJudge();
      judge.begin({ index: 0, chordId: 'G', shownAt: 0 });
      const { verdict, at } = listenTo(judge, wrong, { strumMs, seed });
      expect(!verdict, `G with a wrong B string accepted ${(at - 1).toFixed(2)} s into a ${strumMs} ms-a-string strum (seed ${seed})`).toBeTruthy();

      const right = makeJudge();
      right.begin({ index: 0, chordId: 'G', shownAt: 0 });
      const played = listenTo(right, chordOf('G').frets, { strumMs, seed });
      assert(played.verdict?.result === 'correct', `G strummed at ${strumMs} ms a string was never accepted (seed ${seed})`);
      expect(played.at - 1 < GRACE + 0.1, `G accepted ${(played.at - 1).toFixed(2)} s after the strum`).toBeTruthy();
      expect(Math.abs(played.verdict.time - 1) < 0.08, `G timed at ${played.verdict.time.toFixed(3)} s, expected 1 s`).toBeTruthy();
    }
  }
});
