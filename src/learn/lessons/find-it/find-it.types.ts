/** Lesson 3's types (see find-it.ts and find-it.svelte.ts). */
import type { ShapeQuality } from '../two-shapes/two-shapes.types.ts';

/** A chord to find, by its root (pitch class) and quality, and named as the library names it. */
export interface Target {
  id: string;
  rootPc: number;
  quality: ShapeQuality;
  name: string;
}

/** The roots a run's chords are on: the natural notes, or all twelve. */
export type RootsOption = 'naturals' | 'all';

/** What a run asks for: chords of these qualities, on these roots. */
export interface FindOptions {
  qualities: ShapeQuality[];
  roots: RootsOption;
}

/** A chord asked for in a run: found or not, in how long, and the hints taken. */
export interface Result {
  id: string;
  found: boolean;
  seconds: number;
  hints: number;
}

/** A run, summed up: the chords found of those asked, their average time (null if none was), and the hints taken. */
export interface Summary {
  found: number;
  asked: number;
  seconds: number | null;
  hints: number;
}

/** 'idle', 'starting' (waiting for the microphone), 'playing', or 'answer' (a chord not found, shown). */
export type Phase = 'idle' | 'starting' | 'playing' | 'answer';

/** The chord before: found, and how fast, or not in time. */
export type LastChord = { name: string; found: true; seconds: number } | { name: string; found: false };

/** What this browser keeps of the lesson: the options, and the best run. */
export interface SavedFind {
  options: FindOptions;
  best: Summary | null;
}
