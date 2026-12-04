/**
 * How runs in the Chords view are set up: the chords to practise (open and barre), Challenge
 * or Practice, time per chord, run length, chord order, and what the stage shows.
 */
import { CHORD_MAP } from '../../common/chords/chords.ts';
import { clampTime } from '../../settings/settings.ts';
import { settings, updateSettings } from '../../settings/settings.svelte.ts';
import { trainer } from '../trainer.svelte.ts';
import type { BarreSelection } from '../../common/chords/barre.types.ts';
import type { Mode, Order } from '../../settings/settings.types.ts';

/** The open chords to practise; a run in progress carries on with them. */
export function setPool(ids: string[]) {
  updateSettings({ pool: [...new Set(ids)].filter((id) => CHORD_MAP.get(id)?.position === null) });
  trainer.poolChanged();
}

/** The barre chords to practise; a run in progress carries on with them. */
export function setBarre(changes: Partial<BarreSelection>) {
  updateSettings({ barre: { ...settings.barre, ...changes } });
  trainer.poolChanged();
}

export function setMode(mode: Mode) {
  if (trainer.running) trainer.stop('Stopped: switched mode.');
  updateSettings({ mode });
  trainer.configurePicker();
}

export function setTimeLimit(value: number) {
  updateSettings({ timeLimit: clampTime(Number.isFinite(value) ? value : settings.timeLimit) });
}

/** Chords per run (0 for endless); it applies to the run in progress too. */
export function setRunLength(runLength: number) {
  updateSettings({ runLength });
  trainer.runLengthChanged();
}

export function setOrder(order: Order) {
  updateSettings({ order });
  trainer.poolChanged();
}

export const setShowChart = (showChart: boolean) => updateSettings({ showChart });
export const setShowNext = (showNext: boolean) => updateSettings({ showNext });
