import { expect, test } from 'vitest';
import { CHORD_MAP } from '../../common/chords/chords.js';
import { PRESETS } from './presets.js';

test('presets only reference known chords', () => {
  for (const preset of PRESETS) for (const id of preset.chords) expect(CHORD_MAP.has(id), `${preset.label}: ${id}`).toBeTruthy();
});
