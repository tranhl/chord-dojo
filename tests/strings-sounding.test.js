import { expect, test } from 'vitest';
import { CHORDS } from '../src/lib/chords.js';
import { describeNotes, describeStrings, STRICTNESS } from '../src/lib/chroma.js';
import { VARIANTS, heardOf, judgeFull } from './strums.js';

test('every chord passes the string-by-string check across playing conditions', () => {
  const failures = [];
  for (const level of [STRICTNESS.normal, STRICTNESS.strict]) {
    for (const chord of CHORDS) {
      for (const { label, opts } of VARIANTS) {
        const r = judgeFull(heardOf(chord.frets, opts), chord.id, level);
        if (r.chordOk && !r.ok) {
          const what = [
            r.missing.length && `missing ${describeStrings(r.missing)}`,
            r.extra.length && `extra ${describeStrings(r.extra)}`,
            r.stray.length && describeNotes(r.stray),
          ];
          failures.push(`${chord.id} [${label}, ${level.label}]: ${what.filter(Boolean).join(', ')}`);
        }
      }
    }
  }
  expect(failures.length === 0, failures.join('\n')).toBeTruthy();
});
