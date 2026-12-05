/**
 * Lesson 3, find it: a chord's name comes up, with no chart, and the player finds it on the neck,
 * as a barre chord in either shape. Stuck, they can take a hint, one at a time: where its root
 * is, on the low E and A strings, then its charts. A run is RUN_LENGTH chords, each up for LIMIT
 * seconds; the lesson is done with a clean run, every chord found without a hint.
 */
import { BARRE_QUALITIES, BARRE_SHAPE_IDS, BARRE_SHAPES } from '../../../common/chords/barre.ts';
import { barreChordAt, STRING_MIDI } from '../../../common/chords/chords.ts';
import { storageKey } from '../../../common/storage.ts';
import { SHAPE_QUALITIES, shapesHeard } from '../two-shapes/two-shapes.ts';
import type { Chord } from '../../../common/chords/chords.types.ts';
import type { ChordHeard, ShapeQuality } from '../two-shapes/two-shapes.types.ts';
import type { FindOptions, Result, RootsOption, SavedFind, Summary, Target } from './find-it.types.ts';

export const RUN_LENGTH = 10;
/** Seconds a chord is up before it is shown. */
export const LIMIT = 20;
/** Hints there are: the root, then the charts. */
export const HINTS = 2;

const NATURALS = [0, 2, 4, 5, 7, 9, 11];
const ALL_ROOTS = Array.from({ length: 12 }, (_, pc) => pc);

export const targetOf = (rootPc: number, quality: ShapeQuality): Target => {
  const { roots, suffix } = BARRE_QUALITIES[quality];
  return { id: `${rootPc}-${quality}`, rootPc, quality, name: `${roots[rootPc]}${suffix}` };
};

/** The chords a run draws from: each root, in each quality. */
export function poolOf({ qualities, roots }: FindOptions): Target[] {
  return (roots === 'all' ? ALL_ROOTS : NATURALS).flatMap((pc) => qualities.map((q) => targetOf(pc, q)));
}

/** Where a chord is, as a barre chord: in the E shape, then the A shape, each with the barre at fret 1 to 12. */
export function placesOf({ rootPc, quality }: Target): Chord[] {
  return BARRE_SHAPE_IDS.map((shape) => {
    const fret = (rootPc - STRING_MIDI[BARRE_SHAPES[shape].rootString] + 120) % 12 || 12;
    return barreChordAt(shape, quality, fret);
  });
}

/** Whether the sound fits the chord as a barre chord: in either shape, the strings that tell its quality ringing. */
export const isFound = (heard: ChordHeard | null, target: Target) =>
  shapesHeard(heard).some((s) => s.rootPc === target.rootPc && s.quality === target.quality);

/** The next chord to ask for: never the one just asked, if there's another. Undefined only if the pool is empty. */
export function pickNext(pool: Target[], lastId: string | null | undefined, random = Math.random): Target | undefined {
  const choices = pool.length > 1 ? pool.filter((t) => t.id !== lastId) : pool;
  return choices[Math.floor(random() * choices.length)];
}

export function summarise(results: Result[]): Summary {
  const found = results.filter((r) => r.found);
  const seconds = found.length ? found.reduce((sum, r) => sum + r.seconds, 0) / found.length : null;
  return { found: found.length, asked: results.length, seconds, hints: results.reduce((sum, r) => sum + r.hints, 0) };
}

/** A whole run, every chord found without a hint: the lesson is done. */
export const isClean = (run: Summary) => run.asked === RUN_LENGTH && run.found === RUN_LENGTH && run.hints === 0;

/** Whether run `a` beats `b`: more chords found, then fewer hints, then faster. */
export function beats(a: Summary, b: Summary | null): boolean {
  if (!b) return a.found > 0;
  if (a.found !== b.found) return a.found > b.found;
  if (a.hints !== b.hints) return a.hints < b.hints;
  return (a.seconds ?? Infinity) < (b.seconds ?? Infinity);
}

const KEY = storageKey('learn:find-it:v1');
export const DEFAULT_OPTIONS: FindOptions = { qualities: ['major', 'minor'], roots: 'naturals' };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0;
const isRoots = (value: unknown): value is RootsOption => value === 'naturals' || value === 'all';

function readBest(value: unknown): Summary | null {
  if (!isRecord(value)) return null;
  const { found, asked, seconds, hints } = value;
  if (!isCount(found) || !isCount(asked) || !isCount(hints) || !(seconds === null || Number.isFinite(seconds))) return null;
  return { found, asked, hints, seconds: seconds === null ? null : Number(seconds) };
}

/** What this browser has kept. */
export function loadFind(): SavedFind {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const options: Record<string, unknown> = isRecord(saved) && isRecord(saved.options) ? saved.options : {};
    const listed: unknown[] = Array.isArray(options.qualities) ? options.qualities : [];
    const qualities = SHAPE_QUALITIES.filter((q) => listed.includes(q));
    return {
      options: {
        qualities: qualities.length ? qualities : [...DEFAULT_OPTIONS.qualities],
        roots: isRoots(options.roots) ? options.roots : DEFAULT_OPTIONS.roots,
      },
      best: isRecord(saved) ? readBest(saved.best) : null,
    };
  } catch {
    return { options: { ...DEFAULT_OPTIONS, qualities: [...DEFAULT_OPTIONS.qualities] }, best: null };
  }
}

export function saveFind(saved: SavedFind) {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Storage full or unavailable: this visit keeps it.
  }
}
