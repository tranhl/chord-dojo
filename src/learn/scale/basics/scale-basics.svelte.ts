/**
 * Lesson 0 of the major scale, what a scale is: hear it, see its steps along the low E
 * string, then play it there, up and back down, the app following note by note. The
 * lesson's button finishes it.
 */
import { audioContext, cue, ensureAudio } from '../../../common/audio/audio.svelte.ts';
import { judge, KEYS, MAJOR, noteName, OPEN, upAndDown } from '../scale.ts';
import { NoteEar } from '../../../common/audio/note-ear.ts';
import { playNotes } from '../../../common/audio/notes.ts';
import { progress } from '../../learn.svelte.ts';
import { settings } from '../../../settings/settings.svelte.ts';
import type { Frame } from '../../../common/audio/listener.types.ts';
import type { Key } from '../scale.types.ts';
import type { LessonId } from '../../learn.types.ts';

export const SCALE_BASICS = 'scale-basics' satisfies LessonId;
/** The keys to start on, by fret on the low E string: F, G, A and C. */
export const START_FRETS = [1, 3, 5, 8];
/** The scale's frets above its root, on one string: root to root. */
export const ONE_STRING = [...MAJOR, 12];
/** Seconds between the notes the app plays. */
const GAP = 0.45;

class ScaleBasics {
  root = $state(3); // the fret on the low E string the scale starts on
  playing = $state(-1); // the note the app is playing (0–7), or -1
  at = $state(0); // notes of the run up and down played so far
  feedback = $state(''); // what a wrong note was
  heard = $state(''); // what the listening bar says was heard
  played = $state(false); // the run played to its end

  #ear = new NoteEar();
  #quietUntil = 0; // while the app's own notes ring, what the microphone hears is them
  #timers: ReturnType<typeof setTimeout>[] = [];

  get key(): Key {
    const pc = (OPEN[0] + this.root) % 12;
    return KEYS.find((key) => key.pc === pc) ?? KEYS[0];
  }

  /** The notes to play, up the low E string from the root and back. */
  get run(): number[] {
    return upAndDown(ONE_STRING.map((step) => OPEN[0] + this.root + step));
  }

  /** Starts the lesson afresh. */
  open() {
    this.#stopPlaying();
    this.root = 3;
    this.heard = '';
    this.#restart();
  }

  /** Starts the scale on another fret of the low E string. */
  pick(fret: number) {
    this.root = fret;
    this.#restart();
  }

  /** Plays the scale, root to root, lighting each note as it sounds. */
  listen() {
    const ctx = ensureAudio();
    this.#stopPlaying();
    const notes = ONE_STRING.map((step) => OPEN[0] + this.root + step);
    this.#quietUntil = playNotes(ctx, notes, { gap: GAP, volume: settings.volume, a4: settings.a4 });
    this.#timers = notes.map((_, i) => setTimeout(() => (this.playing = i), 50 + i * GAP * 1000));
    this.#timers.push(setTimeout(() => (this.playing = -1), 50 + notes.length * GAP * 1000));
  }

  /** A microphone frame. */
  frame(frame: Frame) {
    const note = this.#ear.hear(frame);
    if (!note || (audioContext()?.currentTime ?? 0) < this.#quietUntil) return;
    const fret = note.midi - OPEN[0];
    const name = noteName(note.midi, this.key);
    this.heard = fret >= 0 && fret <= 24 ? `Heard ${name} · fret ${fret} on the low E string` : `Heard ${name}`;
    if (!note.fresh || this.played) return;
    const { run, at } = this;
    const verdict = judge(note.midi, run[at], this.key, at > 0 ? run[at - 1] : null);
    if (verdict.kind === 'wrong') this.feedback = verdict.message;
    if (verdict.kind !== 'right') return;
    this.feedback = '';
    this.at = at + 1;
    if (this.at < run.length) return;
    this.played = true;
    cue('success');
  }

  /** The end of the lesson, from its button. */
  finish() {
    progress.finish(SCALE_BASICS);
  }

  #restart() {
    this.at = 0;
    this.feedback = '';
    this.played = false;
  }

  #stopPlaying() {
    this.#timers.forEach(clearTimeout);
    this.#timers = [];
    this.playing = -1;
  }
}

export const scaleBasics = new ScaleBasics();
