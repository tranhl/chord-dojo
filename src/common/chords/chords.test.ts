import { expect, test } from 'vitest';
import { BARRE_CHORDS, CHORDS, chordLabel, chordOf } from './chords.ts';

const ALL = [...CHORDS, ...BARRE_CHORDS];

const QUALITY_INTERVALS: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  7: [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  add9: [0, 2, 4, 7],
};

const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The pitch class a chord's name starts with: "F♯m" → 6. */
function rootOf(name: string): number {
  const accidental = name[1] === '♯' ? 1 : name[1] === '♭' ? -1 : 0;
  return (LETTER_PC[name[0]] + accidental + 12) % 12;
}

test('every voicing, open and barre, sounds the notes its name promises', () => {
  for (const chord of ALL) {
    expect(chord.rootPc, `${chordLabel(chord)}: the root its name says`).toEqual(rootOf(chord.name));
    const quality = chord.name.replace(/^[A-G][♯♭]?/, '');
    const intervals = QUALITY_INTERVALS[quality];
    expect(intervals, `${chord.name}: unknown quality "${quality}"`).toBeTruthy();
    const expected = new Set(intervals.map((i) => (chord.rootPc + i) % 12));
    const played = new Set(chord.notes.map((n) => n % 12));
    const label = `${chordLabel(chord)} (${chord.frets.join(' ')})`;
    for (const pc of played) expect(expected.has(pc), `${label} plays a note outside the chord: pc ${pc}`).toBeTruthy();
    const fifth = (chord.rootPc + 7) % 12;
    for (const pc of expected) {
      if (pc !== fifth) expect(played.has(pc), `${label} is missing pitch class ${pc}`).toBeTruthy();
    }
    expect(chord.notes[0] % 12, `${label} bass note is the root`).toEqual(chord.rootPc);
  }
});

test('fingerings line up with frets', () => {
  for (const chord of ALL) {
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
  expect(chordOf('F').barre).toEqual({ finger: 1, fret: 1, from: 4, to: 5 });
});
