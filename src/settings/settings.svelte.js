/**
 * The player's settings, loaded once and saved whenever they change, and what follows from
 * them: the chord templates the detector compares against, and how strictly to judge.
 */
import { buildTemplates, STRICTNESS, withTone } from '../common/audio/chroma.js';
import { CHORDS } from '../common/chords/chords.js';
import { loadSettings, saveSettings } from './settings.js';

export const settings = $state(loadSettings());

/** Changes some settings and saves them all. */
export function updateSettings(changes) {
  Object.assign(settings, changes);
  saveSettings($state.snapshot(settings));
}

export const templates = buildTemplates(CHORDS);

/** The strictness level, adjusted for the guitar's tone. */
export const judgeLevel = () => withTone(STRICTNESS[settings.strictness], settings.tone);

/** Chords must ring free of fret buzz, except on a distorted tone, which sounds like buzz itself. */
export const buzzDetectionOn = () => settings.tone !== 'distorted';
