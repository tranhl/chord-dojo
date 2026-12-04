import { expect, test } from 'vitest';
import { CHORDS, CHORD_MAP, PRESETS } from '../src/lib/chords.js';

const QUALITY_INTERVALS = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  7: [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  add9: [0, 2, 4, 7],
};

test('every voicing sounds the notes its name promises', () => {
  for (const chord of CHORDS) {
    const quality = chord.name.replace(/^[A-G][#b]?/, '');
    const intervals = QUALITY_INTERVALS[quality];
    expect(intervals, `${chord.name}: unknown quality "${quality}"`).toBeTruthy();
    const expected = new Set(intervals.map((i) => (chord.rootPc + i) % 12));
    const played = new Set(chord.notes.map((n) => n % 12));
    for (const pc of played) expect(expected.has(pc), `${chord.name} (${chord.shape}) plays a note outside the chord: pc ${pc}`).toBeTruthy();
    const fifth = (chord.rootPc + 7) % 12;
    for (const pc of expected) {
      if (pc !== fifth) expect(played.has(pc), `${chord.name} (${chord.shape}) is missing pitch class ${pc}`).toBeTruthy();
    }
    expect(chord.notes[0] % 12, `${chord.name} bass note is the root`).toEqual(chord.rootPc);
  }
});

test('fingerings line up with frets', () => {
  for (const chord of CHORDS) {
    chord.frets.forEach((fret, s) => {
      const finger = chord.fingers[s];
      if (fret > 0) expect(finger >= 1 && finger <= 4, `${chord.name} string ${s}: fretted note needs a finger`).toBeTruthy();
      else expect(finger, `${chord.name} string ${s}: open or muted string has no finger`).toEqual(0);
    });
  }
});

test('barres are detected only where one finger holds several strings', () => {
  const barred = CHORDS.filter((c) => c.barre).map((c) => c.id);
  expect(barred).toEqual(['F', 'Dm7']);
  expect(CHORD_MAP.get('F').barre).toEqual({ finger: 1, fret: 1, from: 4, to: 5 });
});

test('presets only reference known chords', () => {
  for (const preset of PRESETS) for (const id of preset.chords) expect(CHORD_MAP.has(id), `${preset.label}: ${id}`).toBeTruthy();
});
