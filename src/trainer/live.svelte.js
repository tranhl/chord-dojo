/**
 * What the microphone hears right now, in the Chords view: the last moments of sound,
 * blended, and how they compare with the chord on screen. The stage shows it in words, and
 * Settings as the chord heard and a bar per note.
 */
import { median } from '../common/audio/buzz.js';
import { judgeChroma } from '../common/audio/chroma.js';
import { STRUM_SPAN } from './attempt.js';
import { audio } from '../common/audio/audio.svelte.js';
import { isBuzzing } from './buzz.js';
import { mic } from '../common/audio/mic.svelte.js';
import { judgeLevel, settings, templates } from '../settings/settings.svelte.js';
import { trainer } from './trainer.svelte.js';

const HOLD_FRAMES = 10; // ≈0.4 s of quiet before what was heard is forgotten
const BUZZ_FRAMES = 8; // ≈0.3 s of buzz readings behind the live indicator

/** How close a match has to be to name the chord heard. */
export const CONFIDENT_MATCH = 0.7;

/**
 * Best guess at what was played. Voicings that differ by one string (G / G7) score
 * almost the same, so among near-ties prefer a chord that is being practised.
 */
export function heardChord(ranked) {
  const best = ranked[0];
  if (!best) return null;
  const near = ranked.filter((r) => r.score >= best.score - 0.02);
  return near.find((r) => settings.pool.includes(r.id)) ?? best;
}

function blend(previous, next) {
  const out = new Float64Array(12);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    out[i] = 0.5 * previous[i] + 0.5 * next[i];
    sum += out[i] * out[i];
  }
  const norm = Math.sqrt(sum) || 1;
  return out.map((v) => v / norm);
}

class LiveHearing {
  /**
   * What the stage says, { kind, verdict, strings?, notes? }, where kind is 'idle' | 'good' |
   * 'warn' | 'bad' and verdict one of 'paused' (audio waits for a click), 'test', 'listening',
   * 'heard', 'buzz', 'right', 'missing', 'extra', 'stray', 'other', 'unclear'.
   */
  reading = $state.raw({ kind: '', verdict: 'none' });
  heard = $state.raw(null); // { id, score } of the chord heard, or null in quiet
  bars = $state.raw(undefined); // the blended pitch classes heard, or null in quiet (undefined before listening)
  buzzLevel = $state(null); // the buzz level of the last moments, once there are enough readings

  #chroma = null;
  #notes = null; // the latest frame's note spectrum, for checking each string
  #okSince = null; // when the sound started matching the chord on screen
  #buzz = []; // recent buzz readings, newest last
  #quietFrames = 0;

  /** A microphone frame: blends it into what is being heard, and shows that. */
  frame(frame) {
    if (frame.buzzDb != null) {
      this.#buzz.push(frame.buzzDb);
      if (this.#buzz.length > BUZZ_FRAMES) this.#buzz.shift();
      this.buzzLevel = this.#buzz.length >= 3 ? median(this.#buzz) : null;
    }
    if (frame.voiced) {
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
      this.reading = { kind: 'idle', verdict: 'paused' };
      return;
    }
    this.bars = this.#chroma;
    if (!this.#chroma) {
      this.#okSince = null;
      this.heard = null;
      this.reading = { kind: 'idle', verdict: trainer.phase === 'idle' ? 'test' : 'listening' };
      return;
    }

    const { chordId } = trainer;
    const result = judgeChroma(this.#chroma, chordId, templates, judgeLevel(), this.#notes);
    // As in judging: the first moments of a strum haven't reached every string yet.
    const now = performance.now() / 1000;
    this.#okSince = result.ok ? (this.#okSince ?? now) : null;
    const best = heardChord(result.ranked);
    this.heard = best;
    const read = (kind, verdict, extra) => ({ kind, verdict, ...extra });

    // Until the chord on screen is strummed, the analyser hears the previous one ringing on.
    if (trainer.phase === 'playing' && trainer.attempt && !trainer.strummed) this.reading = read('idle', 'listening');
    else if (!chordId) this.reading = read('idle', 'heard');
    else if (result.ok && now - this.#okSince < STRUM_SPAN) this.reading = read('idle', 'listening');
    else if (result.ok && isBuzzing(this.buzzLevel)) this.reading = read('warn', 'buzz');
    else if (result.ok) this.reading = read('good', 'right');
    else if (result.chordOk && result.missing.length) this.reading = read('warn', 'missing', { strings: result.missing });
    else if (result.chordOk && result.extra.length) this.reading = read('warn', 'extra', { strings: result.extra });
    else if (result.chordOk && result.stray.length) this.reading = read('warn', 'stray', { notes: result.stray });
    else if (best.score >= CONFIDENT_MATCH) this.reading = read('bad', 'other');
    else this.reading = read('bad', 'unclear');
  }
}

export const live = new LiveHearing();
