/**
 * Lessons 2 to 4 of the major scale: a box of G major played up and back down, the app
 * following note by note. A wrong note doesn't stop the run: the player finds the right one
 * and carries on. A run with no wrong notes is clean; CLEAN_RUNS of them learn the box, and
 * a lesson is done once each of its boxes is learned. The clean runs are kept in this browser.
 */
import { boxIn, G_MAJOR, judge, noteName, notesOf, upAndDown } from '../scale.ts';
import { cue } from '../../../common/audio/audio.svelte.ts';
import { NoteEar } from '../../../common/audio/note-ear.ts';
import { progress } from '../../learn.svelte.ts';
import { storageKey } from '../../../common/storage.ts';
import type { BoxLessonId, Clean, RunEnd } from './box-drill.types.ts';
import type { BoxNumber, Note } from '../scale.types.ts';
import type { Frame } from '../../../common/audio/listener.types.ts';

/** Each lesson's boxes. */
export const BOX_LESSONS: Record<BoxLessonId, BoxNumber[]> = { 'scale-box-1': [1], 'scale-box-2': [2], 'scale-boxes-3-5': [3, 4, 5] };
export const CLEAN_RUNS = 3;

const KEY = storageKey('learn:scale-boxes:v1');

function loadClean(): Clean {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const clean: Clean = {};
    if (typeof saved === 'object' && saved !== null && 'clean' in saved && typeof saved.clean === 'object' && saved.clean !== null) {
      for (const [box, runs] of Object.entries(saved.clean)) if (typeof runs === 'number' && Number.isInteger(runs) && Number(box) >= 1 && Number(box) <= 5) clean[box] = runs;
    }
    return clean;
  } catch {
    return {}; // unreadable or unavailable: start afresh
  }
}

class BoxDrill {
  lesson = $state<BoxLessonId>('scale-box-1');
  box = $state<BoxNumber>(1);
  at = $state(0); // notes of the run played so far
  wrong = $state(0); // wrong notes this run
  feedback = $state(''); // what the last wrong note was
  ended = $state.raw<RunEnd | null>(null); // how the run before went
  heard = $state(''); // what the listening bar says was heard
  clean = $state(loadClean()); // clean runs, by box

  #ear = new NoteEar();

  /** The box's notes, lowest to highest. */
  get notes(): Note[] {
    return notesOf(boxIn(this.box, G_MAJOR));
  }

  /** Up and back down. */
  get run(): Note[] {
    return upAndDown(this.notes);
  }

  cleanRuns(box: BoxNumber) {
    return this.clean[box] ?? 0;
  }

  /** Opens a lesson afresh, on its first box not yet learned. */
  open(lesson: BoxLessonId) {
    this.lesson = lesson;
    const boxes = BOX_LESSONS[lesson];
    this.pick(boxes.find((box) => this.cleanRuns(box) < CLEAN_RUNS) ?? boxes[0]);
    this.heard = '';
  }

  pick(box: BoxNumber) {
    this.box = box;
    this.ended = null;
    this.#restart(0);
  }

  /** A microphone frame. */
  frame(frame: Frame) {
    const note = this.#ear.hear(frame);
    if (!note) return;
    this.heard = `Heard ${noteName(note.midi, G_MAJOR)}`;
    if (!note.fresh) return;
    const { run, at } = this;
    const verdict = judge(note.midi, run[at].midi, G_MAJOR, at > 0 ? run[at - 1].midi : null);
    if (verdict.kind === 'again') return;
    if (verdict.kind === 'wrong') {
      this.wrong += 1;
      this.feedback = verdict.message;
      return;
    }
    this.feedback = '';
    this.at = at + 1;
    if (this.at === run.length) this.#endRun();
  }

  /** A run played to its end: clean, or not. The lowest note it ended on starts the next. */
  #endRun() {
    const clean = this.wrong === 0;
    if (clean) {
      this.clean[this.box] = this.cleanRuns(this.box) + 1;
      try {
        localStorage.setItem(KEY, JSON.stringify({ clean: $state.snapshot(this.clean) }));
      } catch {
        // Storage full or unavailable: this visit keeps it.
      }
      if (BOX_LESSONS[this.lesson].every((box) => this.cleanRuns(box) >= CLEAN_RUNS)) progress.finish(this.lesson);
    }
    cue(clean ? 'success' : 'miss');
    this.ended = { clean, wrong: this.wrong };
    this.#restart(1);
  }

  #restart(at: number) {
    this.at = at;
    this.wrong = 0;
    this.feedback = '';
  }
}

export const boxDrill = new BoxDrill();
