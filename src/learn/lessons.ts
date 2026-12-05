/**
 * Every path and lesson, by id. The rest of the app goes through here to open a lesson, stop
 * one, or pass it what the microphone hears.
 */
import { anyKey, SCALE_ANY_KEY } from './scale/any-key/any-key.svelte.ts';
import { basics, BASICS } from './lessons/basics/basics.svelte.ts';
import { boxDrill } from './scale/box/box-drill.svelte.ts';
import { climb, SCALE_CLIMB } from './scale/climb/climb.svelte.ts';
import { findIt, FIND_IT } from './lessons/find-it/find-it.svelte.ts';
import { SCALE_BASICS, scaleBasics } from './scale/basics/scale-basics.svelte.ts';
import { SCALE_HAND, scaleHand } from './scale/hand/scale-hand.svelte.ts';
import { twoShapes, TWO_SHAPES } from './lessons/two-shapes/two-shapes.svelte.ts';
import { twoStrings, TWO_STRINGS } from './lessons/two-strings/two-strings.svelte.ts';
import type { Lesson, LessonId, Path, PathId } from './learn.types.ts';
import type { BoxLessonId } from './scale/box/box-drill.types.ts';

export const PATHS: Record<PathId, Path> = {
  'barre-chords': { name: 'Barre chords', href: '#learn' },
  'major-scale': { name: 'The major scale', href: '#learn/major-scale' },
};

const boxLesson = (id: BoxLessonId, crumb: string): Lesson => ({
  path: 'major-scale',
  crumb,
  open: () => boxDrill.open(id),
  frame: (frame) => boxDrill.frame(frame),
});

export const LESSONS: Record<LessonId, Lesson> = {
  [BASICS]: { path: 'barre-chords', crumb: '0 How they work', open: () => basics.reset(), frame: (frame) => basics.frame(frame) },
  [TWO_STRINGS]: {
    path: 'barre-chords',
    crumb: '1 Notes on two strings',
    stop: (message) => twoStrings.stop(message),
    frame: (frame) => twoStrings.frame(frame),
    tick: () => twoStrings.tick(),
    toggle: () => twoStrings.toggle(),
  },
  [TWO_SHAPES]: { path: 'barre-chords', crumb: '2 The two shapes', open: () => twoShapes.reset(), frame: (frame) => twoShapes.frame(frame) },
  [FIND_IT]: {
    path: 'barre-chords',
    crumb: '3 Find it',
    stop: (message) => findIt.stop(message),
    frame: (frame) => findIt.frame(frame),
    tick: () => findIt.tick(),
    toggle: () => findIt.toggle(),
    hint: () => findIt.hint(),
  },
  [SCALE_BASICS]: { path: 'major-scale', crumb: '0 What a scale is', open: () => scaleBasics.open(), frame: (frame) => scaleBasics.frame(frame) },
  [SCALE_HAND]: { path: 'major-scale', crumb: '1 The scale under one hand', open: () => scaleHand.open(), frame: (frame) => scaleHand.frame(frame) },
  'scale-box-1': boxLesson('scale-box-1', '2 Box 1'),
  'scale-box-2': boxLesson('scale-box-2', '3 Box 2'),
  'scale-boxes-3-5': boxLesson('scale-boxes-3-5', '4 Boxes 3 to 5'),
  [SCALE_CLIMB]: { path: 'major-scale', crumb: '5 Climb the neck', open: () => climb.open(), frame: (frame) => climb.frame(frame) },
  [SCALE_ANY_KEY]: {
    path: 'major-scale',
    crumb: '6 Any key',
    stop: (message) => anyKey.stop(message),
    frame: (frame) => anyKey.frame(frame),
    tick: () => anyKey.tick(),
    toggle: () => anyKey.toggle(),
    hint: () => anyKey.hint(),
  },
};

export const LESSON_IDS = Object.keys(LESSONS) as LessonId[];

export const isLesson = (id: string | undefined): id is LessonId => LESSON_IDS.some((lesson) => lesson === id);
export const isPath = (id: string | undefined): id is PathId => id === 'barre-chords' || id === 'major-scale';

/** Ends any run under way, saying why: in every lesson, or every one but `except`. */
export function stopLessons(message: string, except: LessonId | null = null) {
  for (const id of LESSON_IDS) if (id !== except) LESSONS[id].stop?.(message);
}
