/** The Learn path's progress, kept in this browser: when each lesson was finished. */
import { storageKey } from '../common/storage.js';

const KEY = storageKey('learn:v1');

/** { done: { [lessonId]: ISO date finished } } */
export function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const done = {};
    for (const [id, when] of Object.entries(saved?.done ?? {})) if (typeof when === 'string') done[id] = when;
    return { done };
  } catch {
    return { done: {} }; // unreadable or unavailable: start afresh
  }
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Storage full or unavailable: the progress lasts this visit.
  }
}
