/**
 * Lesson 0, how barre chords work: what the app hears as the player follows it, and how far
 * they've got. Each of its three parts asks for something to be played:
 * 1. the open E, fingered 2 3 4;
 * 2. the shape slid up the neck, with the chart following it (any barre counts);
 * 3. the open E, then the same shape at fret 3, a G, which finishes the lesson.
 * Part 3 listens only while it is the part on screen: sliding the shape in part 2 passes
 * fret 3 on the way.
 */
import { bestOpenChord, hearEShape } from '../lib/barre.js';
import { progress } from './learn.svelte.js';
import { judgeLevel } from './settings.svelte.js';

export const BASICS = 'barre-basics';
export const PARTS = 3;
/** Frames in a row that must agree before the lesson acts on what it hears (≈0.12 s). */
const STEADY = 3;
/** How close an open chord must match to be named in the listening bar. */
const NAME_MATCH = 0.7;
/** Part 3's chord: the E shape at fret 3. */
export const PART_3_FRET = 3;

class BasicsLesson {
  part = $state(1); // the part on screen
  played = $state([false, false, false]); // parts 1 to 3
  fret = $state(1); // where part 2's chart has the shape
  /**
   * What the listening bar says was heard last: an E shape ({ fret, placed, missing }; see
   * hearEShape), or another chord ({ chord: id }); null before anything is.
   */
  heard = $state.raw(null);
  /** Part 3's next chord: 'open' (the open E), then 'shape' (fret 3), then null once played. */
  awaiting = $state('open');

  #key = null; // what the last frames heard, to see they agree
  #count = 0;

  /** Starts the lesson afresh. */
  reset() {
    this.part = 1;
    this.played = [false, false, false];
    this.fret = 1;
    this.heard = null;
    this.awaiting = 'open';
    this.#key = null;
    this.#count = 0;
  }

  /** Part 2's chart, moved by hand. */
  pick(fret) {
    this.fret = fret;
  }

  /** A microphone frame. */
  frame(frame) {
    if (!frame.voiced) {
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
    this.heard = shape ? { fret: shape.fret, placed: shape.placed, missing: shape.missing } : { chord: chord.id };
    if (shape?.placed) this.#play(shape.fret);
  }

  #play(fret) {
    this.fret = fret;
    this.#mark(fret === 0 ? 1 : 2);
    if (this.part !== 3) return;
    if (fret === 0 && this.awaiting === 'open') this.awaiting = 'shape';
    else if (fret === PART_3_FRET && this.awaiting === 'shape') {
      this.awaiting = null;
      this.#mark(3);
      progress.finish(BASICS);
    }
  }

  #mark(part) {
    if (this.played[part - 1]) return;
    this.played = this.played.map((done, i) => done || i === part - 1);
  }
}

export const basics = new BasicsLesson();
