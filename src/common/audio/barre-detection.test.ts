import { expect, test } from 'vitest';
import { BARRE_CHORDS, CHORDS, chordLabel } from '../chords/chords.ts';
import { describeNotes, describeStrings, STRICTNESS } from './chroma.ts';
import { VARIANTS, heardOf, judgeFull } from './testing/strums.ts';
import type { Chord } from '../chords/chords.types.ts';
import type { Spectrum } from './chroma.types.ts';

/**
 * Barre chords are judged against every chord the app knows, open and barre. Two of the twelve
 * playing conditions keep this file quick: clean, and sharp on a thin laptop mic (its low cut
 * takes most of the barre's bass root away).
 */
const CONDITIONS = [VARIANTS[0], VARIANTS[1]];
const LEVELS = [STRICTNESS.normal, STRICTNESS.strict];

const heard = new Map<string, Spectrum>();
/** A strum of this chord under the condition, synthesized once for every test here. */
function strumOf(chord: Chord, condition: number): Spectrum {
  const key = `${chord.id}|${condition}`;
  const spectrum = heard.get(key) ?? heardOf(chord.frets, CONDITIONS[condition].opts);
  heard.set(key, spectrum);
  return spectrum;
}

/**
 * Whether `more` is `less` with notes added only an octave or two above notes `less` plays. Each
 * added note is then a harmonic of one already there, so from the sound alone it can't be told
 * missing (the string check skips it) or stray. Such voicings can't be told apart.
 */
const onlyOctavesAbove = (less: Chord, more: Chord) =>
  less.notes.every((n) => more.notes.includes(n)) &&
  more.notes.every((n) => less.notes.includes(n) || less.notes.includes(n - 12) || less.notes.includes(n - 24));
const soundAlike = (a: Chord, b: Chord) => onlyOctavesAbove(a, b) || onlyOctavesAbove(b, a);

/** Plays `played` for each barre chord `target` and lists the ones accepted, and the pairs that sound alike. */
function wrongVoicings(pairs: [played: Chord, target: Chord][]) {
  const accepted: string[] = [];
  const alike = new Set<string>();
  for (const [played, target] of pairs) {
    const pair = `${chordLabel(played)} → ${chordLabel(target)}`;
    if (soundAlike(played, target)) {
      alike.add(pair);
      continue;
    }
    CONDITIONS.forEach(({ label }, condition) => {
      for (const level of LEVELS) {
        if (judgeFull(strumOf(played, condition), target.id, level).ok) accepted.push(`${pair} [${label}, ${level.label}]`);
      }
    });
  }
  return { accepted, alike: [...alike] };
}

test('every barre chord played right is accepted', () => {
  const failures: string[] = [];
  for (const chord of BARRE_CHORDS) {
    CONDITIONS.forEach(({ label }, condition) => {
      const heard = strumOf(chord, condition);
      const r = judgeFull(heard, chord.id);
      if (!r.ok) failures.push(`${chordLabel(chord)} [${label}]: target ${r.targetScore.toFixed(3)}, best ${r.best.id} ${r.best.score.toFixed(3)}`);
      // Strict asks for a closer match, which a thin mic can miss; a chord that matches must still pass every string.
      const strict = judgeFull(heard, chord.id, STRICTNESS.strict);
      if (strict.chordOk && !strict.ok) {
        const what = [strict.missing.length && `missing ${describeStrings(strict.missing)}`, strict.extra.length && `extra ${describeStrings(strict.extra)}`, strict.stray.length && describeNotes(strict.stray)];
        failures.push(`${chordLabel(chord)} [${label}, Strict]: ${what.filter(Boolean).join(', ')}`);
      }
    });
  }
  expect(failures.length === 0, failures.join('\n')).toBeTruthy();
});

test('the open chord of the same name is not taken for a barre chord', () => {
  const pairs = BARRE_CHORDS.flatMap((target): [Chord, Chord][] => {
    const open = CHORDS.find((c) => c.name === target.name);
    return open ? [[open, target]] : [];
  });
  const { accepted, alike } = wrongVoicings(pairs);
  // The open A chords (A, Am, A7, …) are the E shape at fret 5 less its top A, and the open D
  // chords the A shape at fret 5 (or the E shape at fret 10) less the notes on top: the barre
  // adds only octaves above notes the open chord plays.
  console.info(`${pairs.length} open chords against their barre chords; ${alike.length} sound alike: ${alike.join(', ')}`);
  expect(alike).toHaveLength(18);
  expect(accepted.length === 0, `open chords accepted for a barre chord:\n${accepted.join('\n')}`).toBeTruthy();
});

test("the other shape's voicing of the same chord is not taken for a barre chord", () => {
  const pairs = BARRE_CHORDS.map((target): [Chord, Chord] => {
    const other = BARRE_CHORDS.find((c) => c.name === target.name && c.position?.shape !== target.position?.shape);
    if (!other) throw new Error(`No other shape for ${chordLabel(target)}`);
    return [other, target];
  });
  const { accepted, alike } = wrongVoicings(pairs);
  // The E shape at fret f + 5 plays the A shape at fret f, string for string one string lower,
  // with its top string an octave (or two) above a note already in it. Frets 6 to 12 of the E
  // shape against 1 to 7 of the A shape sound alike; the rest are an octave apart.
  console.info(`${pairs.length} barre chords against the other shape's; ${alike.length} sound alike`);
  expect(alike).toHaveLength(84);
  expect(accepted.length === 0, `the other shape accepted:\n${accepted.join('\n')}`).toBeTruthy();
});
