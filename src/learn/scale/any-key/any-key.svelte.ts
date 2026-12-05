/**
 * Lesson 6 of the major scale, any key: a key and a box come up; the player finds the box
 * there and plays it from its lowest note to its highest. Each box starts on a different note
 * of the scale, so the first note says which box was found, in any octave. Hints come one at
 * a time. A round is ROUND boxes, timed; a round with no hints finishes the lesson, and the
 * best time is kept, with the options, in this browser.
 */
import { audioContext, cue, ensureAudio } from '../../../common/audio/audio.svelte.ts';
import { BOX_NUMBERS, boxIn, degreeOf, judge, KEYS, NATURAL_KEYS, noteName, notesOf, stepUp } from '../scale.ts';
import { mic } from '../../../common/audio/mic.svelte.ts';
import { NoteEar } from '../../../common/audio/note-ear.ts';
import { progress } from '../../learn.svelte.ts';
import { storageKey } from '../../../common/storage.ts';
import type { AnyKeyOptions, Ask, Saved } from './any-key.types.ts';
import type { Frame } from '../../../common/audio/listener.types.ts';
import type { LessonId } from '../../learn.types.ts';

export const SCALE_ANY_KEY = 'scale-any-key' satisfies LessonId;
export const ROUND = 10;
export const HINTS = 3;

const KEY = storageKey('learn:scale-any-key:v1');
const DEFAULT_OPTIONS: AnyKeyOptions = { keys: 'naturals', boxes: 'all' };

function load(): Saved {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    const options = typeof record.options === 'object' && record.options !== null ? (record.options as Record<string, unknown>) : {};
    return {
      options: {
        keys: options.keys === 'all' ? 'all' : DEFAULT_OPTIONS.keys,
        boxes: options.boxes === 'two' ? 'two' : DEFAULT_OPTIONS.boxes,
      },
      best: typeof record.best === 'number' && Number.isFinite(record.best) ? record.best : null,
    };
  } catch {
    return { options: { ...DEFAULT_OPTIONS }, best: null }; // unreadable or unavailable: start afresh
  }
}

const now = () => audioContext()?.currentTime ?? 0; // the round runs once ensureAudio has made the context
const saved = load();

class AnyKey {
  options = $state(saved.options);
  best = $state<number | null>(saved.best); // the fastest round, seconds
  phase = $state<'idle' | 'starting' | 'playing'>('idle');
  ask = $state.raw<Ask | null>(null); // the key and box asked for
  index = $state(0); // how many of the round's boxes have been asked, this one included
  hints = $state(0); // hints shown for this one
  played = $state<number[]>([]); // the box's notes played so far, as MIDI numbers
  feedback = $state(''); // what a wrong note was
  elapsed = $state(0); // seconds into the round
  summary = $state.raw<{ seconds: number; hints: number } | null>(null); // the round just ended
  status = $state(''); // why a round didn't start, or why it stopped
  heard = $state(''); // what the listening bar says was heard

  #ear = new NoteEar();
  #startedAt = 0;
  #roundHints = 0;

  get running() {
    return this.phase !== 'idle';
  }

  /** How many notes the box asked for has. */
  get length() {
    return this.ask ? notesOf(boxIn(this.ask.box, this.ask.key)).length : 0;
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
    this.index = 0;
    this.ask = null;
    this.#roundHints = 0;
    this.#startedAt = now();
    this.elapsed = 0;
    this.phase = 'playing';
    this.#next();
  }

  /** Ends the round early, with a message to say why (none when nothing was running). */
  stop(message = '') {
    if (this.phase === 'idle') return;
    this.#end();
    this.status = message;
  }

  setOptions(change: Partial<AnyKeyOptions>) {
    if (this.running) return;
    this.options = { ...this.options, ...change };
    this.#save();
  }

  /** The next hint for the box asked for. */
  hint() {
    if (this.phase !== 'playing' || this.hints >= HINTS) return;
    this.hints += 1;
    this.#roundHints += 1;
  }

  /** Called every animation frame: the round's clock. */
  tick() {
    if (this.phase === 'playing') this.elapsed = now() - this.#startedAt;
  }

  /** A microphone frame. */
  frame(frame: Frame) {
    const note = this.#ear.hear(frame);
    if (!note) return;
    const { ask } = this;
    this.heard = `Heard ${noteName(note.midi, ask?.key ?? KEYS[0])}`;
    if (!note.fresh || this.phase !== 'playing' || !ask) return;
    const last = this.played.at(-1) ?? null;
    if (last === null) {
      const first = notesOf(boxIn(ask.box, ask.key))[0].midi;
      if ((note.midi - first) % 12 === 0) this.#take(note.midi);
      else {
        const name = noteName(note.midi, ask.key);
        this.feedback = degreeOf(note.midi, ask.key)
          ? `That's ${name}: box ${ask.box} doesn't start there. Start on the box's lowest note, on the low E string.`
          : `That's ${name}: not in ${ask.key.name} major.`;
      }
      return;
    }
    const verdict = judge(note.midi, stepUp(last, ask.key), ask.key, last);
    if (verdict.kind === 'wrong') this.feedback = verdict.message;
    if (verdict.kind === 'right') this.#take(note.midi);
  }

  #take(midi: number) {
    this.feedback = '';
    this.played = [...this.played, midi];
    if (this.played.length < this.length) return;
    cue('success');
    this.#next();
  }

  /** The next box to find, or the round's end. */
  #next() {
    if (this.index >= ROUND) {
      const seconds = now() - this.#startedAt;
      this.summary = { seconds, hints: this.#roundHints };
      if (this.best === null || seconds < this.best) this.best = seconds;
      this.#save();
      if (this.#roundHints === 0) progress.finish(SCALE_ANY_KEY);
      this.#end();
      return;
    }
    const keys = this.options.keys === 'all' ? KEYS : NATURAL_KEYS;
    const boxes = this.options.boxes === 'all' ? BOX_NUMBERS : BOX_NUMBERS.slice(0, 2);
    const choices = keys.flatMap((key) => boxes.map((box) => ({ key, box })));
    const fresh = choices.filter((c) => c.key.name !== this.ask?.key.name || c.box !== this.ask?.box);
    this.ask = fresh[Math.floor(Math.random() * fresh.length)];
    this.index += 1;
    this.hints = 0;
    this.played = [];
    this.feedback = '';
    this.#ear.hold(); // still ringing from the box before: not an answer to this one
  }

  #end() {
    this.phase = 'idle';
    this.ask = null;
    this.played = [];
    this.feedback = '';
  }

  #save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ options: $state.snapshot(this.options), best: this.best }));
    } catch {
      // Storage full or unavailable: this visit keeps it.
    }
  }
}

export const anyKey = new AnyKey();
