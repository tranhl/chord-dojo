import { judgeChroma } from '../common/audio/chroma.ts';
import { median } from '../common/audio/buzz.ts';
import type { Strictness, Template } from '../common/audio/chroma.types.ts';
import type { Attempt, HeardFrame, JudgeOptions, Listening, MissedVerdict, PlayedVerdict, Verdict } from './attempt.types.ts';

/** Frames in a row that must match before a chord counts as played (≈0.12 s). */
export const STABLE_FRAMES = 3;
/**
 * The analyser hears a strum about a quarter of a second after it happens, so a chord
 * strummed just before time runs out is still listened for this long afterwards.
 */
export const GRACE = 0.35;
const BUZZ_READINGS = 5;
const FRAME_STEP = 0.04;
/** How much earlier than the window could explain a strum may be and still count as the one played. */
const ONSET_SLACK = 0.1;
/**
 * After a chord appears, strums are ignored for this long: nobody changes chord that fast,
 * and it keeps the sound cue and the fingers leaving the last chord from counting as one.
 */
export const SETTLE = 0.2;
/** Without a strum picked up, the sound must be this much louder than the last chord was. */
const RISE_DB = 2;
/**
 * A strum takes a moment to reach every string, and the first frames hear only the low
 * ones: a wrong note on a top string isn't in them yet. So a chord counts only once it has
 * kept matching for this long after the strum.
 */
export const STRUM_SPAN = 0.25;

/**
 * Listens for one chord at a time.
 *
 * Feed it microphone frames (see common/audio/listener.ts). It reports the chord as played as soon as
 * it matches for a few frames in a row, and (with buzz detection on) only once it rings clean.
 * If it is never heard, `timeout()` sums up what was heard instead.
 *
 * It only counts a chord strummed after it appeared. The previous chord ringing on can
 * sound a lot like the new one (Dm with a finger lifted is nearly D), so matching frames
 * count only once they are mostly made of a fresh strum: one picked up at least SETTLE
 * after the chord appeared, or, if the strum was missed, sound louder than the previous
 * chord ever got.
 *
 * A verdict (see Verdict) says how the chord went, and time is the seconds from the chord
 * appearing to the strum that played it (null if it wasn't played).
 */
export class AttemptJudge {
  templates: Template[];
  getLevel: () => Strictness;
  getBuzzThreshold: () => number | null;
  attempt: Listening | null;

  constructor({ templates, getLevel, getBuzzThreshold = () => null }: JudgeOptions) {
    this.templates = templates;
    this.getLevel = getLevel;
    this.getBuzzThreshold = getBuzzThreshold;
    this.attempt = null;
  }

  /** @param shownAt audio-clock time the chord appeared */
  begin({ index, chordId, shownAt }: Attempt) {
    this.attempt = {
      index,
      chordId,
      shownAt,
      streak: 0,
      streakStart: null,
      streakOnset: null,
      streakFrom: null, // newest audio in the first frame of the run of matches
      lastOnset: null,
      lastLevel: -Infinity, // loudest the previous chord got
      risen: false, // whether the last frame was louder than that
      fresh: false, // whether the latest frame is mostly a strum of this attempt
      sum: new Float64Array(12),
      voiced: 0,
      buzz: [],
      buzzing: null,
      strings: null, // the chord matched but a string was wrong: { missing, extra, stray }
      done: false,
    };
  }

  /** Whether the chord on screen has been strummed yet: until then, what is heard is the last one. */
  get strummed() {
    return Boolean(this.attempt?.fresh);
  }

  cancel() {
    this.attempt = null;
  }

  /**
   * @param frame   time is the centre of the analysed audio
   * @param latency seconds from sound reaching the mic to it reaching the analyser
   * @returns a 'correct' verdict when the chord has just been recognised, otherwise null
   */
  addFrame(frame: HeardFrame, latency: number): PlayedVerdict | null {
    const a = this.attempt;
    if (!a || a.done) return null;
    const centre = frame.time - latency;
    const newest = centre + frame.span / 2;
    // A strum is picked up as it enters the newest audio.
    const strumAt = newest - FRAME_STEP / 2;
    if (frame.onset && strumAt >= a.shownAt + SETTLE) a.lastOnset = strumAt;
    const level = frame.levelDb ?? NaN; // without a level, as in silence (-Infinity), nothing to compare
    if (newest < a.shownAt + SETTLE && Number.isFinite(level)) a.lastLevel = Math.max(a.lastLevel, level);
    // A strum the onset detector missed: the sound got louder than the last chord ever was.
    // Where it first does, take that as the strum.
    const risen = Number.isFinite(level) && level > a.lastLevel + RISE_DB;
    if (risen && !a.risen && newest >= a.shownAt + SETTLE && (a.lastOnset === null || strumAt - a.lastOnset > STRUM_SPAN)) {
      a.lastOnset = strumAt;
    }
    a.risen = risen;
    if (centre < a.shownAt) return null;
    a.fresh = (a.lastOnset !== null && centre >= a.lastOnset) || risen;

    if (frame.buzzDb != null) {
      a.buzz.push(frame.buzzDb);
      if (a.buzz.length > BUZZ_READINGS) a.buzz.shift();
    }
    if (!frame.voiced || !frame.chroma) {
      a.streak = 0;
      return null;
    }
    // What was heard instead, for a time-out: only frames recorded entirely after the change,
    // so the tail of the previous chord isn't reported as a wrong chord.
    if (centre - frame.span / 2 >= a.shownAt) {
      a.voiced++;
      for (let i = 0; i < 12; i++) a.sum[i] += frame.chroma[i];
    }

    const r = judgeChroma(frame.chroma, a.chordId, this.templates, this.getLevel(), frame.notes);
    if (r.chordOk && !r.ok && a.fresh) a.strings = { missing: r.missing, extra: r.extra, stray: r.stray };
    if (!r.ok || !a.fresh) {
      a.streak = 0;
      return null;
    }
    if (a.streak === 0) {
      a.streakStart = centre;
      a.streakOnset = a.lastOnset;
      a.streakFrom = newest;
    }
    a.streak++;
    const { streakStart, streakFrom } = a;
    if (streakStart === null || streakFrom === null) return null; // set as the run of matches began, just above
    if (a.streak < STABLE_FRAMES || newest < (a.streakOnset ?? streakFrom) + STRUM_SPAN) return null;

    const buzzDb = a.buzz.length >= 3 ? median(a.buzz) : null;
    const threshold = this.getBuzzThreshold();
    if (threshold != null) {
      if (buzzDb == null && a.streak < 2 * STABLE_FRAMES) return null; // wait for a buzz reading
      if (buzzDb != null && buzzDb > threshold) {
        a.buzzing = { score: r.targetScore, ranked: r.ranked.slice(0, 5), buzzDb };
        return null; // right chord, but it has to ring clean
      }
    }

    a.done = true;
    // Time the change from the strum that started this run of matches. A chord is recognised
    // about when it fills half the window, so the strum is near the centre of the first
    // matching window; a strum heard much earlier than that (a stray knock, or one the
    // player then fixed without strumming again) didn't produce this chord, so fall back.
    const strum =
      a.streakOnset !== null && a.streakOnset >= streakStart - frame.span - ONSET_SLACK
        ? a.streakOnset
        : streakStart - FRAME_STEP / 2;
    return {
      index: a.index,
      chordId: a.chordId,
      result: 'correct',
      score: r.targetScore,
      ranked: r.ranked.slice(0, 5),
      buzzDb,
      time: Math.max(0, strum - a.shownAt),
    };
  }

  /** Time is up: what was heard instead. */
  timeout(): Verdict | null {
    const a = this.attempt;
    if (!a || a.done) return null;
    a.done = true;
    const base = { index: a.index, chordId: a.chordId, time: null };
    if (a.buzzing) return { ...base, result: 'buzz', ...a.buzzing };
    if (a.voiced < 2) return { ...base, result: 'silent', score: 0, ranked: [], buzzDb: null };
    const norm = Math.hypot(...a.sum) || 1;
    const r = judgeChroma(
      a.sum.map((v) => v / norm),
      a.chordId,
      this.templates,
      this.getLevel(),
    );
    // The right chord, but with a string missing, one too many or a wrong note: say which.
    const strings = r.chordOk && a.strings ? a.strings : { missing: [], extra: [], stray: [] };
    return { ...base, result: 'wrong', score: r.targetScore, ranked: r.ranked.slice(0, 5), buzzDb: null, ...strings };
  }

  /** Practice mode: move on without playing it. */
  skip(): MissedVerdict | null {
    const a = this.attempt;
    if (!a || a.done) return null;
    a.done = true;
    return { index: a.index, chordId: a.chordId, result: 'skipped', score: 0, ranked: [], buzzDb: null, time: null };
  }
}
