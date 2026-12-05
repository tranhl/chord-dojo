/**
 * Lesson 2, the two shapes: a board of the eight (see two-shapes.ts). One shape is asked for at
 * a time, the next not yet played, and any can be picked instead. The shape asked for counts
 * when the sound fits it, with the barre anywhere; another counts only when the sound fits
 * nothing else (see shapesHeard). Each shape's row of charts follows the fret it was last played at. The shapes
 * played are kept in this browser; the lesson is done once all eight are.
 */
import { BARRE_FRET_MAX, BARRE_FRET_MIN } from '../../../common/chords/barre.ts';
import { describeHeard, hearChord, LESSON_SHAPES, loadPlayed, savePlayed, shapesHeard } from './two-shapes.ts';
import { cue } from '../../../common/audio/audio.svelte.ts';
import { judgeLevel } from '../../../settings/settings.svelte.ts';
import { progress } from '../../learn.svelte.ts';
import type { BarreShape } from '../../../common/chords/chords.types.ts';
import type { Frame } from '../../../common/audio/listener.types.ts';
import type { LessonId } from '../../learn.types.ts';
import type { PlayedShape } from './two-shapes.types.ts';

export const TWO_SHAPES = 'two-shapes' satisfies LessonId;
/** Frames in a row that must agree before the lesson acts on what it hears (≈0.12 s). */
const STEADY = 3;
/** Where each row's charts start: G and C. */
const START_FRET = 3;

class TwoShapesLesson {
  played = $state(loadPlayed()); // the shapes played, by id, in the board's order
  asked = $state(this.#nextAfter(null)); // the shape asked for, by id
  frets = $state<Record<BarreShape, number>>({ E: START_FRET, A: START_FRET });
  now = $state<string | null>(null); // the shape heard last, by id, if it was one of the eight
  heard = $state(''); // what the listening bar says was heard

  #key: string | null = null; // what the last frames heard, to see they agree
  #count = 0;

  get done() {
    return this.played.length === LESSON_SHAPES.length;
  }

  /** Opens the lesson afresh: the first shape not yet played is asked for. */
  reset() {
    this.asked = this.#nextAfter(null);
    this.now = null;
    this.heard = '';
    this.#key = null;
  }

  ask(id: string) {
    this.asked = id;
  }

  /** Moves a row's charts a fret up or down the neck. */
  nudge(shape: BarreShape, by: number) {
    this.frets[shape] = Math.min(BARRE_FRET_MAX, Math.max(BARRE_FRET_MIN, this.frets[shape] + by));
  }

  /** A microphone frame. */
  frame(frame: Frame) {
    const heard = frame.voiced && frame.chroma && frame.notes ? hearChord(frame.chroma, frame.notes, judgeLevel()) : null;
    const key = heard && `${heard.fits.map((f) => f.chord.id).join(' ')}${heard.placed ? '' : '?'}`;
    if (key !== this.#key) {
      this.#key = key;
      this.#count = 0;
    }
    if (!heard || ++this.#count !== STEADY) return; // once each time it settles
    const shapes = shapesHeard(heard);
    // The one asked for, if the sound fits it; else the one it fits, if only one; else the one heard last, still ringing.
    const shape =
      shapes.find((s) => s.id === this.asked) ?? (heard.fits.length === 1 ? shapes[0] : shapes.find((s) => s.id === this.now));
    this.heard = describeHeard(heard, ({ chord }) => chord.position?.shape === shape?.shape && chord.category === shape?.quality);
    this.now = shape?.id ?? null;
    if (shape) this.#play(shape);
  }

  #play(shape: PlayedShape) {
    this.frets[shape.shape] = shape.fret;
    if (this.played.includes(shape.id)) return;
    this.played = LESSON_SHAPES.filter((s) => s.id === shape.id || this.played.includes(s.id)).map((s) => s.id);
    savePlayed(this.played);
    cue('success');
    if (shape.id === this.asked) this.asked = this.#nextAfter(shape.id);
    if (this.done) progress.finish(TWO_SHAPES);
  }

  /** The next shape not yet played after `id` on the board (from the start, given null), else `id` itself. */
  #nextAfter(id: string | null): string {
    const from = LESSON_SHAPES.findIndex((s) => s.id === id) + 1;
    const order = [...LESSON_SHAPES.slice(from), ...LESSON_SHAPES.slice(0, from)];
    return order.find((s) => !this.played.includes(s.id))?.id ?? id ?? LESSON_SHAPES[0].id;
  }
}

export const twoShapes = new TwoShapesLesson();
