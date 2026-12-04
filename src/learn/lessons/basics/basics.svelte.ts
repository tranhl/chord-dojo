/**
 * Lesson 0, how barre chords work: what the app hears as the player follows it, and how far
 * they've got. Its first two parts ask for something to be played:
 * 1. the open E, fingered 2 3 4;
 * 2. the shape slid up the neck, with the chart following it (any barre counts).
 * Part 3 only explains, following the shape wherever it is played, and its button finishes
 * the lesson.
 */
import { bestOpenChord, hearEShape } from './barre.ts';
import { progress } from '../../learn.svelte.ts';
import { judgeLevel } from '../../../settings/settings.svelte.ts';
import type { Frame } from '../../../common/audio/listener.types.ts';
import type { LessonId } from '../../learn.types.ts';
import type { Heard } from './basics.types.ts';

export const BASICS = 'barre-basics' satisfies LessonId;
export const PARTS = 3;
/** Frames in a row that must agree before the lesson acts on what it hears (≈0.12 s). */
const STEADY = 3;
/** How close an open chord must match to be named in the listening bar. */
const NAME_MATCH = 0.7;

class BasicsLesson {
  part = $state(1); // the part on screen
  played = $state([false, false, false]); // parts 1 to 3
  fret = $state(1); // where the shape is, as last played or picked: parts 2 and 3 show it
  /** What the listening bar says was heard last; null before anything is. */
  heard = $state.raw<Heard | null>(null);

  #key: string | null = null; // what the last frames heard, to see they agree
  #count = 0;

  /** Starts the lesson afresh. */
  reset() {
    this.part = 1;
    this.played = [false, false, false];
    this.fret = 1;
    this.heard = null;
    this.#key = null;
    this.#count = 0;
  }

  /** The shape, moved by hand (part 2's frets). */
  pick(fret: number) {
    this.fret = fret;
  }

  /** A microphone frame. */
  frame(frame: Frame) {
    if (!frame.voiced || !frame.chroma || !frame.notes) {
      this.#key = null;
      return;
    }
    const shape = hearEShape(frame.chroma, frame.notes, judgeLevel());
    const chord = shape ? null : bestOpenChord(frame.chroma, NAME_MATCH);
    const key = shape ? `${shape.fret}${shape.placed ? '' : '?'}` : (chord?.id ?? null);
    if (key !== this.#key) {
      this.#key = key;
      this.#count = 0;
    }
    if (key === null || ++this.#count !== STEADY) return; // once each time it settles
    this.heard = shape ? { fret: shape.fret, placed: shape.placed, missing: shape.missing } : chord && { chord: chord.id };
    if (shape?.placed) this.#play(shape.fret);
  }

  /** The end of the lesson, from part 3's button. */
  finish() {
    this.#mark(3);
    progress.finish(BASICS);
  }

  #play(fret: number) {
    this.fret = fret;
    this.#mark(fret === 0 ? 1 : 2);
  }

  #mark(part: number) {
    if (this.played[part - 1]) return;
    this.played = this.played.map((done, i) => done || i === part - 1);
  }
}

export const basics = new BasicsLesson();
