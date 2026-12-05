/**
 * What the microphone hears right now, in the Chords view: the last moments of sound,
 * blended, and how they compare with the chord on screen. The stage shows it in words, and
 * Settings as the chord heard and a bar per note.
 */
import { median } from '../common/audio/buzz.ts';
import { judgeChroma } from '../common/audio/chroma.ts';
import { RESPONSE } from '../common/audio/response.ts';
import { chordOf } from '../common/chords/chords.ts';
import { STRUM_SPAN } from './attempt.ts';
import { audio } from '../common/audio/audio.svelte.ts';
import { isBuzzing } from './buzz.ts';
import { Steady } from './steady.ts';
import { mic } from '../common/audio/mic.svelte.ts';
import { judgeLevel, runChordIds, settings, templates } from '../settings/settings.svelte.ts';
import { trainer } from './trainer.svelte.ts';
import type { Ranked } from '../common/audio/chroma.types.ts';
import type { Frame } from '../common/audio/listener.types.ts';
import type { Reading, ReadingKind, ReadingVerdict } from './live.types.ts';

const HOLD_FRAMES = 10; // ≈0.4 s of quiet before what was heard is forgotten
const BUZZ_FRAMES = 8; // ≈0.3 s of buzz readings behind the live indicator

/** How close a match has to be to name the chord heard. */
export const CONFIDENT_MATCH = 0.7;

/**
 * Best guess at what was played. Voicings that differ by one string (G / G7) score
 * almost the same, so among near-ties prefer a chord that is being practised, then an open
 * chord: the barre G sounds much like the open G, and a barre chord isn't named unless it is
 * being practised.
 */
export function heardChord(ranked: Ranked[]): Ranked | null {
  const best = ranked[0];
  if (!best) return null;
  const near = ranked.filter((r) => r.score >= best.score - 0.02);
  const run = runChordIds();
  return near.find((r) => run.includes(r.id)) ?? near.find((r) => chordOf(r.id).position === null) ?? best;
}

function blend(previous: Float64Array, next: Float64Array): Float64Array {
  const out = new Float64Array(12);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    out[i] = 0.5 * previous[i] + 0.5 * next[i];
    sum += out[i] * out[i];
  }
  const norm = Math.sqrt(sum) || 1;
  return out.map((v) => v / norm);
}

const sameList = (a: number[] = [], b: number[] = []) => a.length === b.length && a.every((x, i) => x === b[i]);
const sameReading = (a: Reading, b: Reading) => a.verdict === b.verdict && sameList(a.strings, b.strings) && sameList(a.notes, b.notes);

class LiveHearing {
  /** What the stage says (see Reading). */
  reading = $state.raw<Reading>({ kind: '', verdict: 'none' });
  heard = $state.raw<Ranked | null>(null); // the chord heard, or null in quiet
  bars = $state.raw<Float64Array | null | undefined>(undefined); // the blended pitch classes heard, or null in quiet (undefined before listening)
  buzzLevel = $state<number | null>(null); // the buzz level of the last moments, once there are enough readings

  #chroma: Float64Array | null = null;
  #notes: Float64Array | null = null; // the latest frame's note spectrum, for checking each string
  #okSince: number | null = null; // when the sound started matching the chord on screen
  #buzz: number[] = []; // recent buzz readings, newest last
  #quietFrames = 0;
  // What is shown changes only once a new reading has lasted (see RESPONSE).
  #shownReading = new Steady<Reading>(sameReading);
  #shownHeard = new Steady<Ranked | null>((a, b) => a?.id === b?.id);

  /** A microphone frame: blends it into what is being heard, and shows that. */
  frame(frame: Frame) {
    if (frame.buzzDb != null) {
      this.#buzz.push(frame.buzzDb);
      if (this.#buzz.length > BUZZ_FRAMES) this.#buzz.shift();
      this.buzzLevel = this.#buzz.length >= 3 ? median(this.#buzz) : null;
    }
    if (frame.voiced && frame.chroma) {
      this.#chroma = this.#chroma ? blend(this.#chroma, frame.chroma) : Float64Array.from(frame.chroma);
      this.#notes = frame.notes;
      this.#quietFrames = 0;
    } else if (++this.#quietFrames > HOLD_FRAMES) {
      this.clear();
    }
    this.refresh();
  }

  /** Forgets what was heard (the microphone stopped). */
  clear() {
    this.#chroma = null;
    this.#notes = null;
    this.#buzz = [];
    this.buzzLevel = null;
  }

  /** Works out the reading afresh, after a frame or anything it depends on changed. */
  refresh() {
    if (!mic.active) return;
    if (!audio.running) {
      this.reading = this.#shownReading.show({ kind: 'idle', verdict: 'paused' });
      return;
    }
    this.bars = this.#chroma;
    if (!this.#chroma) {
      this.#okSince = null;
      this.heard = this.#shownHeard.show(null);
      this.reading = this.#shownReading.show({ kind: 'idle', verdict: trainer.phase === 'idle' ? 'test' : 'listening' });
      return;
    }

    const { chordId } = trainer;
    // With no chord on screen, '' matches no template: only the chord heard counts.
    const result = judgeChroma(this.#chroma, chordId, templates, judgeLevel(), this.#notes);
    // As in judging: the first moments of a strum haven't reached every string yet.
    const now = performance.now() / 1000;
    this.#okSince = result.ok ? (this.#okSince ?? now) : null;
    const best = heardChord(result.ranked);
    const { hold } = RESPONSE[settings.response];
    // After quiet, the first chord heard is named at once.
    this.heard = this.heard === null ? this.#shownHeard.show(best) : this.#shownHeard.update(best, now, hold);
    const read = (kind: ReadingKind, verdict: ReadingVerdict, extra?: Pick<Reading, 'strings' | 'notes'>): Reading => ({ kind, verdict, ...extra });

    let reading: Reading;
    // Until the chord on screen is strummed, the analyser hears the previous one ringing on.
    if (trainer.phase === 'playing' && trainer.attempt && !trainer.strummed) reading = read('idle', 'listening');
    else if (!chordId) reading = read('idle', 'heard');
    else if (result.ok && this.#okSince !== null && now - this.#okSince < STRUM_SPAN) reading = read('idle', 'listening');
    else if (result.ok && isBuzzing(this.buzzLevel)) reading = read('warn', 'buzz');
    else if (result.ok) reading = read('good', 'right');
    else if (result.chordOk && result.missing.length) reading = read('warn', 'missing', { strings: result.missing });
    else if (result.chordOk && result.extra.length) reading = read('warn', 'extra', { strings: result.extra });
    else if (result.chordOk && result.stray.length) reading = read('warn', 'stray', { notes: result.stray });
    else if (best && best.score >= CONFIDENT_MATCH) reading = read('bad', 'other');
    else reading = read('bad', 'unclear');
    // Waiting for a strum shows at once, and so does the first word on it: the strum has
    // already had STRUM_SPAN to settle. Changes of mind after that wait until they last.
    this.reading =
      reading.kind === 'idle' || this.reading.kind === 'idle' ? this.#shownReading.show(reading) : this.#shownReading.update(reading, now, hold);
  }
}

export const live = new LiveHearing();
