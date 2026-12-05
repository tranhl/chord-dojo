/**
 * Lesson 1 of the major scale, the scale under one hand, worked out in G major: every place
 * one note is on the neck; box 1 built a note at a time, crossing to the next string
 * whenever the next note is past the pinky; and what the hand reaches anywhere on the neck.
 */
import { BOXES, degreeOf, FINGERS, G_MAJOR, midiAt, noteName, notesOf, OPEN, STRING_LABELS } from '../scale.ts';
import type { BoxNumber, Note, Place } from '../scale.types.ts';

/** The notes to see every place of, by MIDI number: the open A, D, G and B strings. */
export const TWINS = [45, 50, 55, 59];
/** The top fret the lesson's necks show. */
export const TOP = 15;

/** Every place a note (MIDI number) is, frets 0 to TOP. */
export function placesOf(midi: number): Place[] {
  return OPEN.flatMap((open, string) => (midi - open >= 0 && midi - open <= TOP ? [{ string, fret: midi - open }] : []));
}

/** Where the hand sits for box 1: the index finger on fret 2, the pinky on 5. */
export const BUILD_HAND = { lo: 2, hi: 5 };

/** Box 1 in the order it's built: up from the root, G, then the one note below it. */
export const BUILD: Note[] = (
  [
    [0, 3], [0, 5], [1, 2], [1, 3], [1, 5], [2, 2], [2, 4], [2, 5], [3, 2], [3, 4], [3, 5], [4, 3], [4, 5], [5, 2], [5, 3], [5, 5], [0, 2],
  ] as const
).map(([string, fret]) => ({ string, fret, midi: midiAt({ string, fret }) }));

const fingerAt = (fret: number) => `${FINGERS[fret - BUILD_HAND.lo]} finger`.replace('pinky finger', 'pinky');

/**
 * What to say at a step of the build (1 to BUILD.length): where its note is; and when it's
 * on a new string, where it would have been on the string before, past the pinky (`ghost`).
 */
export function buildStep(step: number): { text: string; ghost: Place | null } {
  const note = BUILD[step - 1];
  const name = noteName(note.midi, G_MAJOR);
  const where = `${STRING_LABELS[note.string]} string, fret ${note.fret}, under your ${fingerAt(note.fret)}`;
  if (step === 1) return { text: `Start on G, the root: ${where}.`, ghost: null };
  if (step === BUILD.length) return { text: `One more, below where you started: ${name} on the ${where}.`, ghost: null };
  const before = BUILD[step - 2];
  if (before.string === note.string) return { text: `${name}: ${where}.`, ghost: null };
  const there = note.midi - OPEN[before.string];
  return {
    text: `${name} would be fret ${there} on the ${STRING_LABELS[before.string]} string: past your pinky. It's also on the ${STRING_LABELS[note.string]} string at fret ${note.fret}, under your ${fingerAt(note.fret)}. Cross over.`,
    ghost: { string: before.string, fret: there },
  };
}

/** Where each box's index finger goes, in G: box 1 on fret 2, and so on up. */
export const BOX_AT: Record<number, BoxNumber> = Object.fromEntries(BOXES.map((box) => [box.index, box.number]));

/** A note of the scale on the neck, with the hand somewhere: played under it, a stretch away, or out of reach. */
export interface HandNote extends Note {
  degree: number;
  reach: 'in' | 'stretch' | 'out';
}

/**
 * The hand with its index finger on `hand`: the scale's notes on frets 0 to TOP, and what's
 * said about them. Where a box is, its notes are played (some a fret outside the hand);
 * anywhere else, the notes under the four fingers.
 */
export function handAt(hand: number): { notes: HandNote[]; box: BoxNumber | null; text: string } {
  const number = BOX_AT[hand] ?? null;
  const box = number ? BOXES[number - 1] : null;
  const under = (fret: number) => fret >= hand && fret <= hand + 3;
  const notes: HandNote[] = OPEN.flatMap((_, string) =>
    Array.from({ length: TOP + 1 }, (_, fret) => {
      const midi = midiAt({ string, fret });
      const played = box ? box.frets[string].includes(fret) : under(fret);
      return { string, fret, midi, degree: degreeOf(midi, G_MAJOR), reach: played ? (under(fret) ? 'in' : 'stretch') : 'out' } satisfies HandNote;
    }).filter((note) => note.degree > 0),
  );
  const reached = notes.filter((note) => note.reach !== 'out').map((note) => note.midi);
  const lo = Math.min(...reached);
  const hi = Math.max(...reached);
  const name = (midi: number) => noteName(midi, G_MAJOR);
  if (box) {
    const count = notesOf(box).length;
    const stretches = notes.filter((note) => note.reach === 'stretch').length;
    const how = stretches ? `, with ${stretches === 1 ? 'one note' : `${stretches} notes`} a stretch away` : ', every one under your four fingers';
    return { notes, box: box.number, text: `Box ${box.number}: ${count} notes, the whole scale from ${name(lo)} to ${name(hi)}${how}.` };
  }
  const missing: string[] = [];
  for (let midi = lo; midi <= hi; midi++) if (degreeOf(midi, G_MAJOR) && !reached.includes(midi)) missing.push(name(midi));
  const gap = missing.length === 1 ? `one note of the scale missing in between (${missing[0]})` : `${missing.length} of the scale missing in between (${missing.join(', ')})`;
  return { notes, box: null, text: `${new Set(reached).size} notes in reach, but ${gap}: you'd have to move. Not one of the five boxes.` };
}
