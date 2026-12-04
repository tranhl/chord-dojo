/**
 * How runs in the Chords view are set up: the chords to practise, Challenge or Practice,
 * time per chord, run length, chord order, and what the stage shows.
 */
import { CHORD_MAP } from '../../common/chords/chords.js';
import { clampTime } from '../../settings/settings.js';
import { settings, updateSettings } from '../../settings/settings.svelte.js';
import { trainer } from '../trainer.svelte.js';

/** The chords to practise; a run in progress carries on with them. */
export function setPool(ids) {
  updateSettings({ pool: [...new Set(ids)].filter((id) => CHORD_MAP.has(id)) });
  trainer.poolChanged();
}

export function setMode(mode) {
  if (trainer.running) trainer.stop('Stopped: switched mode.');
  updateSettings({ mode });
  trainer.configurePicker();
}

export function setTimeLimit(value) {
  updateSettings({ timeLimit: clampTime(Number.isFinite(value) ? value : settings.timeLimit) });
}

/** Chords per run (0 for endless); it applies to the run in progress too. */
export function setRunLength(runLength) {
  updateSettings({ runLength });
  trainer.runLengthChanged();
}

export function setOrder(order) {
  updateSettings({ order });
  trainer.poolChanged();
}

export const setShowChart = (showChart) => updateSettings({ showChart });
export const setShowNext = (showNext) => updateSettings({ showNext });
