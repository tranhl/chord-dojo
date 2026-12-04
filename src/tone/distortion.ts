import { NOTE_LOW } from '../common/audio/chroma.ts';
import type { VoicingChecks } from '../common/audio/chroma.types.ts';
import type { DistortionReading, ForeignShares, ForeignSplit } from './distortion.types.ts';

/**
 * How distorted the guitar sounds, from the notes distortion makes of the chord being played
 * (see distortionNotes in common/audio/chroma.js): a little of them on every chord, more the heavier the
 * distortion. A chord dying away distorts less and less, so the reading is the upper quartile
 * over the last few seconds of the chord being played: how distorted it sounds while it's loud.
 *
 * Distortion only makes those notes. Anything else ringing that the chord can't make isn't
 * distortion: on an acoustic, the body's own resonances as each strum lands (around 110 and
 * 200 Hz), a wrong note, or an open string left out of the chord ringing along (whose notes
 * distortion might also make, so they never count as distortion). Frames where any of that is
 * louder than the notes distortion would make are left out, so none of it reads as distortion.
 *
 * A wrong note can also be one of the notes distortion would make (a string a fret off often
 * is), and so can the body's boom. Distortion spreads over many of those notes at once, but
 * a wrong note puts it all into one note and its overtones: when one note holds nearly all of
 * it, only the rest counts. A wrong note rings through the whole strum, so even when the body
 * booms on another of those notes as the strum lands, most of the strum reads clean (unless
 * it's strummed again faster than about once a second).
 *
 * Thresholds from synthesized strums through a clipping amp (drive as in common/audio/testing/synth.js),
 * by the share of the note spectrum's energy in the notes distortion makes: clean and crunch
 * read about 0, drive 5 about 0.001, drive 10 about 0.006, drive 20 about 0.02; the other
 * notes the chord can't make stay under 0.006 even at drive 25. A string fretted wrong
 * reads 0.1–0.3, or 0.015–0.08 on a note distortion would make, all of it in that note and
 * its overtones; distortion leaves a third of it elsewhere (median), and under a twentieth in
 * about one frame in eight.
 */
export const DISTORTED = 0.003; // a Clean tone judged this distorted loses right chords (drive 10)
export const HEAVY = 0.015; // a Distorted tone starts rejecting right chords near here (drive 20)
const WRONG_NOTE = 0.08; // more than this is a wrong note, not distortion
const QUIET = 0.001; // other notes this quiet don't stop a frame counting
const SPREAD = 0.05; // distortion leaves more than this share of its notes outside any one note's overtones
const OVERTONES = [0, 12, 19, 24, 28, 31, 33, 34, 36]; // semitones above a note: its first 8 harmonics (the 7th falls between two)
const WINDOW = 50; // frames: about two seconds of the chord matching
const MIN_FRAMES = 25;

const split = new WeakMap<VoicingChecks, ForeignSplit>(); // voicing → its foreign notes: those only distortion would make, and the rest

function splitOf(voicing: VoicingChecks): ForeignSplit {
  let found = split.get(voicing);
  if (!found) {
    const notDistortion = new Set([...voicing.distorted.foreign, ...voicing.muted.flatMap((m) => m.notes)]);
    found = {
      distortion: new Set(voicing.foreign.filter((midi) => !notDistortion.has(midi))),
      other: voicing.foreign.filter((midi) => notDistortion.has(midi)),
    };
    split.set(voicing, found);
  }
  return found;
}

/**
 * Shares of the note spectrum's energy in notes the voicing can't make: `distortion`, those
 * only distortion of it would make, and `other`, the rest (including the notes of strings
 * left out of the chord). `oneNote` is the most of `distortion` that any one of its notes
 * holds with its overtones.
 */
export function foreignShares(notes: Float64Array, voicing: VoicingChecks): ForeignShares {
  let total = 0;
  for (const v of notes) total += v * v;
  if (total <= 0) return { distortion: 0, other: 0, oneNote: 0 };
  const { distortion: made, other: others } = splitOf(voicing);
  const energy = (midi: number) => (notes[midi - NOTE_LOW] ?? 0) ** 2;
  let distortion = 0;
  let oneNote = 0;
  for (const midi of made) {
    distortion += energy(midi);
    let withOvertones = 0;
    for (const up of OVERTONES) if (made.has(midi + up)) withOvertones += energy(midi + up);
    if (withOvertones > oneNote) oneNote = withOvertones;
  }
  let other = 0;
  for (const midi of others) other += energy(midi);
  return { distortion: distortion / total, other: other / total, oneNote: oneNote / total };
}

export class DistortionMeter {
  readings: number[];

  constructor() {
    this.readings = [];
  }

  /** A frame in which the chord being played was recognised. */
  add(notes: Float64Array | null, voicing: VoicingChecks): void {
    if (!notes) return;
    const { distortion, other, oneNote } = foreignShares(notes, voicing);
    if (distortion > WRONG_NOTE) return;
    if (other > Math.max(distortion, QUIET)) return; // something else is ringing: not distortion
    // Nearly all in one note and its overtones: a wrong note (or the body's boom), not distortion.
    this.readings.push(oneNote > (1 - SPREAD) * distortion ? distortion - oneNote : distortion);
    if (this.readings.length > WINDOW) this.readings.shift();
  }

  reset() {
    this.readings = [];
  }

  /** The upper quartile of the recent frames' shares, or null until there are enough. */
  get level(): number | null {
    if (this.readings.length < MIN_FRAMES) return null;
    const sorted = [...this.readings].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.75)];
  }

  /** How distorted it sounds, or null (not enough heard yet). */
  get reading(): DistortionReading | null {
    const { level } = this;
    if (level === null) return null;
    return level >= HEAVY ? 'heavy' : level >= DISTORTED ? 'distorted' : 'clean';
  }
}
