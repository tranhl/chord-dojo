import { NOTE_LOW } from './chroma.js';

/**
 * How distorted the guitar sounds, from the notes the chord being played can't make
 * itself. A distorted chord rings with notes of its own (see distortionNotes in chroma.js):
 * a little of them on every chord, more the heavier the distortion. A wrong note makes
 * far more on the chord it's in, so frames with that much are left out. A chord dying
 * away distorts less and less, so the reading is the upper quartile over the last few
 * seconds of the chord being played: how distorted it sounds while it's loud.
 *
 * Thresholds from synthesized strums through a clipping amp (drive as in tests/synth.js),
 * by the share of the note spectrum's energy outside the chord: clean and crunch read
 * about 0, drive 5 about 0.001, drive 10 about 0.006, drive 20 about 0.02. A string
 * fretted wrong reads 0.1–0.3.
 */
export const DISTORTED = 0.003; // a Clean tone judged this distorted loses right chords (drive 10)
export const HEAVY = 0.015; // a Distorted tone starts rejecting right chords near here (drive 20)
const WRONG_NOTE = 0.08; // more than this is a wrong note, not distortion
const WINDOW = 50; // frames: about two seconds of the chord matching
const MIN_FRAMES = 25;

/** Share of the note spectrum's energy in notes the voicing can't make. */
export function foreignShare(notes, voicing) {
  let total = 0;
  for (const v of notes) total += v * v;
  if (total <= 0) return 0;
  let foreign = 0;
  for (const midi of voicing.foreign) {
    const v = notes[midi - NOTE_LOW] ?? 0;
    foreign += v * v;
  }
  return foreign / total;
}

export class DistortionMeter {
  constructor() {
    this.readings = [];
  }

  /** A frame in which the chord being played was recognised. */
  add(notes, voicing) {
    if (!notes) return;
    const share = foreignShare(notes, voicing);
    if (share > WRONG_NOTE) return;
    this.readings.push(share);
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
