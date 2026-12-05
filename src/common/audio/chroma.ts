/**
 * Chord recognition: magnitude spectrum → 12-bin chroma (how much of each pitch
 * class is sounding) → cosine similarity against a template built from each
 * chord's exact voicing, harmonics included.
 *
 * Chroma folds octaves together, so a chord with a string left out, or with an extra
 * open string ringing, can still match, and two voicings of one chord (the open G and the
 * barre G) look alike. So the judge also checks the voicing string by string, on a spectrum
 * that keeps the octaves apart (see `checkVoicing`).
 */
import { PITCH_NAMES, STRING_MIDI, STRING_NAMES } from '../chords/chords.ts';
import type {
  Judgement,
  MutedString,
  Ranked,
  Spectrum,
  Strictness,
  StrictnessName,
  Template,
  TemplateSource,
  Tone,
  ToneName,
  Tuning,
  VoicingChecks,
  VoicingHeard,
  VoicingMatch,
  VoicingResult,
} from './chroma.types.ts';

export const MIN_FREQ = 70;
export const MAX_FREQ = 1400; // sound cues sit above this, so they never count as notes

export const TUNING: Tuning = {
  templateHarmonics: 8,
  harmonicRolloff: 0.75, // template weight of harmonic h is 1 / h^rolloff
  compression: 0.5, // peak weight is magnitude^compression
  peakRangeDb: 45, // ignore peaks this far below the loudest one
  localHalfWidth: 12, // bins either side used for the local-average test
  localRatio: 1.5, // a peak must stand this far above its neighbourhood
};

export const STRICTNESS: Record<StrictnessName, Strictness> = {
  // minScore: how well the chord itself must match. margin: how far a different chord may
  // out-score it (open voicings that differ by one string can be very close).
  // minString: how loud each string's own note must be, against the loudest note.
  // maxExtra: how loud a string that shouldn't sound may be, against the loudest note.
  // maxStray: how loud any note the chord can't make may be (a wrong fret, a wrong chord).
  // Lenient forgives a muffled or missed string, but not an extra one ringing loudly.
  lenient: { label: 'Lenient', minScore: 0.65, margin: 0.06, minString: 0, maxExtra: 0.15, maxStray: 0.15 },
  normal: { label: 'Normal', minScore: 0.75, margin: 0.035, minString: 0.025, maxExtra: 0.035, maxStray: 0.08 },
  strict: { label: 'Strict', minScore: 0.82, margin: 0.01, minString: 0.04, maxExtra: 0.025, maxStray: 0.06 },
};

/** The note spectrum covers C2–C7, by semitone: wide enough for every string's harmonics up to MAX_FREQ. */
export const NOTE_LOW = 36;
export const NOTE_COUNT = 61;
/** Stray notes are only looked for below D6: higher up, harmonics crowd together and noise reads as notes. */
const STRAY_TOP = 86;

export const freqToMidi = (freq: number) => 69 + 12 * Math.log2(freq / 440);
const pitchClass = (midi: number) => ((Math.round(midi) % 12) + 12) % 12;

function normalize(vec: Float64Array): Float64Array {
  let sum = 0;
  for (const v of vec) sum += v * v;
  const norm = Math.sqrt(sum);
  if (norm > 0) for (let i = 0; i < vec.length; i++) vec[i] /= norm;
  return vec;
}

/**
 * In-band (MIN_FREQ–MAX_FREQ) level in dBFS, on the same scale as an RMS reading:
 * a 0 dBFS-peak sine reads about −3 dB.
 */
export function bandLevelDb(mag: Float32Array, sampleRate: number): number {
  const binHz = sampleRate / (mag.length * 2);
  const lo = Math.ceil(MIN_FREQ / binHz);
  const hi = Math.min(mag.length - 1, Math.floor(MAX_FREQ / binHz));
  let sum = 0;
  for (let k = lo; k <= hi; k++) sum += mag[k] * mag[k];
  // Hann window: a sine of amplitude A spreads A² · 1.5 over its bins, and its mean square is A²/2.
  return 10 * Math.log10(sum / 3 + 1e-12);
}

/**
 * Picks spectral peaks, estimates how far the guitar is from A440, and folds the
 * peaks into a unit-length 12-bin chroma vector. Returns null if nothing stands out.
 */
export function spectrumToChroma(mag: Float32Array, sampleRate: number, cfg = TUNING): Float64Array | null {
  return analyseSpectrum(mag, sampleRate, cfg)?.chroma ?? null;
}

/**
 * The same peaks, two ways: `chroma` (12 pitch classes, unit length) for telling chords
 * apart, and `notes` (peak magnitude per semitone from NOTE_LOW, octaves kept apart) for
 * checking each string. Returns null if nothing stands out.
 */
export function analyseSpectrum(mag: Float32Array, sampleRate: number, cfg = TUNING): Spectrum | null {
  const bins = mag.length;
  const binHz = sampleRate / (bins * 2);
  const kMin = Math.max(2, Math.ceil(MIN_FREQ / binHz));
  const kMax = Math.min(bins - 2, Math.floor(MAX_FREQ / binHz));

  let loudest = 0;
  for (let k = kMin; k <= kMax; k++) if (mag[k] > loudest) loudest = mag[k];
  if (loudest <= 0) return null;
  const floor = loudest * 10 ** (-cfg.peakRangeDb / 20);

  const prefix = new Float64Array(bins + 1);
  for (let k = 0; k < bins; k++) prefix[k + 1] = prefix[k] + mag[k];

  const peaks: { midi: number; weight: number; magnitude: number }[] = [];
  for (let k = kMin; k <= kMax; k++) {
    const m = mag[k];
    if (m < floor || m <= mag[k - 1] || m < mag[k + 1]) continue;
    const lo = Math.max(0, k - cfg.localHalfWidth);
    const hi = Math.min(bins - 1, k + cfg.localHalfWidth);
    const localMean = (prefix[hi + 1] - prefix[lo]) / (hi - lo + 1);
    if (m < localMean * cfg.localRatio) continue;

    // Parabolic interpolation on log magnitude for a sub-bin frequency estimate.
    const a = Math.log(mag[k - 1] + 1e-12);
    const b = Math.log(m + 1e-12);
    const c = Math.log(mag[k + 1] + 1e-12);
    const denom = a - 2 * b + c;
    const offset = denom < 0 ? (0.5 * (a - c)) / denom : 0;
    peaks.push({ midi: freqToMidi((k + offset) * binHz), weight: m ** cfg.compression, magnitude: m });
  }
  if (peaks.length === 0) return null;

  // Tuning: weighted circular mean of each peak's distance from the nearest semitone.
  let x = 0;
  let y = 0;
  for (const { midi, weight } of peaks) {
    const angle = 2 * Math.PI * (midi - Math.round(midi));
    x += weight * Math.cos(angle);
    y += weight * Math.sin(angle);
  }
  const tuning = Math.atan2(y, x) / (2 * Math.PI);

  const chroma = new Float64Array(12);
  const notes = new Float64Array(NOTE_COUNT);
  for (const { midi, weight, magnitude } of peaks) {
    chroma[pitchClass(midi - tuning)] += weight;
    const n = Math.round(midi - tuning) - NOTE_LOW;
    if (n >= 0 && n < NOTE_COUNT) notes[n] += magnitude;
  }
  return { chroma: normalize(chroma), notes };
}

/** Expected chroma for a voicing (MIDI notes), including each string's harmonics. */
export function chordTemplate(notes: number[], cfg = TUNING): Float64Array {
  const template = new Float64Array(12);
  for (const midi of notes) {
    const f0 = 440 * 2 ** ((midi - 69) / 12);
    for (let h = 1; h <= cfg.templateHarmonics; h++) {
      const freq = f0 * h;
      if (freq < MIN_FREQ || freq > MAX_FREQ) continue;
      template[pitchClass(midi + 12 * Math.log2(h))] += 1 / h ** cfg.harmonicRolloff;
    }
  }
  return normalize(template);
}

export function buildTemplates(chords: TemplateSource[], cfg = TUNING): Template[] {
  return chords.map((chord) => ({
    id: chord.id,
    vector: chordTemplate(chord.notes, cfg),
    voicing: chord.frets ? voicingChecks(chord.frets, cfg) : null,
    pitchClasses: chord.notes.reduce((bits, midi) => bits | (1 << pitchClass(midi)), 0),
  }));
}

/** Semitones (MIDI) of a note's harmonics within the analysed band. */
function harmonicsOf(midi: number, cfg = TUNING, first = 1): number[] {
  const out: number[] = [];
  const f0 = 440 * 2 ** ((midi - 69) / 12);
  for (let h = first; h <= cfg.templateHarmonics && f0 * h <= MAX_FREQ; h++) out.push(Math.round(midi + 12 * Math.log2(h)));
  return out;
}

/**
 * What can be checked string by string, from the sound alone:
 * - `sounding`: strings whose note no other string makes (as a harmonic). If such a string
 *   is silent, its note is missing. A string an octave above another (G's top G over its
 *   bass G) can't be checked: the lower string's harmonic is the same note.
 * - `muted`: strings that shouldn't sound, with the notes their open string would add that
 *   the chord doesn't make itself.
 * - `foreign`: notes the chord can't make, so any of them ringing is a stray note.
 * - `distorted`: `muted` and `foreign` for a distorted guitar, which makes notes of its own
 *   (see distortionNotes), so fewer can be checked.
 */
export function voicingChecks(frets: number[], cfg = TUNING): VoicingChecks {
  const strings = frets.flatMap((fret, string) => (fret < 0 ? [] : [{ string, midi: STRING_MIDI[string] + fret }]));
  const made = new Set(strings.flatMap(({ midi }) => harmonicsOf(midi, cfg)));
  const sounding = strings.filter(({ string, midi }) =>
    strings.every((other) => other.string === string || !harmonicsOf(other.midi, cfg).includes(midi)),
  );
  const muted = frets.flatMap((fret, string): MutedString[] => {
    if (fret >= 0) return [];
    const notes = harmonicsOf(STRING_MIDI[string], cfg).slice(0, 4).filter((midi) => !made.has(midi));
    return notes.length ? [{ string, notes }] : [];
  });
  // Every note the chord makes, harmonics included. A harmonic that falls between two
  // semitones (the 7th, a third of a tone flat) may land in either.
  const allMade = new Set<number>();
  for (const { midi } of strings) {
    const f0 = 440 * 2 ** ((midi - 69) / 12);
    for (let h = 1; f0 * h <= MAX_FREQ; h++) {
      const at = midi + 12 * Math.log2(h);
      allMade.add(Math.round(at));
      const frac = at - Math.floor(at);
      if (frac > 0.25 && frac < 0.75) allMade.add(Math.floor(at)).add(Math.ceil(at));
    }
  }
  const foreign: number[] = [];
  for (let midi = NOTE_LOW; midi < STRAY_TOP; midi++) if (!allMade.has(midi)) foreign.push(midi);
  const fromDistortion = distortionNotes(strings.map((s) => s.midi));
  const distorted = {
    muted: muted
      .map(({ string, notes }) => ({ string, notes: notes.filter((midi) => !fromDistortion.has(midi)) }))
      .filter(({ notes }) => notes.length),
    foreign: foreign.filter((midi) => !fromDistortion.has(midi)),
  };
  return { sounding, muted, foreign, distorted };
}

/** Harmonics of each note that distortion mixes (see distortionNotes). */
const DISTORTION_HARMONICS = 3;

/**
 * The notes an overdriven amp adds to these notes. Distortion is a nonlinearity: it mixes
 * every pair of partials into new ones at their sum and difference (intermodulation).
 * A chord played through it rings with notes nobody played, which would read as stray
 * notes. Knowing which chord should be playing, we work out which notes those are and
 * look for strays only among the rest; a string fretted wrong still shows up when its
 * note, or what it mixes into, falls outside them. (Mixes of the first three harmonics of
 * each note, two at a time. Heavier distortion mixes further still and adds notes beyond
 * these; see TONES.)
 */
export function distortionNotes(midis: number[]): Set<number> {
  const partials = midis.flatMap((midi) => {
    const f0 = 440 * 2 ** ((midi - 69) / 12);
    return Array.from({ length: DISTORTION_HARMONICS }, (_, h) => f0 * (h + 1));
  });
  const notes = new Set<number>();
  const add = (hz: number) => {
    if (hz < MIN_FREQ || hz > MAX_FREQ * 1.1) return;
    const at = freqToMidi(hz);
    notes.add(Math.round(at));
    // Between two semitones (equal-tempered notes rarely mix exactly onto one), it may land in either.
    const frac = at - Math.floor(at);
    if (frac > 0.3 && frac < 0.7) notes.add(Math.floor(at)).add(Math.ceil(at));
  };
  for (let i = 0; i < partials.length; i++) {
    for (let j = i; j < partials.length; j++) {
      add(partials[i] + partials[j]);
      add(Math.abs(partials[i] - partials[j]));
    }
  }
  return notes;
}

/**
 * The guitar's sound: an acoustic, a clean electric, or a distorted one. On a distorted tone the
 * strings are checked around the notes the distortion itself adds (see distortionNotes): right
 * chords still pass, but fewer mistakes can be heard, and the heavier the distortion the fewer.
 */
export const TONES: Record<ToneName, Tone> = {
  acoustic: { label: 'Acoustic', distorted: false },
  clean: { label: 'Clean', distorted: false },
  distorted: { label: 'Distorted', distorted: true },
};

/** A strictness level, adjusted for the guitar's tone. */
export const withTone = (level: Strictness, tone: ToneName): Strictness => (TONES[tone]?.distorted ? { ...level, distorted: true } : level);

/**
 * Checks the voicing against the note spectrum: is every string that can be checked
 * sounding, is every muted string quiet, and is nothing ringing that the chord can't make?
 * With `level.distorted` (an overdriven electric guitar; see withTone), the notes the
 * distortion makes of the chord itself count as neither (see distortionNotes).
 * @returns { ok, missing: string indices, extra: string indices, stray: MIDI notes }
 */
export function checkVoicing(
  notes: Float64Array | null,
  voicing: VoicingChecks | null | undefined,
  level = STRICTNESS.normal,
): VoicingResult {
  if (!notes || !voicing) return { ok: true, missing: [], extra: [], stray: [] };
  let loudest = 0;
  for (const v of notes) if (v > loudest) loudest = v;
  if (loudest <= 0) return { ok: false, missing: voicing.sounding.map((s) => s.string), extra: [], stray: [] };
  const at = (midi: number) => notes[midi - NOTE_LOW] ?? 0;
  const missing = voicing.sounding.filter(({ midi }) => at(midi) < level.minString * loudest).map((s) => s.string);
  const { muted, foreign } = level.distorted ? voicing.distorted : voicing;
  const extra = muted
    .filter(({ notes: added }) => added.some((midi) => at(midi) > level.maxExtra * loudest))
    .map((s) => s.string);
  // A muted string ringing is already named; its notes needn't count twice.
  const named = new Set(muted.filter((m) => extra.includes(m.string)).flatMap((m) => m.notes));
  const stray = foreign.filter((midi) => !named.has(midi) && at(midi) > level.maxStray * loudest);
  return { ok: !missing.length && !extra.length && !stray.length, missing, extra, stray };
}

/** "the A string", "the low E and A strings" */
export function describeStrings(strings: number[]): string {
  const names = strings.map((s) => (s === 0 ? 'low E' : s === 5 ? 'high e' : STRING_NAMES[s]));
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return `the ${list} string${names.length > 1 ? 's' : ''}`;
}

/** "a stray F♯", "stray F♯ and B♭" */
export function describeNotes(midis: number[]): string {
  const names = [...new Set(midis.map((m) => PITCH_NAMES[((m % 12) + 12) % 12]))];
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return `${names.length > 1 ? '' : 'a '}stray ${list}`;
}

/** Cosine similarity of the chroma with every template, best first. */
export function rankChords(chroma: Float64Array, templates: Template[]): Ranked[] {
  return templates
    .map(({ id, vector }) => {
      let score = 0;
      for (let i = 0; i < 12; i++) score += chroma[i] * vector[i];
      return { id, score };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * Is `targetId` what's being played? It must match well enough on its own and be
 * (nearly) the best match among all known chords. Given the note spectrum too, every
 * string that can be checked must also be sounding, and no muted string ringing. With no
 * target (null: no chord on screen), nothing is.
 *
 * Only a different chord can out-score the target: another voicing of the same chord (the
 * open G, for the barre G) makes the same pitch classes, and chroma can't say which voicing
 * it heard. The strings do: that is left to checkVoicing.
 * @returns { ok, chordOk (the chroma matches, whatever the strings), targetScore, best, ranked, missing, extra, stray }
 */
export function judgeChroma(
  chroma: Float64Array,
  targetId: string | null,
  templates: Template[],
  level = STRICTNESS.normal,
  notes: Float64Array | null = null,
): Judgement {
  const ranked = rankChords(chroma, templates);
  const best = ranked[0];
  const template = templates.find((t) => t.id === targetId);
  const target = ranked.find((r) => r.id === targetId) ?? { id: targetId ?? '', score: 0 };
  const sameChord = new Set(templates.filter((t) => t.pitchClasses === template?.pitchClasses).map((t) => t.id));
  const rival = ranked.find((r) => !sameChord.has(r.id));
  const chordOk = target.score >= level.minScore && target.score >= (rival?.score ?? 0) - level.margin;
  const voicing = template?.voicing;
  const strings: VoicingResult = chordOk ? checkVoicing(notes, voicing, level) : { ok: false, missing: [], extra: [], stray: [] };
  const { missing, extra, stray } = strings;
  return { ok: chordOk && strings.ok, chordOk, targetScore: target.score, best, ranked, missing, extra, stray };
}

/** Whether ranking `a` comes before `b`: the first entry that differs decides, lower first. */
function before(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

/**
 * Which voicing is ringing: one of `candidates`, heard against every template (so that a chord
 * no candidate makes is heard as what it is). Null if no candidate matches as well as judging
 * asks (see judgeChroma).
 *
 * Several voicings of one chord match its chroma equally (the open G and the barre G at fret
 * 3), so the strings decide: the voicing heard has the fewest notes out of place (a stray note,
 * or a string that shouldn't ring), then the fewest strings missing, then the loudest quietest
 * string (the open E's low E and B are missing from the E shape at fret 12, however leniently
 * strings are checked). `placed` says nothing was out of place. A string that doesn't ring
 * (`missing`) doesn't rule a voicing out: a barre takes practice to ring clean.
 *
 * Some voicings the strings can't tell apart: the E shape at fret 8 plays the A shape at fret 3
 * with one more root on top, which the strings below make as a harmonic. Those with as few notes
 * out of place and strings missing come in `alike`.
 */
export function hearVoicing(
  chroma: Float64Array,
  notes: Float64Array,
  templates: Template[],
  candidates: ReadonlyMap<string, Template>,
  level: Strictness,
): VoicingHeard | null {
  const ranked = rankChords(chroma, templates);
  const floor = Math.max(level.minScore, ranked[0].score - level.margin);
  let loudest = 0;
  for (const v of notes) if (v > loudest) loudest = v;
  const heard: (VoicingMatch & { score: number; rank: number[]; pitchClasses: number })[] = [];
  for (const { id, score } of ranked) {
    if (score < floor) break;
    const template = candidates.get(id);
    if (!template?.voicing) continue;
    const { voicing, pitchClasses } = template;
    const { missing, extra, stray } = checkVoicing(notes, voicing, level);
    const weakest = Math.min(...voicing.sounding.map(({ midi }) => notes[midi - NOTE_LOW] ?? 0)) / (loudest || 1);
    heard.push({ id, missing, score, pitchClasses, rank: [extra.length + stray.length, missing.length, -weakest] });
  }
  const best = heard.reduce<(typeof heard)[number] | null>((a, b) => (!a || before(b.rank, a.rank) ? b : a), null);
  if (!best) return null;
  const alike = heard
    .filter((h) => h !== best && h.pitchClasses === best.pitchClasses && h.rank[0] === best.rank[0] && h.rank[1] === best.rank[1])
    .map(({ id, missing }) => ({ id, missing }));
  return { id: best.id, placed: best.rank[0] === 0, missing: best.missing, score: best.score, alike };
}
