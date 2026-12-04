/** The Learn path's progress, kept in this browser: when each lesson was finished. */
import { storageKey } from '../common/storage.ts';
import type { Progress } from './learn.types.ts';

const KEY = storageKey('learn:v1');

/** Whether a value read back is an object, to look inside. */
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

export function loadProgress(): Progress {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const done: Progress['done'] = {};
    const savedDone = isRecord(saved) && isRecord(saved.done) ? saved.done : {};
    for (const [id, when] of Object.entries(savedDone)) if (typeof when === 'string') done[id] = when;
    return { done };
  } catch {
    return { done: {} }; // unreadable or unavailable: start afresh
  }
}

export function saveProgress(progress: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Storage full or unavailable: the progress lasts this visit.
  }
}
