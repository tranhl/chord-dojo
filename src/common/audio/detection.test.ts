import { expect, test } from 'vitest';
import { CHORDS, chordOf } from '../chords/chords.ts';
import { magnitudeSpectrum } from './fft.ts';
import { bandLevelDb, judgeChroma, STRICTNESS } from './chroma.ts';
import { sine } from './testing/synth.ts';
import { SR, VARIANTS, chromaOf, heardOf, judgeFull, templates } from './testing/strums.ts';

test('FFT puts a sine at the right bin and amplitude', () => {
  const binHz = SR / 8192;
  const mag = magnitudeSpectrum(sine(binHz * 100, { amplitude: 0.5 }));
  let peak = 0;
  for (let k = 1; k < mag.length; k++) if (mag[k] > mag[peak]) peak = k;
  expect(peak === 100, `peak at bin ${peak}`).toBeTruthy();
  expect(Math.abs(mag[peak] - 0.5) < 0.01, `amplitude ${mag[peak]}`).toBeTruthy();
});

test('band level reads like RMS and ignores the sound-cue range', () => {
  const inBand = bandLevelDb(magnitudeSpectrum(sine(440, { amplitude: 0.5 })), SR);
  const expected = 20 * Math.log10(0.5 / Math.SQRT2);
  expect(Math.abs(inBand - expected) < 0.5, `440 Hz: ${inBand.toFixed(2)} dB, expected ${expected.toFixed(2)}`).toBeTruthy();
  const click = bandLevelDb(magnitudeSpectrum(sine(2000, { amplitude: 0.5 })), SR);
  expect(click < inBand - 40, `2 kHz click leaks into band: ${click.toFixed(1)} dB`).toBeTruthy();
});

test('every chord is recognised as itself across playing conditions', () => {
  const failures = [];
  const margins = [];
  // The runner-up is another chord: the barre voicings of this one make the same pitch classes.
  const pitchClasses = (id: string) => templates.find((t) => t.id === id)?.pitchClasses;
  for (const chord of CHORDS) {
    for (const { label, opts } of VARIANTS) {
      const r = judgeChroma(chromaOf(chord, opts), chord.id, templates, STRICTNESS.normal);
      const rival = r.ranked.find((x) => pitchClasses(x.id) !== pitchClasses(chord.id));
      if (!rival) throw new Error(`Nothing ranked but ${chord.id}`);
      margins.push(r.targetScore - rival.score);
      if (!r.ok) {
        failures.push(`${chord.id} [${label}]: target ${r.targetScore.toFixed(3)}, best ${r.best.id} ${r.best.score.toFixed(3)}`);
      }
    }
  }
  margins.sort((a, b) => a - b);
  console.info(`${CHORDS.length * VARIANTS.length} strums; smallest lead over the runner-up: ${margins.slice(0, 5).map((m) => m.toFixed(3)).join(', ')}`);
  expect(failures.length === 0, failures.join('\n')).toBeTruthy();
});

test('playing the wrong chord is rejected', () => {
  let checks = 0;
  const byChroma = [];
  const accepted = [];
  for (const played of CHORDS) {
    for (const { opts } of VARIANTS.slice(0, 5)) {
      const heard = heardOf(played.frets, opts);
      for (const target of CHORDS) {
        if (target.id === played.id) continue;
        checks++;
        const r = judgeFull(heard, target.id);
        if (r.chordOk) byChroma.push(`${played.id}→${target.id}`);
        if (r.ok) accepted.push(`${played.id}→${target.id}`);
      }
    }
  }
  const list = (a: string[]) => (a.length ? `: ${[...new Set(a)].join(', ')}` : '');
  // Chroma alone can't tell voicings that differ by one string (G and G7: only the top
  // string differs); the string-by-string check can. G and Gmaj7 stay a known limit: their
  // only difference, G4 against F♯4 on the top string, is also a harmonic of the other
  // chord (G2's 4th, B2's 3rd), so neither can be told missing or stray from the sound.
  const KNOWN = new Set(['G→Gmaj7', 'Gmaj7→G']);
  console.info(`wrong chords matching on chroma alone: ${byChroma.length}/${checks}${list(byChroma)}`);
  console.info(`wrong chords accepted (normal): ${accepted.length}/${checks}${list(accepted)}`);
  const unexpected = accepted.filter((pair) => !KNOWN.has(pair));
  expect(unexpected.length === 0, `wrong chords accepted${list(unexpected)}`).toBeTruthy();
});

test('beginner confusions are caught (E vs Em, C vs Am, G vs Em, D vs Dsus4)', () => {
  const pairs = [['E', 'Em'], ['Em', 'E'], ['C', 'Am'], ['Am', 'C'], ['G', 'Em'], ['D', 'Dsus4'], ['Dsus2', 'D'], ['A', 'A7']];
  for (const [played, target] of pairs) {
    for (const { opts } of VARIANTS) {
      const r = judgeChroma(chromaOf(chordOf(played), opts), target, templates, STRICTNESS.normal);
      expect(!r.ok, `played ${played} but ${target} was accepted (${r.targetScore.toFixed(3)} vs ${r.best.id} ${r.best.score.toFixed(3)})`).toBeTruthy();
    }
  }
});

test('a chord with one stray muted string is still accepted when lenient', () => {
  const cases: [string, number[]][] = [['G', [0]], ['C', [5]], ['E', [0]], ['Am', [5]], ['D', [5]]];
  const misses = [];
  for (const [id, muted] of cases) {
    const r = judgeChroma(chromaOf(chordOf(id), { seed: 9, muted }), id, templates, STRICTNESS.lenient);
    if (!r.ok) misses.push(`${id} muting ${muted}: ${r.targetScore.toFixed(3)} vs ${r.best.id} ${r.best.score.toFixed(3)}`);
  }
  expect(misses.length === 0, misses.join('\n')).toBeTruthy();
});
