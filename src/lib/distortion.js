import { NOTE_LOW } from './chroma.js';

/**
 * How distorted the guitar sounds, from the notes distortion makes of the chord being played
 * (see distortionNotes in chroma.js): a little of them on every chord, more the heavier the
 * distortion. A chord dying away distorts less and less, so the reading is the upper quartile
 * over the last few seconds of the chord being played: how distorted it sounds while it's loud.
 *
 * Distortion only makes those notes. Anything else ringing that the chord can't make isn't
 * distortion: on an acoustic, the body's own resonances as each strum lands (around 110 and
 * 200 Hz), a wrong note, or an open string left out of the chord ringing along (whose notes
 * distortion might also make, so they never count as distortion). Frames where any of that is
 * louder than the notes distortion would make are left out, so none of it reads as distortion.
 *
 * Thresholds from synthesized strums through a clipping amp (drive as in tests/synth.js),
 * by the share of the note spectrum's energy in the notes distortion makes: clean and crunch
 * read about 0, drive 5 about 0.001, drive 10 about 0.006, drive 20 about 0.02; the other
 * notes the chord can't make stay under 0.006 even at drive 25. A string fretted wrong
 * reads 0.1–0.3.
 */
export const DISTORTED = 0.003; // a Clean tone judged this distorted loses right chords (drive 10)
export const HEAVY = 0.015; // a Distorted tone starts rejecting right chords near here (drive 20)
const WRONG_NOTE = 0.08; // more than this is a wrong note, not distortion
const QUIET = 0.001; // other notes this quiet don't stop a frame counting
const WINDOW = 50; // frames: about two seconds of the chord matching
const MIN_FRAMES = 25;

const notDistortion = new WeakMap(); // voicing → foreign notes that are better explained by something else

/**
 * Shares of the note spectrum's energy in notes the voicing can't make: `distortion`, those
 * only distortion of it would make, and `other`, the rest (including the notes of strings
 * left out of the chord).
 */
export function foreignShares(notes, voicing) {
  let total = 0;
  for (const v of notes) total += v * v;
  if (total <= 0) return { distortion: 0, other: 0 };
  if (!notDistortion.has(voicing)) {
    notDistortion.set(voicing, new Set([...voicing.distorted.foreign, ...voicing.muted.flatMap((m) => m.notes)]));
  }
  const others = notDistortion.get(voicing);
  let distortion = 0;
  let other = 0;
  for (const midi of voicing.foreign) {
    const v = notes[midi - NOTE_LOW] ?? 0;
    if (others.has(midi)) other += v * v;
    else distortion += v * v;
  }
  return { distortion: distortion / total, other: other / total };
}

export class DistortionMeter {
  constructor() {
    this.readings = [];
  }

  /** A frame in which the chord being played was recognised. */
  add(notes, voicing) {
    if (!notes) return;
    const { distortion, other } = foreignShares(notes, voicing);
    if (distortion > WRONG_NOTE) return;
    if (other > Math.max(distortion, QUIET)) return; // something else is ringing: not distortion
    this.readings.push(distortion);
    if (this.readings.length > WINDOW) this.readings.shift();
  }

  reset() {
    this.readings = [];
  }

  /** The upper quartile of the recent frames' shares, or null until there are enough. */
  get level() {
    if (this.readings.length < MIN_FRAMES) return null;
    const sorted = [...this.readings].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.75)];
  }

  /** 'heavy' | 'distorted' | 'clean' | null (not enough heard yet) */
  get reading() {
    const { level } = this;
    if (level === null) return null;
    return level >= HEAVY ? 'heavy' : level >= DISTORTED ? 'distorted' : 'clean';
  }
}
