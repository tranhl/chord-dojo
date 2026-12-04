import { expect, test } from 'vitest';
import { CHORDS, chordOf } from '../common/chords/chords.ts';
import { magnitudeSpectrum } from '../common/audio/fft.ts';
import { analyseSpectrum, bandLevelDb, buildTemplates, STRICTNESS } from '../common/audio/chroma.ts';
import { COARSE_ONSET, ONSET_THRESHOLD, OnsetDetector, STRONG_ONSET, locateOnset } from '../common/audio/listener.ts';
import { CLICK, CLICK_ATTACK, CLICK_HZ, CLICK_LENGTH } from './metronome.ts';
import {
  BarJudge,
  CUSTOM,
  PATTERNS,
  PROGRESSIONS,
  currentPattern,
  currentProgression,
  gradeStrum,
  matchStrums,
  maxBpm,
  nextStrum,
  patternText,
  planRun,
  regrid,
  timingSummary,
} from './rhythm.ts';
import { counts, slotLabel } from './text.ts';
import { amp, strum } from '../common/audio/testing/synth.ts';
import type { ToneName } from '../common/audio/chroma.types.ts';
import type { AmpOptions, StrumOptions } from '../common/audio/testing/synth.types.ts';
import type { Slot } from './rhythm.types.ts';

const SR = 48000;
const SIZE = 16384;
const HOP = 0.04;
const templates = buildTemplates(CHORDS);
/** A preset, by id. */
function byId<T extends { id: string }>(presets: T[], id: string): T {
  const preset = presets.find((p) => p.id === id);
  if (!preset) throw new Error(`No preset ${id}`);
  return preset;
}
const pattern = (id: string) => byId(PATTERNS, id);
const progression = (id: string) => byId(PROGRESSIONS, id);

/**
 * Mixes strums ({ frets, at, until, ...synth options }) into one recording `length` seconds
 * long. A strum with `until` is damped then, as fretting fingers lifting for the next chord do.
 */
function record(events: (StrumOptions & { frets: number[]; at: number; until?: number })[], length: number): Float32Array {
  const audio = new Float32Array(Math.ceil(length * SR));
  for (const { frets, at, until, ...opts } of events) {
    const sound = strum(frets, { sampleRate: SR, offset: -at, length: audio.length, ...opts });
    for (let i = 0; i < audio.length; i++) {
      const damped = until !== undefined && i / SR > until ? Math.exp(-(i / SR - until) * 60) : 1;
      audio[i] += sound[i] * damped;
    }
  }
  return audio;
}

/** Runs the listener's analysis over a recording, frame by frame, as the app does. */
function* frames(audio: Float32Array, { notes = false, tone = 'clean' }: { notes?: boolean; tone?: ToneName } = {}) {
  const onsets = new OnsetDetector(SR, { maxHz: 3000, threshold: ONSET_THRESHOLD[tone] });
  for (let now = SIZE / SR; now < audio.length / SR; now += HOP) {
    const end = Math.round(now * SR);
    const window = audio.subarray(end - SIZE, end);
    const mag = magnitudeSpectrum(window);
    const levelDb = bandLevelDb(mag, SR);
    const voiced = levelDb > -50;
    // As the Rhythm tab does: a strum out of silence counts before it fills the frame.
    const onset = onsets.detect(window, now, voiced || onsets.newestLevelDb(window) > -50);
    const flux = onsets.lastFlux;
    const heard = notes && voiced ? analyseSpectrum(mag, SR) : null;
    yield { now, window, onset, flux, voiced: Boolean(heard?.chroma), chroma: heard?.chroma ?? null, notes: heard?.notes ?? null, time: now - SIZE / SR / 2, span: SIZE / SR };
  }
}

/** Strum times as the Rhythm tab hears them: an onset, pinned down by locateOnset where it can. */
function heardStrums(audio: Float32Array, { ignoreHz = [], tone }: { ignoreHz?: number[]; tone?: ToneName } = {}): number[] {
  const times: number[] = [];
  for (const frame of frames(audio, { tone })) {
    if (!frame.onset) continue;
    const before = locateOnset(frame.window, SR, 0.1, { ignoreHz }) ?? (frame.flux >= STRONG_ONSET ? COARSE_ONSET : null);
    if (before !== null) times.push(frame.now - before);
  }
  return times;
}

test('a run is laid out bar by bar, slot by slot', () => {
  const plan = planRun({ progression: progression('pop'), pattern: pattern('folk'), bpm: 120, repeats: 2 });
  expect(plan.beat).toBe(0.5);
  expect(plan.barLength).toBe(2);
  expect(plan.bars.map((b) => b.chordId)).toEqual(['G', 'D', 'Em', 'C', 'G', 'D', 'Em', 'C']);
  expect(plan.strums.length).toBe(8 * 6); // D · DU · UDU has six strums a bar
  expect(plan.strums.slice(0, 6).map((s) => [s.at, s.dir])).toEqual([
    [0, 'D'],
    [0.5, 'D'],
    [0.75, 'U'],
    [1.25, 'U'],
    [1.5, 'D'],
    [1.75, 'U'],
  ]);
  expect(plan.length).toBe(16);
});

test('heard strums are paired with the nearest slot, once each', () => {
  const planned = [{ at: 0 }, { at: 0.25 }, { at: 0.5 }, { at: 1 }];
  const { strums, extras } = matchStrums(planned, [0.02, 0.2, 0.26, 0.7, 1.12]);
  expect(strums.map((s) => s.offset && Math.round(s.offset * 1000))).toEqual([20, 10, null, 120]);
  expect(extras.map((t) => Math.round(t * 1000))).toEqual([200, 700]);
  expect([0, 0.02, -0.05, 0.08, -0.1, null].map(gradeStrum)).toEqual(['tight', 'tight', 'close', 'late', 'early', 'missed']);

  const summary = timingSummary({ strums, extras });
  expect(summary).toMatchObject({ planned: 4, heard: 3, missed: 1, extra: 2, tight: 2, close: 0, onBeat: 0.5 });
  expect(summary.lean).toBeCloseTo(0.05, 5);
});

test('strums are timed to within a few milliseconds', () => {
  // Strums 0.6 s apart, each struck at a known time, under the conditions below (acoustic,
  // then electric through an amp). Down
  // strums of G alternate with up strums of its top three strings over G still ringing.
  const G = chordOf('G').frets;
  const upstroke = [-1, -1, -1, 0, 0, 3];
  const conditions: { label: string; opts: StrumOptions; amp?: AmpOptions; tone?: ToneName }[] = [
    { label: 'clean', opts: { seed: 1 } },
    { label: 'slow strum', opts: { seed: 2, strumMs: 25 } },
    { label: 'noisy room', opts: { seed: 3, noiseDb: -40 } },
    { label: 'laptop mic', opts: { seed: 4, lowCutHz: 200 } },
    { label: 'soft', opts: { seed: 5, level: 0.3 } },
    { label: 'very noisy room', opts: { seed: 6, noiseDb: -35 } },
    { label: 'pick noise', opts: { seed: 7, pick: 0.5 } },
    { label: 'quiet mic', opts: { seed: 8, level: 0.1 } },
    { label: 'electric, crunch', opts: { seed: 9 }, amp: { drive: 2, cabHz: 4500 } },
    { label: 'electric, high gain', opts: { seed: 10 }, amp: { drive: 10, cabHz: 4000 }, tone: 'distorted' },
  ];
  const errors: number[] = [];
  const misses: string[] = [];
  for (const { label, opts, amp: ampTone, tone } of conditions) {
    const times = [0.5, 1.1, 1.7, 2.3, 2.9, 3.5];
    const events = times.map((at, i) => ({ frets: i % 2 ? upstroke : G, at, ...opts, seed: (opts.seed ?? 1) * 10 + i, level: (opts.level ?? 1) * (i % 2 ? 0.6 : 1) }));
    // The synthesizer strikes string s at `at` + s × strumMs, so an up strum's first sound
    // (the G string) comes three strings in.
    const struck = times.map((at, i) => at + ((i % 2 ? 3 : 0) * (opts.strumMs ?? 10)) / 1000);
    // An amp distorts the whole sound at once, chords ringing into each other included.
    const audio = record(events, 4.2);
    if (ampTone) amp(audio, { sampleRate: SR, ...ampTone });
    const heard = heardStrums(audio, { tone });
    const { strums, extras } = matchStrums(struck.map((at) => ({ at })), heard, 0.06);
    strums.forEach((s, i) => (s.offset === null ? misses.push(`${label} #${i}`) : errors.push(Math.abs(s.offset))));
    if (extras.length) misses.push(`${label}: ${extras.length} extra`);
  }
  errors.sort((a, b) => a - b);
  const ms = (s: number) => `${(s * 1000).toFixed(1)} ms`;
  console.info(`strum timing error: median ${ms(errors[errors.length >> 1])}, worst ${ms(errors[errors.length - 1])}`);
  expect(misses, 'strums missed or heard twice').toEqual([]);
  expect(errors[errors.length >> 1], 'median error').toBeLessThan(0.008);
  expect(errors[Math.floor(errors.length * 0.9)], '90th percentile').toBeLessThan(0.015);
  expect(errors[errors.length - 1], 'worst error (a slow up strum, spread over 50 ms)').toBeLessThan(0.025);
});

/** Adds metronome clicks ({ at, accent }) to a recording, shaped as the app plays them. */
function addClicks(audio: Float32Array, clicks: { at: number; accent: boolean }[], level: number): void {
  for (const { at, accent } of clicks) {
    const hz = accent ? CLICK.accent : CLICK.beat;
    const from = Math.round(at * SR);
    const to = Math.min(audio.length, Math.round((at + CLICK_LENGTH) * SR));
    for (let i = from; i < to; i++) {
      const t = i / SR - at;
      const env = t < CLICK_ATTACK ? 1e-4 ** (1 - t / CLICK_ATTACK) : 1e-4 ** ((t - CLICK_ATTACK) / (CLICK_LENGTH - CLICK_ATTACK));
      audio[i] += level * (accent ? 1 : 0.63) * env * Math.sin(2 * Math.PI * hz * t);
    }
  }
}

test('the metronome is never taken for a strum', () => {
  // A click every 0.3 s, as loud at the mic as the pick's attack, with a strum 20–40 ms
  // behind every other click: strums are timed to themselves, not to the click before them.
  const G = chordOf('G').frets;
  const clicks = Array.from({ length: 13 }, (_, i) => ({ at: 0.5 + i * 0.3, accent: i % 4 === 0 }));
  const lags = [0.02, 0.04, 0.03, 0.025, 0.035, 0.04];
  const struck = lags.map((lag, i) => clicks[i * 2].at + lag);
  const audio = record(struck.map((at, i) => ({ frets: G, at, seed: 50 + i })), 4.4);
  addClicks(audio, clicks, 0.3);
  const { strums, extras } = matchStrums(struck.map((at) => ({ at })), heardStrums(audio, { ignoreHz: CLICK_HZ }), 0.06);
  expect(extras, 'clicks heard as strums').toEqual([]);
  const errors = strums.map((s) => s.offset !== null && Math.round(Math.abs(s.offset) * 1000));
  expect(errors.every((ms) => ms !== false && ms <= 12), `timing errors (ms): ${errors}`).toBe(true);
});

test("each bar's chord is judged on its own, string by string", () => {
  // G – D – Em – C at 120 bpm, one strum a bar, each damped at the change: C is played
  // with the B string a fret up (a stray C♯).
  const plan = planRun({ progression: progression('pop'), pattern: pattern('whole'), bpm: 120 });
  const start = 0.5;
  const played: Record<string, number[]> = {
    G: chordOf('G').frets,
    D: chordOf('D').frets,
    Em: chordOf('Em').frets,
    C: [-1, 3, 2, 0, 2, 0],
  };
  const events = plan.bars.map((bar, i) => ({ frets: played[bar.chordId], at: start + bar.start, until: start + bar.end, seed: 30 + i }));
  const audio = record(events, start + plan.length + 0.2);
  const judge = new BarJudge({ templates, getLevel: () => STRICTNESS.normal });
  for (const frame of frames(audio, { notes: true })) {
    const from = frame.time - frame.span / 2 - start;
    const to = frame.time + frame.span / 2 - start;
    const bar = plan.bars.find((b) => from >= b.start && to <= b.end);
    if (bar) judge.addFrame(bar, frame);
  }
  const verdicts = plan.bars.map((bar) => judge.verdict(bar));
  expect(verdicts.map((v) => v.result)).toEqual(['clean', 'clean', 'clean', 'stray']);
  expect(verdicts[3].detail).toEqual([1]); // C♯
});

test('a slot tapped goes rest → down → up → rest', () => {
  expect(([null, 'D', 'U'] satisfies Slot[]).map(nextStrum)).toEqual(['D', 'U', null]);
  expect(nextStrum(undefined)).toBe('D');
});

test("the settings' pattern and progression: a preset, or the player's own", () => {
  expect(currentPattern({ pattern: 'folk', customPattern: null })).toBe(pattern('folk'));
  const slots: Slot[] = ['D', null, null, 'U', 'D', null, null, 'U'];
  expect(currentPattern({ pattern: CUSTOM, customPattern: slots })).toEqual({ id: CUSTOM, label: 'Custom (D··UD··U)', slots });

  expect(currentProgression({ progression: 'blues', customProgression: ['G'] })).toBe(progression('blues'));
  const mine = currentProgression({ progression: CUSTOM, customProgression: ['G', 'Em', 'C', 'D'] });
  expect(mine).toEqual({ id: CUSTOM, label: 'G – Em – C – D', chords: ['G', 'Em', 'C', 'D'] });
  expect(currentProgression({ progression: CUSTOM, customProgression: Array<string>(8).fill('A') }).label).toBe(
    'Your 8-bar progression',
  );

  // A custom pattern plans like a preset.
  const plan = planRun({ progression: mine, pattern: currentPattern({ pattern: CUSTOM, customPattern: slots }), bpm: 120 });
  expect(plan.bars.map((b) => b.chordId)).toEqual(['G', 'Em', 'C', 'D']);
  expect(plan.strums.filter((s) => s.bar === 0).map((s) => [s.slot, s.dir])).toEqual([
    [0, 'D'],
    [3, 'U'],
    [4, 'D'],
    [7, 'U'],
  ]);
});

/** A pattern written as text, one character a slot: 'D·DU'. */
const slotsOf = (text: string): Slot[] => [...text].map((c) => (c === 'D' || c === 'U' ? c : null));

test('a pattern in sixteenths is laid out a quarter of a beat a slot', () => {
  const every = currentPattern({ pattern: CUSTOM, customPattern: slotsOf('DDDDDDDDDDDDDDDD') });
  const plan = planRun({ progression: progression('pop'), pattern: every, bpm: 60, repeats: 1 });
  expect(plan.slot).toBe(0.25);
  expect(plan.strums.length).toBe(4 * 16);
  // Bar 2: every slot, 1 e & a 2 e & a …, a quarter of a second apart from its downbeat at 4 s.
  expect(plan.strums.filter((s) => s.bar === 1).map((s) => [s.slot, s.at])).toEqual(
    Array.from({ length: 16 }, (_, i) => [i, 4 + i * 0.25]),
  );

  const funk = currentPattern({ pattern: CUSTOM, customPattern: slotsOf('DU·U·UD·D··U·UDU') });
  expect(funk.label).toBe('Custom (DU·U·UD·D··U·UDU)');
  const strums = planRun({ progression: progression('pop'), pattern: funk, bpm: 60 }).strums.filter((s) => s.bar === 0);
  expect(strums.map((s) => [s.slot, s.at, s.dir])).toEqual([
    [0, 0, 'D'],
    [1, 0.25, 'U'],
    [3, 0.75, 'U'],
    [5, 1.25, 'U'],
    [6, 1.5, 'D'],
    [8, 2, 'D'],
    [11, 2.75, 'U'],
    [13, 3.25, 'U'],
    [14, 3.5, 'D'],
    [15, 3.75, 'U'],
  ]);
});

test('sixteenths go half as fast as eighths, and a pattern moves between the two', () => {
  expect(maxBpm(pattern('eighths'))).toBe(140);
  expect(maxBpm({ slots: slotsOf('D···············') })).toBe(70);
  // At their fastest, sixteenths are as far apart as eighths at theirs.
  const sixteenth = planRun({ progression: progression('pop'), pattern: { slots: Array<Slot>(16).fill('D') }, bpm: 70 }).slot;
  expect(sixteenth).toBeCloseTo(planRun({ progression: progression('pop'), pattern: pattern('eighths'), bpm: 140 }).slot, 10);

  const folk = pattern('folk').slots;
  expect(patternText(regrid(folk, 16))).toBe('D···D·U···U·D·U·');
  expect(regrid(regrid(folk, 16), 8)).toEqual(folk);
  expect(patternText(regrid(slotsOf('DUUDDUUDDUUDDUUD'), 8))).toBe('DUDUDUDU'); // the e and a dropped
});

test('slots are counted 1 & 2 & in eighths, 1 e & a in sixteenths', () => {
  expect(counts(8).map((c) => c.count).join(' ')).toBe('1 & 2 & 3 & 4 &');
  expect(counts(16).map((c) => c.count).join(' ')).toBe('1 e & a 2 e & a 3 e & a 4 e & a');
  expect(counts(16).filter((c) => c.beat).map((c) => c.count)).toEqual(['1', '2', '3', '4']);
  expect(counts(16).slice(4, 8).map((c, i) => slotLabel(c, ([null, 'D', 'U', 'D'] satisfies Slot[])[i]))).toEqual([
    '2: rest',
    '2 e: down',
    '2 and: up',
    '2 a: down',
  ]);
  expect(slotLabel(counts(8)[3], 'U')).toBe('2 and: up');
});

test('strums a sixteenth apart are each judged on their own slot', () => {
  // At 70 bpm sixteenths are 0.21 s apart, so a strum is within MATCH_WINDOW of its
  // neighbours' slots too: it still goes to the slot it is nearest.
  const plan = planRun({ progression: progression('pop'), pattern: { slots: slotsOf('DUDUDUDUDUDUDUDU') }, bpm: 70 });
  const bar = plan.strums.filter((s) => s.bar === 0);
  const played = [0.02, -0.04, 0.05, -0.01]; // on 1, e, & and a of each beat: early is −
  const heard = bar.filter((s) => s.slot !== 6).map((s) => s.at + (s.slot === 11 ? 0.09 : played[s.slot % 4]));
  const { strums, extras } = matchStrums(bar, heard);
  expect(extras).toEqual([]);
  const judged = strums.map((s) => `${counts(16)[s.slot].spoken} ${gradeStrum(s.offset)}`);
  expect(judged).toEqual([
    ...['1 tight', '1 e close', '1 and close', '1 a tight'],
    ...['2 tight', '2 e close', '2 and missed', '2 a tight'],
    ...['3 tight', '3 e close', '3 and close', '3 a late'],
    ...['4 tight', '4 e close', '4 and close', '4 a tight'],
  ]);
});

test('sixteenths at their fastest: strums on the e and a are heard, a slot apart included', () => {
  // G then C at 70 bpm, in a pattern with strums on every e and a, some a sixteenth after
  // the one before (the bar's last into the next bar's first too). Every strum is the whole
  // chord (as the end-to-end tests' microphone plays them), ringing until the next.
  // Strums this close (0.21 s, as eighths at 140 bpm) of a chord still ringing are hard
  // to tell apart, so the odd one is missed; every one heard is timed to its own slot.
  const pattern16 = currentPattern({ pattern: CUSTOM, customPattern: slotsOf('DU·U·UD·D··U·UDU') });
  const bpm = maxBpm(pattern16);
  const plan = planRun({ progression: currentProgression({ progression: CUSTOM, customProgression: ['G', 'C'] }), pattern: pattern16, bpm });
  const start = 0.5;
  const events = plan.strums.map((s, i) => ({
    frets: chordOf(plan.bars[s.bar].chordId).frets,
    at: start + s.at,
    until: start + (plan.strums[i + 1]?.at ?? plan.length),
    level: s.dir === 'U' ? 0.8 : 1,
    seed: 70 + i,
  }));
  const audio = record(events, start + plan.length + 0.3);
  const { strums, extras } = matchStrums(plan.strums, heardStrums(audio).map((t) => t - start));
  const heard = strums.filter((s) => s.offset !== null);
  console.info(`sixteenths at ${bpm} bpm: ${heard.length} of ${strums.length} heard`);
  expect(extras, 'strums heard that were not played').toEqual([]);
  expect(heard.filter((s) => s.slot % 2).length, 'strums on an e or a heard').toBeGreaterThanOrEqual(8);
  expect(heard.length, 'strums heard').toBeGreaterThanOrEqual(strums.length * 0.9);
  expect(heard.map((s) => gradeStrum(s.offset)).filter((g) => g !== 'tight' && g !== 'close'), 'off the beat').toEqual([]);
});
