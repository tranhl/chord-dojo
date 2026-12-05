/**
 * Lesson 3, find it: a run of RUN_LENGTH chords, each named and up for LIMIT seconds (see
 * find-it.ts). The player finds it as a barre chord, in either shape; a hint at a time shows
 * where its root is, then its charts. A chord not found in time is shown before the next. The
 * options, and the best run, are kept in this browser; a clean run finishes the lesson.
 */
import { beats, HINTS, isClean, isFound, LIMIT, loadFind, pickNext, poolOf, RUN_LENGTH, saveFind, summarise } from './find-it.ts';
import { describeHeard, hearChord, SHAPE_QUALITIES } from '../two-shapes/two-shapes.ts';
import { audioContext, cue, ensureAudio } from '../../../common/audio/audio.svelte.ts';
import { judgeLevel } from '../../../settings/settings.svelte.ts';
import { mic } from '../../../common/audio/mic.svelte.ts';
import { progress } from '../../learn.svelte.ts';
import type { Frame } from '../../../common/audio/listener.types.ts';
import type { LessonId } from '../../learn.types.ts';
import type { ShapeQuality } from '../two-shapes/two-shapes.types.ts';
import type { FindOptions, LastChord, Phase, Result, RootsOption, Summary, Target } from './find-it.types.ts';

export const FIND_IT = 'find-it' satisfies LessonId;
/** Frames in a row that must agree before the lesson acts on what it hears (≈0.12 s). */
const STEADY = 3;
/** Seconds a chord not found stays on show, before the next. */
const SHOW_ANSWER = 2.5;

const now = () => audioContext()?.currentTime ?? 0; // the drill runs once ensureAudio has made the context
const saved = loadFind();

class FindItDrill {
  options = $state(saved.options);
  best = $state.raw<Summary | null>(saved.best);
  phase = $state<Phase>('idle');
  target = $state.raw<Target | null>(null); // the chord asked for
  index = $state(0); // how many of the run's chords have been asked, this one included
  elapsed = $state(0); // seconds this one has been up
  hints = $state(0); // hints shown for this one: 1 the root, 2 the charts too
  last = $state.raw<LastChord | null>(null); // the chord before
  summary = $state.raw<Summary | null>(null); // the run just ended
  status = $state(''); // why a run didn't start, or why it stopped
  heard = $state(''); // what the listening bar says was heard

  #asked = 0; // when the chord went up
  #answerUntil = 0;
  #results: Result[] = [];
  #key: string | null = null; // what the last frames heard, to see they agree
  #count = 0;

  get running() {
    return this.phase !== 'idle';
  }

  toggle() {
    if (this.phase === 'idle') this.start();
    else this.stop();
  }

  async start() {
    if (this.phase !== 'idle') return;
    ensureAudio();
    if (mic.state === 'off') mic.request();
    if (mic.requestPending) {
      this.phase = 'starting';
      this.status = 'Waiting for the microphone…';
      await mic.requestDone();
      if (this.phase !== 'starting') return; // stopped meanwhile
      this.phase = 'idle';
    }
    if (!mic.active) {
      this.status = 'No microphone. Try again from Settings (⚙).';
      return;
    }
    this.status = '';
    this.summary = null;
    this.last = null;
    this.index = 0;
    this.#results = [];
    this.target = null;
    this.#next();
  }

  /** Ends the run early, with a message to say why (none when nothing was running). */
  stop(message = '') {
    if (this.phase === 'idle') return;
    const ran = this.#results.length > 0;
    this.#end();
    this.status = message;
    if (ran) this.summary = summarise(this.#results);
  }

  /** The next hint for the chord up: where its root is, then its charts. */
  hint() {
    if (this.phase === 'playing') this.hints = Math.min(HINTS, this.hints + 1);
  }

  /** Adds a quality to the chords asked for, or takes it away (one stays). */
  toggleQuality(quality: ShapeQuality) {
    const { qualities } = this.options;
    const next = SHAPE_QUALITIES.filter((q) => (q === quality ? !qualities.includes(q) : qualities.includes(q)));
    if (next.length) this.#setOption({ qualities: next });
  }

  setRoots(roots: RootsOption) {
    this.#setOption({ roots });
  }

  /** Called every animation frame: the clock, and moving on from a chord not found. */
  tick() {
    if (!audioContext()) return;
    const t = now();
    if (this.phase === 'playing') {
      this.elapsed = Math.min(LIMIT, t - this.#asked);
      if (t - this.#asked >= LIMIT) this.#miss();
    } else if (this.phase === 'answer' && t >= this.#answerUntil) {
      this.#next();
    }
  }

  /** A microphone frame: the chord heard, once the same has been for STEADY frames. */
  frame(frame: Frame) {
    const heard = frame.voiced && frame.chroma && frame.notes ? hearChord(frame.chroma, frame.notes, judgeLevel()) : null;
    const key = heard && `${heard.fits.map((f) => f.chord.id).join(' ')}${heard.placed ? '' : '?'}`;
    if (key !== this.#key) {
      this.#key = key;
      this.#count = 0;
    }
    if (!heard || ++this.#count !== STEADY) return; // once each time it settles
    const { target } = this;
    this.heard = describeHeard(heard, ({ chord }) => chord.rootPc === target?.rootPc && chord.category === target.quality);
    if (this.phase === 'playing' && target && isFound(heard, target)) this.#found(target);
  }

  #found(target: Target) {
    const seconds = now() - this.#asked;
    this.#results.push({ id: target.id, found: true, seconds, hints: this.hints });
    cue('success');
    this.last = { name: target.name, found: true, seconds };
    this.#next();
  }

  #miss() {
    const { target } = this;
    if (!target) return;
    this.#results.push({ id: target.id, found: false, seconds: LIMIT, hints: this.hints });
    cue('miss');
    this.last = { name: target.name, found: false };
    this.hints = HINTS;
    this.elapsed = LIMIT;
    this.phase = 'answer';
    this.#answerUntil = now() + SHOW_ANSWER;
  }

  /** The next chord, or the run's end. */
  #next() {
    if (this.index >= RUN_LENGTH) {
      this.#end();
      this.#finishRun(summarise(this.#results));
      return;
    }
    this.target = pickNext(poolOf(this.options), this.target?.id) ?? null;
    this.index += 1;
    this.#asked = now();
    this.elapsed = 0;
    this.hints = 0;
    this.phase = 'playing';
  }

  /** A run played to its end: the best kept, and the lesson done if it was clean. */
  #finishRun(run: Summary) {
    this.summary = run;
    if (beats(run, this.best)) {
      this.best = run;
      this.#save();
    }
    if (isClean(run)) progress.finish(FIND_IT);
  }

  #end() {
    this.phase = 'idle';
    this.target = null;
    this.elapsed = 0;
    this.hints = 0;
  }

  #setOption(change: Partial<FindOptions>) {
    if (this.running) return;
    this.options = { ...this.options, ...change };
    this.#save();
  }

  #save() {
    saveFind({ options: $state.snapshot(this.options), best: this.best });
  }
}

export const findIt = new FindItDrill();
