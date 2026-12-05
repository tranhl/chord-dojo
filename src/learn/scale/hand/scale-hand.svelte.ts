/**
 * Lesson 1 of the major scale, the scale under one hand (see hand.ts): a note to see every
 * place of; box 1 to build, a note at a time, by playing each note or pressing on; and the
 * hand to move along the neck, to find the other four boxes. Its button finishes it.
 */
import { BUILD } from './hand.ts';
import { cue } from '../../../common/audio/audio.svelte.ts';
import { G_MAJOR, judge, noteName } from '../scale.ts';
import { NoteEar } from '../../../common/audio/note-ear.ts';
import { progress } from '../../learn.svelte.ts';
import type { Frame } from '../../../common/audio/listener.types.ts';
import type { LessonId } from '../../learn.types.ts';

export const SCALE_HAND = 'scale-hand' satisfies LessonId;

class ScaleHand {
  twin = $state(50); // the note to see every place of (MIDI number)
  step = $state(1); // how much of box 1 is built: its notes 1 to `step`, the last the one to play
  built = $state(false); // every note of box 1 played
  hand = $state(2); // the fret the index finger is on, in part 3
  feedback = $state(''); // what a wrong note was, in the build
  heard = $state(''); // what the listening bar says was heard

  #ear = new NoteEar();

  /** Starts the lesson afresh. */
  open() {
    this.twin = 50;
    this.hand = 2;
    this.heard = '';
    this.restart();
  }

  restart() {
    this.step = 1;
    this.built = false;
    this.feedback = '';
  }

  /** The build, a note on or back. */
  go(by: number) {
    this.step = Math.min(BUILD.length, Math.max(1, this.step + by));
    this.built = false;
    this.feedback = '';
  }

  moveHand(to: number) {
    this.hand = Math.min(12, Math.max(1, to));
  }

  /** A microphone frame: the note the build is on, played, moves it on. */
  frame(frame: Frame) {
    const note = this.#ear.hear(frame);
    if (!note) return;
    this.heard = `Heard ${noteName(note.midi, G_MAJOR)}`;
    if (!note.fresh || this.built) return;
    const verdict = judge(note.midi, BUILD[this.step - 1].midi, G_MAJOR, this.step > 1 ? BUILD[this.step - 2].midi : null);
    if (verdict.kind === 'wrong') this.feedback = verdict.message;
    if (verdict.kind !== 'right') return;
    this.feedback = '';
    if (this.step < BUILD.length) this.step += 1;
    else {
      this.built = true;
      cue('success');
    }
  }

  /** The end of the lesson, from its button. */
  finish() {
    progress.finish(SCALE_HAND);
  }
}

export const scaleHand = new ScaleHand();
