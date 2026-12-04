import { expect, test } from 'vitest';
import { CHORDS, STRING_MIDI } from '../common/chords/chords.ts';
import { describeStrings, STRICTNESS, voicingChecks, withTone } from '../common/audio/chroma.ts';
import { DistortionMeter } from './distortion.ts';
import { heardOf, judgeFull, templates } from '../common/audio/testing/strums.ts';
import type { Chord } from '../common/chords/chords.types.ts';
import type { DistortionReading } from './distortion.types.ts';
import type { StrumOptions } from '../common/audio/testing/synth.types.ts';
import type { VoicingChecks } from '../common/audio/chroma.types.ts';

/**
 * An electric guitar through an overdriven amp (common/audio/testing/synth.js: drive 5 is between crunch
 * and high gain, 10 high gain, 20 very heavy). Distortion mixes the chord's notes into new
 * ones, so on a Clean tone they would count as stray notes; the Distorted tone allows for
 * the notes each chord makes through distortion, and still catches most mistakes.
 */
const distorted = withTone(STRICTNESS.normal, 'distorted');
const amp = (drive: number, seed: number) => ({ seed, drive, cabHz: 4500, offset: 0.3 });
const voicingOf = (id: string): VoicingChecks => {
  const voicing = templates.find((t) => t.id === id)?.voicing;
  if (!voicing) throw new Error(`No voicing for ${id}`);
  return voicing;
};

test('on a Clean tone, distortion would count as mistakes', () => {
  const passed = CHORDS.filter((chord) => judgeFull(heardOf(chord.frets, amp(10, 1)), chord.id).ok).length;
  expect(passed, 'chords played right through high gain, judged as clean').toBeLessThan(CHORDS.length / 2);
});

test('on a Distorted tone, every chord played right is accepted', () => {
  const rejected = [];
  for (const drive of [2, 5, 10]) {
    for (const seed of [1, 2]) {
      for (const chord of CHORDS) {
        const r = judgeFull(heardOf(chord.frets, amp(drive, seed)), chord.id, distorted);
        if (!r.ok) rejected.push(`${chord.name} (drive ${drive}): ${JSON.stringify({ missing: r.missing, extra: r.extra, stray: r.stray, best: r.best.id })}`);
      }
    }
  }
  expect(rejected).toEqual([]);
});

test('on a Distorted tone, most mistakes are still caught', () => {
  // Measured through high gain (drive 10). Distortion fills in some of what a mistake
  // takes away or adds, so fewer are heard than on a clean tone (where all are).
  let leftOut = 0, leftOutCaught = 0, fretOff = 0, fretOffCaught = 0, extra = 0, extraCaught = 0, wrong = 0, wrongAccepted = 0;
  for (const chord of CHORDS) {
    const opts = amp(10, 1);
    const judge = (frets: number[]) => judgeFull(heardOf(frets, opts), chord.id, distorted).ok;
    for (const { string } of voicingChecks(chord.frets).sounding) {
      leftOut++;
      if (!judge(chord.frets.map((f, s) => (s === string ? -1 : f)))) leftOutCaught++;
    }
    chord.frets.forEach((fret, string) => {
      const changed = chord.frets.map((f, s) => (s !== string ? f : fret < 0 ? 0 : f + 1));
      if (fret < 0) {
        extra++;
        if (!judge(changed)) extraCaught++;
      } else {
        fretOff++;
        if (!judge(changed)) fretOffCaught++;
      }
    });
    for (const other of CHORDS) {
      if (other.id === chord.id) continue;
      wrong++;
      if (judge(other.frets)) wrongAccepted++;
    }
  }
  const rate = (n: number, of: number) => n / of;
  expect(rate(leftOutCaught, leftOut), 'strings left out caught').toBeGreaterThan(0.65);
  expect(rate(fretOffCaught, fretOff), 'strings a fret off caught').toBeGreaterThan(0.75);
  expect(rate(extraCaught, extra), 'muted strings ringing caught').toBeGreaterThan(0.55);
  expect(rate(wrongAccepted, wrong), 'wrong chords accepted').toBeLessThan(0.01);
});

test('the distortion meter tells clean, distorted and heavy apart, and a wrong note from distortion', () => {
  const reading = (frets: ((chord: Chord) => number[]) | null, drive: number, chords = CHORDS.slice(0, 12)) => {
    const meter = new DistortionMeter();
    chords.forEach((chord, i) => {
      const heard = heardOf(frets ? frets(chord) : chord.frets, { ...amp(drive, i + 1), cabHz: drive ? 4500 : 0 });
      for (let frame = 0; frame < 3; frame++) meter.add(heard.notes, voicingOf(chord.id));
    });
    return meter.reading;
  };
  expect(reading(null, 0)).toBe('clean');
  expect(reading(null, 2), 'crunch is fine on a clean tone').toBe('clean');
  expect(reading(null, 10)).toBe('distorted');
  expect(reading(null, 25)).toBe('heavy');
  // A string a fret off on every chord, played clean: mistakes, not distortion (too much
  // to be distortion, so those frames don't count at all).
  const topOff = (chord: Chord) => chord.frets.map((f, s) => (s === chord.frets.findLastIndex((x) => x >= 0) ? f + 1 : f));
  expect([null, 'clean']).toContain(reading(topOff, 0));
  expect(new DistortionMeter().reading, 'nothing heard yet').toBe(null);
});

test('a string a fret off never reads as distortion, even when distortion of the chord would make its note', () => {
  // Played clean, the top or bass string a fret off, where that note is one distortion of the
  // chord would make (see distortionNotes): what the meter reads through each wrong strum,
  // between strums played right. Like the app, only frames in which the chord is heard count.
  // A strum as the app hears it, a frame every 40 ms for 1.6 s from the moment it lands:
  // [seconds in, frames that moment stands for].
  const strum = [
    [0.05, 3],
    [0.15, 2],
    [0.3, 6],
    [0.6, 9],
    [1, 20],
  ];
  const warned: Record<string, unknown> = {};
  for (const [label, tone] of [
    ['clean', {}],
    ['acoustic body', { body: 1 }],
  ] satisfies [string, StrumOptions][]) {
    const meter = new DistortionMeter();
    const seen = new Set<DistortionReading | null>();
    const wrong = [];
    for (const chord of CHORDS) {
      const voicing = voicingOf(chord.id);
      const sounding = chord.frets.flatMap((f, s) => (f >= 0 ? [s] : []));
      const right = heardOf(chord.frets, { seed: 7, offset: 0.8, ...tone });
      for (const string of [sounding[0], sounding[sounding.length - 1]]) {
        for (const step of [1, -1]) {
          const fret = chord.frets[string] + step;
          const note = STRING_MIDI[string] + fret;
          if (fret < 0 || !voicing.foreign.includes(note) || voicing.distorted.foreign.includes(note)) continue;
          wrong.push(`${chord.name}, ${describeStrings([string])} ${step > 0 ? 'up' : 'down'} a fret`);
          for (let i = 0; i < 5; i++) meter.add(right.notes, voicing);
          const frets = chord.frets.map((f, s) => (s === string ? fret : f));
          for (const [offset, frames] of strum) {
            const heard = heardOf(frets, { seed: 7, offset, ...tone });
            if (!judgeFull(heard, chord.id).chordOk) continue;
            for (let i = 0; i < frames; i++) {
              meter.add(heard.notes, voicing);
              seen.add(meter.reading);
            }
          }
        }
      }
    }
    expect(wrong.length, label).toBeGreaterThan(30);
    // The strums played right still count: it reads clean in the end.
    warned[label] = { warned: [...seen].filter((r) => r === 'distorted' || r === 'heavy'), last: meter.reading };
  }
  expect(warned).toEqual({ clean: { warned: [], last: 'clean' }, 'acoustic body': { warned: [], last: 'clean' } });
});

test('an acoustic played clean never reads as distorted: not its body thumping as each strum lands, nor an open string ringing along', () => {
  // Every reading the meter gives over frames through each strum, from the moment it lands to
  // its ring; like the app, only frames in which the chord is heard count.
  const readings = (opts: (leftOut: number) => StrumOptions) => {
    const meter = new DistortionMeter();
    const seen = new Set<DistortionReading | null>();
    CHORDS.slice(0, 12).forEach((chord, i) => {
      const leftOut = chord.frets.findIndex((f) => f < 0);
      for (const offset of [0.05, 0.1, 0.15, 0.2, 0.3, 0.45, 0.6, 0.8]) {
        const heard = heardOf(chord.frets, { seed: i + 1, offset, ...opts(leftOut) });
        if (!judgeFull(heard, chord.id).chordOk) continue;
        meter.add(heard.notes, voicingOf(chord.id));
        seen.add(meter.reading);
      }
    });
    return [...seen];
  };
  const body = () => ({ body: 1 });
  const ringAlong = (leftOut: number) => ({ ringAlong: leftOut >= 0 ? [leftOut] : [] });
  for (const [label, opts] of [
    ['body', body],
    ['an open string ringing along', ringAlong],
    ['both', (leftOut) => ({ ...body(), ...ringAlong(leftOut) })],
  ] satisfies [string, (leftOut: number) => StrumOptions][]) {
    const seen = readings(opts);
    expect(seen, label).toContain('clean');
    expect(seen, label).not.toContain('distorted');
    expect(seen, label).not.toContain('heavy');
  }
  // Distortion is still heard through the body's thump.
  expect(readings(() => ({ body: 1, drive: 10, cabHz: 4500 }))).toContain('distorted');
  expect(readings(() => ({ body: 1, drive: 25, cabHz: 4500 }))).toContain('heavy');
});
