/**
 * The player's settings, loaded once and saved whenever they change, and what follows from
 * them: the chord templates the detector compares against, and how strictly to judge.
 */
import { buildTemplates, STRICTNESS, withTone } from '../common/audio/chroma.ts';
import { barreChords, CHORD_MAP } from '../common/chords/chords.ts';
import { loadSettings, saveSettings } from './settings.ts';
import type { Strictness } from '../common/audio/chroma.types.ts';
import type { Settings } from './settings.types.ts';

export const settings: Settings = $state(loadSettings());

/** Changes some settings and saves them all. */
export function updateSettings(changes: Partial<Settings>): void {
  Object.assign(settings, changes);
  saveSettings($state.snapshot(settings));
}

/** Every chord, open and barre: a chord on screen is told apart from all the others. */
export const templates = buildTemplates([...CHORD_MAP.values()]);

/** The chords in a run: the open chords picked in the Chords card, then the barre chords the Barre card picks. */
export const runChordIds = (): string[] => [...settings.pool, ...barreChords(settings.barre).map((chord) => chord.id)];

/** The strictness level, adjusted for the guitar's tone. */
export const judgeLevel = (): Strictness => withTone(STRICTNESS[settings.strictness], settings.tone);

/** Chords must ring free of fret buzz, except on a distorted tone, which sounds like buzz itself. */
export const buzzDetectionOn = () => settings.tone !== 'distorted';
