/**
 * Lesson 1, the notes on two strings: a run of RUN_LENGTH notes, each named with its string
 * and up for finding until its time runs out (see two-strings.ts). A wrong note says
 * where it is and which way to go, and the note stays up; a note not found in time shows
 * where it was before the next. Each note's record, and the drill's options, are kept in
 * this browser; the lesson is done once every note on both strings is solid.
 */
import { detectPitch } from '../../../common/audio/pitch.ts';
import { hzToMidi } from '../../../tuner/tuner.ts';
import {
  clampTime,
  fretsOf,
  judgeNote,
  loadDrill,
  pickNext,
  poolOf,
  record,
  RUN_LENGTH,
  saveDrill,
  solidCount,
  STRINGS,
  TARGETS,
  TOP_FRET,
} from './two-strings.ts';
import { audioContext, cue, ensureAudio } from '../../../common/audio/audio.svelte.ts';
import { progress } from '../../learn.svelte.ts';
import { mic } from '../../../common/audio/mic.svelte.ts';
import { settings } from '../../../settings/settings.svelte.ts';
import type { Frame } from '../../../common/audio/listener.types.ts';
import type { LessonId } from '../../learn.types.ts';
import type { DrillOptions, LastNote, Mark, NotesOption, Phase, Place, Result, RightNote, StringId, StringsOption, Summary, Target } from './two-strings.types.ts';

export const TWO_STRINGS = 'two-strings' satisfies LessonId;
/** Frames in a row that must hear the same note before it counts (≈0.12 s). */
const STEADY = 3;
/** Seconds a note not found stays on show, at its place, before the next. */
const SHOW_ANSWER = 1.5;

const now = () => audioContext()?.currentTime ?? 0; // the drill runs once ensureAudio has made the context
const saved = loadDrill();

/** Where a note heard sits, for the fretboard: on the string asked about if it's there, else on the other. */
function placeOf(midi: number, asked: StringId): Place | null {
  for (const string of [asked, asked === 'E' ? 'A' : 'E'] satisfies StringId[]) {
    const fret = midi - STRINGS[string].open;
    if (fret >= 0 && fret <= TOP_FRET) return { string, fret };
  }
  return null;
}

class TwoStringsDrill {
  stats = $state(saved.stats);
  options = $state(saved.options);
  phase = $state<Phase>('idle');
  note = $state.raw<Target | null>(null); // the note asked for (a TARGETS entry)
  index = $state(0); // how many of the run's notes have been asked, this one included
  left = $state(0); // seconds left to find it
  /** The fretboard's marks. */
  marks = $state.raw<Mark[]>([]);
  feedback = $state(''); // what a wrong note was, or where a missed one is
  last = $state.raw<LastNote | null>(null); // the note before
  summary = $state.raw<Summary | null>(null); // the run just ended
  status = $state(''); // why a run didn't start, or why it stopped
  heard = $state(''); // what the listening bar says was heard

  #asked = 0; // when the note went up
  #deadline = 0;
  #answerUntil = 0;
  #clean = true; // no wrong note yet for this one
  #results: Result[] = [];
  #candidate: number | null = null; // the note the last frames heard, and how many agreed
  #count = 0;
  #held: number | null = null; // a note still ringing from before this one went up: not an answer to it

  get running() {
    return this.phase !== 'idle';
  }

  get pool() {
    return poolOf(this.options);
  }

  get solid() {
    return solidCount(this.stats);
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
      this.status = 'The drill needs the microphone to hear you play. Open Settings (⚙) to try again.';
      return;
    }
    this.status = '';
    this.summary = null;
    this.last = null;
    this.index = 0;
    this.#results = [];
    this.note = null;
    this.#next();
  }

  /** Ends the run early, with a message to say why (none when nothing was running). */
  stop(message = '') {
    if (this.phase === 'idle') return;
    const ran = this.#results.length > 0;
    this.#end();
    this.status = message;
    if (ran) this.summary = this.#summarise();
  }

  setStrings(strings: StringsOption) {
    this.#setOption({ strings });
  }

  setNotes(notes: NotesOption) {
    this.#setOption({ notes });
  }

  setTime(seconds: number) {
    this.#setOption({ time: clampTime(seconds) });
  }

  /** Called every animation frame: the clock, and moving on from a missed note. */
  tick() {
    if (!audioContext()) return;
    const t = now();
    if (this.phase === 'playing') {
      this.left = Math.max(0, this.#deadline - t);
      if (t >= this.#deadline) this.#miss();
    } else if (this.phase === 'answer' && t >= this.#answerUntil) {
      this.#next();
    }
  }

  /** A microphone frame: the note heard, once the same one has been for STEADY frames. */
  frame(frame: Frame) {
    if (!frame.voiced) {
      this.#candidate = null;
      this.#held = null; // silence: whatever rang has stopped
      return;
    }
    if (frame.onset) this.#held = null; // a new pluck
    const ctx = audioContext(); // there is one while frames arrive
    const pitch = ctx ? detectPitch(frame.samples, ctx.sampleRate) : null;
    const midi = pitch ? Math.round(hzToMidi(pitch.hz, settings.a4)) : null;
    if (midi !== this.#candidate) {
      this.#candidate = midi;
      this.#count = 0;
    }
    if (midi === null || ++this.#count !== STEADY) return; // once each time it settles
    this.#hear(midi);
  }

  #hear(midi: number) {
    const asked = this.note?.string ?? 'E';
    const place = placeOf(midi, asked);
    const name = judgeNote(midi, this.note ?? TARGETS[0]).name;
    this.heard = place ? `Heard ${name} · fret ${place.fret} on the ${STRINGS[place.string].label} string` : `Heard ${name}`;
    if (this.phase !== 'playing' || !this.note || midi === this.#held) return;
    this.#held = midi;
    const verdict = judgeNote(midi, this.note);
    if (verdict.right) {
      this.#found(verdict);
      return;
    }
    this.#clean = false;
    this.feedback = verdict.message;
    this.marks = place ? [{ ...place, name, kind: 'wrong' }] : [];
  }

  #found(verdict: RightNote) {
    if (!this.note) return;
    const seconds = now() - this.#asked;
    this.#tally({ right: true, seconds });
    cue('success');
    this.last = { name: this.note.name, right: true, seconds };
    this.marks = [{ string: this.note.string, fret: verdict.fret, name: this.note.name, kind: 'right' }];
    this.#next();
  }

  #miss() {
    const { note } = this;
    if (!note) return;
    this.#tally({ right: false, seconds: this.options.time });
    cue('miss');
    this.last = { name: note.name, right: false };
    const frets = fretsOf(note);
    this.marks = frets.map((fret) => ({ string: note.string, fret, name: note.name, kind: 'answer' }));
    this.feedback = `${note.name} on the ${STRINGS[note.string].label} string is at fret ${frets.join(' and ')}.`;
    this.left = 0;
    this.phase = 'answer';
    this.#answerUntil = now() + SHOW_ANSWER;
  }

  /** Records the note asked for, and finishes the lesson once every note is solid. */
  #tally({ right, seconds }: { right: boolean; seconds: number }) {
    if (!this.note) return;
    const { id } = this.note;
    this.#results.push({ id, right, seconds });
    this.stats[id] = record(this.stats[id], { right, clean: this.#clean, seconds });
    this.#save();
    if (this.solid === TARGETS.length) progress.finish(TWO_STRINGS);
  }

  /** The next note, or the run's end. */
  #next() {
    if (this.index >= RUN_LENGTH) {
      this.#end();
      this.summary = this.#summarise();
      return;
    }
    if (this.phase === 'answer') this.marks = [];
    this.note = pickNext(this.pool, this.stats, this.note?.id) ?? null;
    this.index += 1;
    this.#asked = now();
    this.#deadline = this.#asked + this.options.time;
    this.left = this.options.time;
    this.#clean = true;
    this.#held = this.#candidate; // still ringing from before
    this.feedback = '';
    this.phase = 'playing';
  }

  #end() {
    this.phase = 'idle';
    this.note = null;
    this.marks = [];
    this.feedback = '';
    this.left = 0;
  }

  #summarise(): Summary {
    const found = this.#results.filter((r) => r.right);
    const seconds = found.length ? found.reduce((sum, r) => sum + r.seconds, 0) / found.length : null;
    return { right: found.length, asked: this.#results.length, seconds };
  }

  #setOption(change: Partial<DrillOptions>) {
    if (this.running) return;
    this.options = { ...this.options, ...change };
    this.#save();
  }

  #save() {
    saveDrill({ stats: $state.snapshot(this.stats), options: $state.snapshot(this.options) });
  }
}

export const twoStrings = new TwoStringsDrill();
