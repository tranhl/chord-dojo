/**
 * The major scale on the neck: the keys, each note's name and number in the scale, and the
 * five boxes. A box is the notes one hand reaches without moving, one finger per fret; the
 * five, numbered up the neck, cover it all. Every key has the same five, slid along the neck.
 *
 * The app hears a note's pitch, and so its octave, but not the string: the same note in two
 * places on the neck sounds the same, and either is right.
 */
import { PITCH_NAMES } from '../lessons/two-strings/two-strings.ts';
import type { Box, BoxNumber, Key, Note, Place, Verdict } from './scale.types.ts';

/** Each open string's MIDI number, low E first. */
export const OPEN = [40, 45, 50, 55, 59, 64];
/** Each string, as named beside the neck, and in words. */
export const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e'];
export const STRING_LABELS = ['low E', 'A', 'D', 'G', 'B', 'high e'];
/** The fingers, from the index; a box's frets past the pinky, or below the index, are a reach. */
export const FINGERS = ['index', 'middle', 'ring', 'pinky'];
/** The frets with a dot inlaid on the neck. Fret 12 has two. */
export const INLAYS = [3, 5, 7, 9, 12, 15, 17, 19];

/** The major scale's steps up from its root, in frets. */
export const MAJOR = [0, 2, 4, 5, 7, 9, 11];
export const SOLFEGE = ['do', 're', 'mi', 'fa', 'sol', 'la', 'ti'];

const LETTERS = 'CDEFGAB';
const LETTER_PCS = [0, 2, 4, 5, 7, 9, 11];
const ACCIDENTALS: Record<number, string> = { [-2]: '𝄫', [-1]: '♭', 0: '', 1: '♯', 2: '𝄪' };

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const keyOf = (name: string): Key => ({ name, pc: mod12(LETTER_PCS[LETTERS.indexOf(name[0])] + (name[1] === '♯' ? 1 : name[1] === '♭' ? -1 : 0)) });

/** The twelve keys, as their names are usually spelled. */
export const KEYS: Key[] = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'].map(keyOf);
/** The seven keys whose names have no sharp or flat. */
export const NATURAL_KEYS = KEYS.filter((key) => key.name.length === 1);
/** The key the lessons teach the boxes in. */
export const G_MAJOR = keyOf('G');

export const midiAt = ({ string, fret }: Place) => OPEN[string] + fret;

/** Which note of the key's scale a note is, 1 (the root) to 7, or 0 when it isn't in it. */
export const degreeOf = (midi: number, key: Key) => MAJOR.indexOf(mod12(midi - key.pc)) + 1;

/** A note's name: spelled as the key spells it when it's in the scale (F♯ in G, B♭ in F), else as the app names notes. */
export function noteName(midi: number, key: Key): string {
  const degree = degreeOf(midi, key);
  if (!degree) return PITCH_NAMES[mod12(midi)];
  const letter = (LETTERS.indexOf(key.name[0]) + degree - 1) % 7;
  let off = mod12(midi - LETTER_PCS[letter]);
  if (off > 6) off -= 12;
  return LETTERS[letter] + ACCIDENTALS[off];
}

/** The key's scale named, root to root: G A B C D E F♯ G. */
export const scaleNames = (key: Key) => [...MAJOR, 12].map((step) => noteName(key.pc + step, key));

/** The next note of the scale above `midi` (which needn't be in it). */
export function stepUp(midi: number, key: Key): number {
  let next = midi + 1;
  while (!degreeOf(next, key)) next++;
  return next;
}

/** The five boxes of G major, up the neck. */
export const BOXES: Box[] = [
  { number: 1, index: 2, frets: [[2, 3, 5], [2, 3, 5], [2, 4, 5], [2, 4, 5], [3, 5], [2, 3, 5]] },
  { number: 2, index: 5, frets: [[5, 7, 8], [5, 7], [4, 5, 7], [4, 5, 7], [5, 7, 8], [5, 7, 8]] },
  { number: 3, index: 7, frets: [[7, 8, 10], [7, 9, 10], [7, 9, 10], [7, 9], [7, 8, 10], [7, 8, 10]] },
  { number: 4, index: 9, frets: [[10, 12], [9, 10, 12], [9, 10, 12], [9, 11, 12], [10, 12, 13], [10, 12]] },
  { number: 5, index: 12, frets: [[12, 14, 15], [12, 14, 15], [12, 14], [11, 12, 14], [12, 13, 15], [12, 14, 15]] },
];
export const BOX_NUMBERS: BoxNumber[] = [1, 2, 3, 4, 5];

/** A box in a key: G's, slid along the neck so its lowest fret is between 1 and 12. */
export function boxIn(number: BoxNumber, key: Key): Box {
  const box = BOXES[number - 1];
  let shift = mod12(key.pc - G_MAJOR.pc);
  const lowest = Math.min(...box.frets.flat());
  if (lowest + shift > 12) shift -= 12;
  return { number, index: box.index + shift, frets: box.frets.map((frets) => frets.map((fret) => fret + shift)) };
}

/** A box's notes, lowest to highest: each string's, low E first. */
export const notesOf = (box: Box): Note[] =>
  box.frets.flatMap((frets, string) => frets.map((fret) => ({ string, fret, midi: midiAt({ string, fret }) })));

/** The lowest and highest frets a box takes. */
export function spanOf(box: Box): { lo: number; hi: number } {
  const frets = box.frets.flat();
  return { lo: Math.min(...frets), hi: Math.max(...frets) };
}

/** The finger that plays a fret of a box: 'index' to 'pinky', or 'reach' for one outside its four frets. */
export function fingerFor(box: Box, fret: number): string {
  return FINGERS[fret - box.index] ?? 'reach';
}

/** Notes up, then back down: the top one once. */
export const upAndDown = <T>(notes: T[]): T[] => [...notes, ...notes.slice(0, -1).reverse()];

const COUNT = ['No', 'One', 'Two', 'Three', 'Four'];

/** A note heard (MIDI number) against the one wanted, `last` being the one played before it. */
export function judge(midi: number, want: number, key: Key, last: number | null = null): Verdict {
  if (midi === want) return { kind: 'right' };
  if (midi === last) return { kind: 'again' };
  const name = noteName(midi, key);
  const wanted = noteName(want, key);
  if (mod12(midi - want) === 0) return { kind: 'wrong', message: `That's ${name}, but an octave too ${midi > want ? 'high' : 'low'}.` };
  const by = midi - want;
  const outside = degreeOf(midi, key) ? '' : `: not in ${key.name} major`;
  const way = Math.abs(by) < COUNT.length ? `${COUNT[Math.abs(by)]} fret${Math.abs(by) > 1 ? 's' : ''} ${by > 0 ? 'high' : 'low'}; you want` : 'You want';
  return { kind: 'wrong', message: `That's ${name}${outside}. ${way} ${wanted}.` };
}

export const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];
