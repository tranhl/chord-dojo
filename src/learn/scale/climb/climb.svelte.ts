/**
 * Lesson 5 of the major scale, climb the neck: one long run through all five boxes of G
 * major, up box 1, down box 2, up box 3, down box 4, up box 5, so the hand moves up the neck
 * a box at a time. The app follows the notes, not the strings: where two boxes share a note,
 * either place counts. A climb with no wrong notes finishes the lesson.
 */
import { BOX_NUMBERS, boxIn, G_MAJOR, judge, noteName, notesOf } from '../scale.ts';
import { cue } from '../../../common/audio/audio.svelte.ts';
import { NoteEar } from '../../../common/audio/note-ear.ts';
import { progress } from '../../learn.svelte.ts';
import type { ClimbNote, ClimbPart } from './climb.types.ts';
import type { Frame } from '../../../common/audio/listener.types.ts';
import type { LessonId } from '../../learn.types.ts';

export const SCALE_CLIMB = 'scale-climb' satisfies LessonId;

/** The climb's parts: each box in turn, up and down by turns. */
export const PARTS: ClimbPart[] = BOX_NUMBERS.map((box, i) => ({ box, up: i % 2 === 0 }));

/** Every note of the climb, in order, each with the part it's in. */
export const CLIMB: ClimbNote[] = PARTS.flatMap(({ box, up }, part) => {
  const notes = notesOf(boxIn(box, G_MAJOR));
  return (up ? notes : notes.reverse()).map((note) => ({ ...note, part }));
});

class Climb {
  at = $state(0); // notes of the climb played so far
  wrong = $state<number[]>(PARTS.map(() => 0)); // wrong notes, by part
  feedback = $state(''); // what the last wrong note was
  ended = $state.raw<{ wrong: number } | null>(null); // how the climb before went
  heard = $state(''); // what the listening bar says was heard

  #ear = new NoteEar();

  /** The part under way. */
  get part() {
    return CLIMB[Math.min(this.at, CLIMB.length - 1)].part;
  }

  /** Starts the climb afresh. */
  open() {
    this.ended = null;
    this.heard = '';
    this.restart();
  }

  restart() {
    this.at = 0;
    this.wrong = PARTS.map(() => 0);
    this.feedback = '';
  }

  /** A microphone frame. */
  frame(frame: Frame) {
    const note = this.#ear.hear(frame);
    if (!note) return;
    this.heard = `Heard ${noteName(note.midi, G_MAJOR)}`;
    if (!note.fresh) return;
    const { at } = this;
    const verdict = judge(note.midi, CLIMB[at].midi, G_MAJOR, at > 0 ? CLIMB[at - 1].midi : null);
    if (verdict.kind === 'again') return;
    if (verdict.kind === 'wrong') {
      this.wrong[this.part] += 1;
      this.feedback = verdict.message;
      return;
    }
    this.feedback = '';
    this.at = at + 1;
    if (this.at < CLIMB.length) return;
    const wrong = this.wrong.reduce((a, b) => a + b, 0);
    if (wrong === 0) progress.finish(SCALE_CLIMB);
    cue(wrong === 0 ? 'success' : 'miss');
    this.ended = { wrong };
    this.restart();
  }
}

export const climb = new Climb();
