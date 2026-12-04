import { expect, test } from 'vitest';
import { CHORD_MAP } from '../../common/chords/chords.ts';
import { PRESETS } from './presets.ts';

test('presets only reference known chords', () => {
  for (const preset of PRESETS) for (const id of preset.chords) expect(CHORD_MAP.has(id), `${preset.label}: ${id}`).toBeTruthy();
});
