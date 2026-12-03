import { test, assert, note } from './harness.js';
import { CHORDS, CHORD_MAP } from '../js/chords.js';
import { magnitudeSpectrum } from '../js/fft.js';
import { analyseSpectrum, bandLevelDb, buildTemplates, describeNotes, describeStrings, judgeChroma, spectrumToChroma, STRICTNESS } from '../js/chroma.js';
import { strum, sine } from './synth.js';

const SR = 48000;
const templates = buildTemplates(CHORDS);

const VARIANTS = [
  { label: 'clean', opts: { seed: 1 } },
  { label: '+18¢ sharp, laptop mic', opts: { seed: 2, cents: 18, lowCutHz: 200 } },
  { label: '−15¢ flat, noisy room', opts: { seed: 3, cents: -15, noiseDb: -40 } },
  { label: 'ringing out (0.8 s)', opts: { seed: 4, offset: 0.8 } },
  { label: 'slow strum', opts: { seed: 5, strumMs: 30, offset: 0.25 } },
  { label: 'clean, other hands', opts: { seed: 11 } },
  { label: '+10¢, small speaker mic', opts: { seed: 12, cents: 10, lowCutHz: 150 } },
  { label: 'half a second in', opts: { seed: 13, offset: 0.5 } },
  { label: '−25¢ flat', opts: { seed: 14, cents: -25 } },
  { label: 'thin and noisy', opts: { seed: 15, lowCutHz: 250, noiseDb: -45 } },
];

function chromaOf(chord, opts) {
  return spectrumToChroma(magnitudeSpectrum(strum(chord.frets, { sampleRate: SR, ...opts })), SR);
}

/** Chroma and note spectrum of a strum of these frets. */
function heardOf(frets, opts) {
  return analyseSpectrum(magnitudeSpectrum(strum(frets, { sampleRate: SR, ...opts })), SR);
}

const judgeFull = (heard, targetId, level = STRICTNESS.normal) => judgeChroma(heard.chroma, targetId, templates, level, heard.notes);

test('FFT puts a sine at the right bin and amplitude', () => {
  const binHz = SR / 8192;
  const mag = magnitudeSpectrum(sine(binHz * 100, { amplitude: 0.5 }));
  let peak = 0;
  for (let k = 1; k < mag.length; k++) if (mag[k] > mag[peak]) peak = k;
  assert(peak === 100, `peak at bin ${peak}`);
  assert(Math.abs(mag[peak] - 0.5) < 0.01, `amplitude ${mag[peak]}`);
});

test('band level reads like RMS and ignores the sound-cue range', () => {
  const inBand = bandLevelDb(magnitudeSpectrum(sine(440, { amplitude: 0.5 })), SR);
  const expected = 20 * Math.log10(0.5 / Math.SQRT2);
  assert(Math.abs(inBand - expected) < 0.5, `440 Hz: ${inBand.toFixed(2)} dB, expected ${expected.toFixed(2)}`);
  const click = bandLevelDb(magnitudeSpectrum(sine(2000, { amplitude: 0.5 })), SR);
  assert(click < inBand - 40, `2 kHz click leaks into band: ${click.toFixed(1)} dB`);
});

test('every chord is recognised as itself across playing conditions', () => {
  const failures = [];
  const margins = [];
  for (const chord of CHORDS) {
    for (const { label, opts } of VARIANTS) {
      const r = judgeChroma(chromaOf(chord, opts), chord.id, templates, STRICTNESS.normal);
      const rival = r.ranked.find((x) => x.id !== chord.id);
      margins.push(r.targetScore - rival.score);
      if (!r.ok) {
        failures.push(`${chord.id} [${label}]: target ${r.targetScore.toFixed(3)}, best ${r.best.id} ${r.best.score.toFixed(3)}`);
      }
    }
  }
  margins.sort((a, b) => a - b);
  note(`${CHORDS.length * VARIANTS.length} strums; smallest lead over the runner-up: ${margins.slice(0, 5).map((m) => m.toFixed(3)).join(', ')}`);
  assert(failures.length === 0, failures.join('\n'));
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
  const list = (a) => (a.length ? `: ${[...new Set(a)].join(', ')}` : '');
  // Chroma alone can't tell voicings that differ by one string (G and G7: only the top
  // string differs); the string-by-string check can. G and Gmaj7 stay a known limit: their
  // only difference, G4 against F♯4 on the top string, is also a harmonic of the other
  // chord (G2's 4th, B2's 3rd), so neither can be told missing or stray from the sound.
  const KNOWN = new Set(['G→Gmaj7', 'Gmaj7→G']);
  note(`wrong chords matching on chroma alone: ${byChroma.length}/${checks}${list(byChroma)}`);
  note(`wrong chords accepted (normal): ${accepted.length}/${checks}${list(accepted)}`);
  const unexpected = accepted.filter((pair) => !KNOWN.has(pair));
  assert(unexpected.length === 0, `wrong chords accepted${list(unexpected)}`);
});

test('beginner confusions are caught (E vs Em, C vs Am, G vs Em, D vs Dsus4)', () => {
  const pairs = [['E', 'Em'], ['Em', 'E'], ['C', 'Am'], ['Am', 'C'], ['G', 'Em'], ['D', 'Dsus4'], ['Dsus2', 'D'], ['A', 'A7']];
  for (const [played, target] of pairs) {
    for (const { opts } of VARIANTS) {
      const r = judgeChroma(chromaOf(CHORD_MAP.get(played), opts), target, templates, STRICTNESS.normal);
      assert(!r.ok, `played ${played} but ${target} was accepted (${r.targetScore.toFixed(3)} vs ${r.best.id} ${r.best.score.toFixed(3)})`);
    }
  }
});

test('a chord with one stray muted string is still accepted when lenient', () => {
  const cases = [['G', [0]], ['C', [5]], ['E', [0]], ['Am', [5]], ['D', [5]]];
  const misses = [];
  for (const [id, muted] of cases) {
    const r = judgeChroma(chromaOf(CHORD_MAP.get(id), { seed: 9, muted }), id, templates, STRICTNESS.lenient);
    if (!r.ok) misses.push(`${id} muting ${muted}: ${r.targetScore.toFixed(3)} vs ${r.best.id} ${r.best.score.toFixed(3)}`);
  }
  assert(misses.length === 0, misses.join('\n'));
});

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
  assert(failures.length === 0, failures.join('\n'));
});

test('a chord with a string left out is rejected', () => {
  const accepted = [];
  let checks = 0;
  let unchecked = 0;
  for (const chord of CHORDS) {
    const { voicing } = templates.find((t) => t.id === chord.id);
    unchecked += chord.frets.filter((f) => f >= 0).length - voicing.sounding.length;
    for (const { string } of voicing.sounding) {
      for (const { label, opts } of VARIANTS) {
        checks++;
        const r = judgeFull(heardOf(chord.frets, { ...opts, muted: [string] }), chord.id);
        if (r.ok) accepted.push(`${chord.id} without ${describeStrings([string])} [${label}]`);
      }
    }
  }
  note(`${checks} strums with a string left out; ${unchecked} strings can't be checked (an octave above another string in the chord)`);
  assert(accepted.length === 0, accepted.join('\n'));
});

test('an extra open string ringing is rejected', () => {
  const accepted = [];
  let checks = 0;
  for (const chord of CHORDS) {
    const { voicing } = templates.find((t) => t.id === chord.id);
    for (const { string } of voicing.muted) {
      const frets = chord.frets.map((f, s) => (s === string ? 0 : f));
      for (const { label, opts } of VARIANTS) {
        checks++;
        const r = judgeFull(heardOf(frets, opts), chord.id);
        if (r.ok) accepted.push(`${chord.id} plus open ${describeStrings([string])} [${label}]`);
      }
    }
  }
  note(`${checks} strums with an extra open string`);
  assert(accepted.length === 0, accepted.join('\n'));
});

test('a string fretted a semitone off is rejected', () => {
  const accepted = [];
  let checks = 0;
  for (const chord of CHORDS) {
    chord.frets.forEach((fret, string) => {
      if (fret < 0) return;
      for (const step of [-1, 1]) {
        if (fret + step < 0) continue;
        // G with its top string a fret down is Gmaj7, and back: a known limit (see above).
        if ((chord.id === 'G' || chord.id === 'Gmaj7') && string === 5) continue;
        const frets = chord.frets.map((f, s) => (s === string ? f + step : f));
        for (const { label, opts } of VARIANTS.slice(0, 5)) {
          checks++;
          const r = judgeFull(heardOf(frets, opts), chord.id);
          if (r.ok) accepted.push(`${chord.id} with ${describeStrings([string])} at fret ${fret + step} [${label}]`);
        }
      }
    });
  }
  note(`${checks} strums with one string a fret off`);
  assert(accepted.length === 0, accepted.join('\n'));
});
