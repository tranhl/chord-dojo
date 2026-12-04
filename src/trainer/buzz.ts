/**
 * Fret-buzz checking: where buzz starts counting, learned from the player's own correctly
 * played chords and moved by the sensitivity setting.
 */
import { BASELINE_MAX_SAMPLES, buzzThreshold } from '../common/audio/buzz.ts';
import { buzzDetectionOn, settings, updateSettings } from '../settings/settings.svelte.ts';
import type { Verdict } from './attempt.types.ts';

/** The buzz level (dB) above which a chord counts as buzzing. */
export const currentBuzzThreshold = () => buzzThreshold(settings.buzzBaseline, settings.buzzSensitivity);

/** Whether a buzz level counts as buzzing (never on a distorted tone). */
export const isBuzzing = (level: number | null) => buzzDetectionOn() && level != null && level > currentBuzzThreshold();

/** Chords that were played right teach the trainer what the player's clean sound looks like. */
export function learnBuzz(verdict: Verdict) {
  if (verdict.buzzDb == null || (verdict.result !== 'correct' && verdict.result !== 'buzz')) return;
  const sample = Math.round(verdict.buzzDb * 10) / 10;
  updateSettings({ buzzBaseline: [...settings.buzzBaseline, sample].slice(-BASELINE_MAX_SAMPLES) });
}

/** Forgets the player's clean sound, to learn it again. */
export const relearnBuzz = () => updateSettings({ buzzBaseline: [] });
