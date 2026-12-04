/**
 * A run in the Chords view: Start, the optional countdown, each chord up for playing until
 * it is judged (or its time runs out), and the run's end, saved to the history.
 */
import { AttemptJudge, GRACE } from './attempt.ts';
import { chordLabel, chordOf } from '../common/chords/chords.ts';
import { runSummary } from './history/history.ts';
import { ChordPicker } from './picker.ts';
import { reportRun } from './run-report.ts';
import { audioContext, cue, ensureAudio } from '../common/audio/audio.svelte.ts';
import { currentBuzzThreshold, learnBuzz } from './buzz.ts';
import { history } from './history/history.svelte.ts';
import { mic } from '../common/audio/mic.svelte.ts';
import { navigation } from '../app/navigation.svelte.ts';
import { Score } from './score/score.svelte.ts';
import { buzzDetectionOn, judgeLevel, runChordIds, settings, templates } from '../settings/settings.svelte.ts';
import type { Attempt, Verdict } from './attempt.types.ts';
import type { Frame } from '../common/audio/listener.types.ts';
import type { RunRecord } from './history/history.types.ts';
import type { RunReport } from './run-report.types.ts';
import type { Countdown, Phase, Progress, Run, Shown } from './trainer.types.ts';

const COUNTDOWN_SECONDS = 3;

/** The audio clock. Only read once Start has set the audio going. */
function now(): number {
  const context = audioContext();
  if (!context) throw new Error('No audio clock yet: Start creates it.');
  return context.currentTime;
}

class Trainer {
  phase = $state<Phase>('idle');
  attempt = $state.raw<Attempt | null>(null); // the chord being played
  chordId = $state<string | null>(null); // the chord on screen
  shown = $state.raw<Shown>({ id: null, advance: false }); // the last chord put on screen; `advance` when the carousel turns
  upcomingId = $state<string | null>(null); // the chord after it
  status = $state(''); // the status line under the stage's top
  announce = $state(''); // said to screen readers
  timer = $state(''); // the clock for the chord being played
  progress = $state.raw<Progress>({ value: null, low: false }); // the bar under the stage, 0–1 (null until a run)
  runCount = $state(''); // "3 / 16"
  lastVerdict = $state.raw<Verdict | null>(null); // the last chord judged, under the stage
  lastResult = $state.raw<RunReport | null>(null); // the run just finished or stopped (see reportRun), shown until the next one
  score = new Score();

  run: Run | null = null; // the run in progress: what was shown and how each chord went
  #idleNotice = ''; // the status line refreshNotice() last set
  #countdown: Countdown | null = null; // while counting down
  #wakeLock: WakeLockSentinel | null = null;

  picker = new ChordPicker(Math.random, { getCards: () => history.cards });
  judge = new AttemptJudge({
    templates,
    getLevel: () => judgeLevel(),
    getBuzzThreshold: () => (buzzDetectionOn() ? currentBuzzThreshold() : null),
  });

  constructor() {
    this.picker.configure(runChordIds(), this.order);
  }

  /** A run is counting in or being played. */
  get running() {
    return this.phase === 'countin' || this.phase === 'playing';
  }

  /** Practice mode always picks by spaced repetition; challenges shuffle or go in order. */
  get order() {
    return settings.mode === 'practice' ? 'focus' : settings.order;
  }

  /** The chord on screen has been strummed (until then the previous one may still be ringing). */
  get strummed() {
    return this.judge.strummed;
  }

  /** The chords to practise, the mode or the order changed. */
  configurePicker() {
    this.picker.configure(runChordIds(), this.order);
  }

  toggle() {
    if (this.phase === 'idle') this.start();
    else this.stop();
  }

  async start() {
    if (this.phase !== 'idle') return;
    if (runChordIds().length === 0) {
      this.status = 'Pick at least one chord first.';
      return;
    }
    ensureAudio();
    if (mic.state === 'off') mic.request(); // Start is the first time the microphone is needed
    if (mic.requestPending) {
      // Still waiting for the browser's permission prompt.
      this.phase = 'starting';
      this.status = 'Waiting for the microphone…';
      await mic.requestDone();
      this.phase = 'idle';
      if (navigation.view !== 'trainer') return;
    }
    if (!mic.active) {
      this.status = 'The trainer needs the microphone to hear you play. Open Settings (⚙) to try again.';
      return;
    }

    this.score.reset();
    this.lastResult = null;
    this.lastVerdict = null;
    this.run = {
      started: Date.now(),
      startTime: null,
      endTime: null,
      mode: settings.mode,
      limit: settings.timeLimit,
      order: this.order,
      hard: buzzDetectionOn(), // judged for buzz
      planned: settings.runLength,
      chords: [],
      results: [],
      times: [],
    };
    this.configurePicker();
    this.picker.resetRecent();
    this.#show(this.picker.next(null));
    this.upcomingId = null;

    this.#requestWakeLock();
    if (settings.countIn) {
      this.phase = 'countin';
      this.#countdown = { end: now() + COUNTDOWN_SECONDS, shown: null };
    } else {
      this.#beginAttempt();
    }
  }

  /**
   * Between runs, the status line says what, if anything, stops a run from starting. Called
   * when that may have changed: a run ended, or the chords or the microphone changed.
   */
  refreshNotice() {
    if (this.phase !== 'idle') return;
    const notice =
      runChordIds().length === 0
        ? 'Pick at least one chord to practise.'
        : mic.state === 'pending'
          ? 'Allow the microphone when your browser asks, so the trainer can hear you.'
          : mic.state === 'failed' && this.lastResult
            ? 'The trainer needs the microphone to hear you play. Open Settings (⚙) to try again.'
            : '';
    if (notice) this.status = notice;
    else if (this.status === this.#idleNotice) this.status = '';
    this.#idleNotice = notice;
  }

  /** Stops the run before its end, with a message for the status line. */
  stop(message = '') {
    if (this.run && audioContext() && this.run.startTime != null) this.run.endTime = now();
    this.#halt();
    this.#end(this.#save(false), false);
    this.status = message;
  }

  /** Practice only: moves on without playing the chord. */
  skip() {
    if (this.phase === 'playing' && settings.mode === 'practice') this.#complete(this.judge.skip());
  }

  /** A microphone frame, judged against the chord being played. */
  frame(frame: Frame) {
    if (this.phase === 'playing' && this.attempt) {
      const verdict = this.judge.addFrame(frame, mic.inputLatency);
      if (verdict) this.#complete(verdict);
    }
  }

  /** Called every animation frame: the countdown, and the clock for the chord being played. */
  tick() {
    if (!audioContext()) return;
    const t = now();
    const countdown = this.#countdown;
    if (this.phase === 'countin' && countdown) {
      const left = Math.ceil(countdown.end - t);
      if (left > 0 && left !== countdown.shown) {
        countdown.shown = left;
        this.status = `Get ready… ${left}`;
        cue('tick');
      }
      this.progress = { value: Math.min(1, Math.max(0, 1 - (countdown.end - t) / COUNTDOWN_SECONDS)), low: this.progress.low };
      if (t >= countdown.end) this.#beginAttempt();
    } else if (this.phase === 'playing' && this.attempt) {
      const elapsed = t - this.attempt.shownAt;
      const limit = settings.timeLimit;
      if (settings.mode === 'challenge') {
        // The clock runs down; a strum made just before zero is still listened for a moment.
        const left = Math.max(0, limit - elapsed);
        this.timer = `${left.toFixed(1)} s`;
        this.progress = { value: left / limit, low: left < limit * 0.25 };
        if (elapsed >= limit + GRACE) this.#complete(this.judge.timeout());
      } else {
        this.timer = `${elapsed.toFixed(1)} s`; // practice: no limit, so the clock counts up
      }
    }
  }

  /** The run length changed: it applies to the run in progress too, which may now end sooner or later. */
  runLengthChanged() {
    if (!this.run || this.phase === 'idle') return;
    this.run.planned = settings.runLength;
    this.#renderRunCount();
    if (this.attempt) {
      this.upcomingId = this.#isLast(this.attempt.index) ? null : (this.upcomingId ?? this.picker.next(this.chordId));
    }
  }

  /** The chords to practise changed: a run in progress carries on with the new ones. */
  poolChanged() {
    this.configurePicker();
    if (!this.running) {
      this.refreshNotice();
      return;
    }
    const ids = runChordIds();
    if (ids.length === 0) {
      this.stop('Stopped: no chords selected.');
      return;
    }
    if (this.phase === 'countin') {
      if (!this.chordId || !ids.includes(this.chordId)) this.#show(this.picker.next(null));
    } else if (this.attempt && !this.#isLast(this.attempt.index)) {
      this.upcomingId = this.picker.next(this.chordId);
    }
  }

  /** Puts the chord on screen up for playing and lines up the one after it. */
  #beginAttempt() {
    const { run, chordId } = this;
    if (!run || !chordId) return; // Start sets both before any chord is played
    this.phase = 'playing';
    this.#countdown = null;
    const index = run.chords.length;
    this.attempt = { index, chordId, shownAt: now() };
    run.startTime ??= this.attempt.shownAt;
    this.judge.begin(this.attempt);
    this.upcomingId = this.#isLast(index) ? null : this.picker.next(this.chordId);
    this.#renderRunCount();
    this.status = '';
  }

  #isLast(index: number) {
    return this.run !== null && this.run.planned > 0 && index >= this.run.planned - 1;
  }

  /** Scores the chord on screen and moves straight on to the next one. */
  #complete(verdict: Verdict | null) {
    const { run } = this;
    if (!verdict || !run) return;
    this.attempt = null;
    // Played right, but only after the time was up. Practice has no time limit.
    if (run.mode === 'challenge' && verdict.result === 'correct' && verdict.time > settings.timeLimit) {
      verdict = { ...verdict, result: 'slow' };
    }
    run.chords.push(verdict.chordId);
    run.results.push(verdict.result);
    run.times.push(verdict.time);
    run.endTime = now();
    this.#score(verdict);
    cue(verdict.result === 'correct' ? 'success' : 'miss');

    if (run.planned > 0 && run.chords.length >= run.planned) {
      this.#halt();
      this.#end(this.#save(true), true);
      this.status = '';
      return;
    }
    this.#show(this.upcomingId ?? this.picker.next(verdict.chordId), true);
    this.#beginAttempt();
  }

  /** Scores a judged chord, and feeds it to buzz learning and spaced repetition. */
  #score(verdict: Verdict) {
    this.score.add(verdict, this.run);
    learnBuzz(verdict);
    // Every scored chord, in either mode, feeds the spaced-repetition card practice mode picks from.
    history.review(verdict);
    this.lastVerdict = verdict;
  }

  /** Stops listening and resets the stage, leaving the run's bookkeeping to the caller. */
  #halt() {
    this.phase = 'idle';
    this.attempt = null;
    this.#countdown = null;
    this.upcomingId = null;
    this.judge.cancel();
    this.progress = { value: 0, low: false };
    this.timer = '';
    this.#releaseWakeLock();
  }

  /** Takes the chords off the stage and shows how the run went (if any chord was scored). */
  #end(record: RunRecord | null, complete: boolean) {
    this.lastResult = record && runSummary(record).scored > 0 ? reportRun(record, complete, history.runs) : null;
    this.#show(null);
    this.refreshNotice();
    if (this.lastResult) {
      const { summary } = this.lastResult;
      const pace = summary.averageTime === null ? '' : `, ${summary.averageTime.toFixed(1)} s average change`;
      this.announce = `${complete ? 'Run complete' : 'Stopped'}: ${summary.correct} of ${summary.scored} right${pace}.`;
    }
  }

  /** Saves the run in progress to the history. Returns the stored record, or null if nothing was played. */
  #save(complete: boolean): RunRecord | null {
    const current = this.run;
    this.run = null;
    this.#renderRunCount();
    if (!current || current.chords.length === 0) return null;
    const seconds =
      current.startTime != null && current.endTime != null ? Math.max(0, current.endTime - current.startTime) : 0;
    return history.record({ ...current, seconds, complete });
  }

  #show(id: string | null, advance = false) {
    this.chordId = id;
    this.shown = { id, advance };
    this.announce = id ? chordLabel(chordOf(id)) : '';
  }

  #renderRunCount() {
    const { run } = this;
    if (!run) {
      this.runCount = '';
      return;
    }
    const number = this.attempt ? this.attempt.index + 1 : run.chords.length;
    if (number === 0) this.runCount = run.planned ? `${run.planned} chords` : '';
    else this.runCount = run.planned ? `${number} / ${run.planned}` : `${number}`;
  }

  async #requestWakeLock() {
    try {
      this.#wakeLock = await navigator.wakeLock?.request('screen');
    } catch {
      this.#wakeLock = null; // not supported or denied; the screen may dim during long sessions
    }
  }

  #releaseWakeLock() {
    this.#wakeLock?.release().catch(() => {});
    this.#wakeLock = null;
  }
}

export const trainer = new Trainer();
