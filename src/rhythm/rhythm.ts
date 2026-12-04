import { CHORD_MAP } from '../common/chords/chords.ts';
import { judgeChroma } from '../common/audio/chroma.ts';
import type { Frame } from '../common/audio/listener.types.ts';
import type { Strictness, Template } from '../common/audio/chroma.types.ts';
import type {
  BarJudgeOptions,
  BarRef,
  BarState,
  BarVerdict,
  Matched,
  Pattern,
  PlannedStrum,
  Progression,
  RunOptions,
  RunPlan,
  Slot,
  StrumGrade,
  TimingSummary,
} from './rhythm.types.ts';

/**
 * Rhythm mode: strum a chord progression to a metronome, in a strumming pattern. Each
 * strum is timed against the beat, and each bar's chord is checked string by string.
 *
 * Bars are 4/4, split into slots: 8 eighth notes (1 & 2 & …), or for a pattern of the
 * player's own, 16 sixteenths (1 e & a 2 e & a …). A pattern says which slots are strummed,
 * and which way: 'D' (down) or 'U' (up). The app can't hear which way you strum, only
 * when, so the arrows are a guide.
 */
export const PATTERNS: Pattern[] = [
  { id: 'whole', label: 'Whole notes', slots: ['D', null, null, null, null, null, null, null] },
  { id: 'quarters', label: 'Quarter notes', slots: ['D', null, 'D', null, 'D', null, 'D', null] },
  { id: 'eighths', label: 'Eighth notes', slots: ['D', 'U', 'D', 'U', 'D', 'U', 'D', 'U'] },
  { id: 'folk', label: 'D · DU · UDU', slots: ['D', null, 'D', 'U', null, 'U', 'D', 'U'] },
  { id: 'rock', label: 'D · D · DU · D', slots: ['D', null, 'D', null, 'D', 'U', 'D', null] },
];

/** One chord per bar. */
export const PROGRESSIONS: Progression[] = [
  { id: 'pop', label: 'G – D – Em – C', chords: ['G', 'D', 'Em', 'C'] },
  { id: 'one-four-five', label: 'G – C – D', chords: ['G', 'C', 'D', 'G'] },
  { id: 'fifties', label: 'C – Am – Dm – G', chords: ['C', 'Am', 'Dm', 'G'] },
  { id: 'a-major', label: 'A – D – E', chords: ['A', 'D', 'E', 'A'] },
  { id: 'minor', label: 'Am – G – C – E', chords: ['Am', 'G', 'C', 'E'] },
  { id: 'blues', label: '12-bar blues in A', chords: ['A7', 'A7', 'A7', 'A7', 'D7', 'D7', 'A7', 'A7', 'E7', 'D7', 'A7', 'E7'] },
];

/** The id the progression and pattern settings take when the player has made their own. */
export const CUSTOM = 'custom';
export const MAX_BARS = 16;

const STRUM_CYCLE: Slot[] = [null, 'D', 'U'];

/** What a slot becomes when tapped: rest → down → up → rest. */
export function nextStrum(dir: Slot | undefined): Slot {
  return STRUM_CYCLE[(STRUM_CYCLE.indexOf(dir ?? null) + 1) % STRUM_CYCLE.length];
}

/** A pattern written out, one character a slot: 'D·DU·UDU'. */
export function patternText(slots: Slot[]): string {
  return slots.map((dir) => dir ?? '·').join('');
}

/** The pattern the settings ask for: a preset, or the player's own. */
export function currentPattern({ pattern, customPattern }: { pattern: string; customPattern: Slot[] | null }): Pattern {
  const preset = PATTERNS.find((p) => p.id === pattern);
  if (preset) return preset;
  const slots = customPattern ?? PATTERNS[1].slots;
  return { id: CUSTOM, label: `Custom (${patternText(slots)})`, slots };
}

/** The progression the settings ask for: a preset, or the player's own. */
export function currentProgression({ progression, customProgression }: { progression: string; customProgression: string[] | null }): Progression {
  const preset = PROGRESSIONS.find((p) => p.id === progression);
  if (preset) return preset;
  const chords = customProgression ?? PROGRESSIONS[0].chords;
  const names = chords.map((id) => CHORD_MAP.get(id)?.name ?? id);
  const label = chords.length <= 6 ? names.join(' – ') : `Your ${chords.length}-bar progression`;
  return { id: CUSTOM, label, chords };
}

export const BEATS_PER_BAR = 4;
/** Slots a bar: eighths or sixteenths. Presets are in eighths. */
export const EIGHTHS = 8;
export const SIXTEENTHS = 16;
export const GRIDS = [EIGHTHS, SIXTEENTHS];
export const BPM_MIN = 40;
export const BPM_MAX = 140; // eighths at 140 bpm are 0.21 s apart, just over the strum detector's hold-off
export const BPM_STEP = 5;

/**
 * The fastest tempo a pattern can be played at: one where neighbouring slots are no closer
 * than eighths at BPM_MAX. Any closer, and a strum over the one before, still ringing, is
 * hard to hear as new. Sixteenths top out at half of it.
 */
export function maxBpm({ slots }: Pick<Pattern, 'slots'>): number {
  return Math.floor((BPM_MAX * EIGHTHS) / slots.length / BPM_STEP) * BPM_STEP;
}

/**
 * The same pattern on a grid of `size` slots, every strum where it falls in the bar:
 * eighths to sixteenths leaves the e and a of each beat a rest, and sixteenths to eighths
 * drops the strums on them.
 */
export function regrid(slots: Slot[], size: number): Slot[] {
  const step = slots.length / size;
  return Array.from({ length: size }, (_, i) => (Number.isInteger(i * step) ? slots[i * step] : null));
}

/** How far a strum may be from its slot and still count as that slot's strum. */
export const MATCH_WINDOW = 0.15;
/** Timing grades, by distance from the beat. */
export const TIGHT = 0.03;
export const CLOSE = 0.06;

/**
 * Lays a run out in time, in seconds from the first bar's downbeat (the count-in bar comes
 * before it): every strum the pattern asks for, and every bar's chord.
 */
export function planRun({ progression, pattern, bpm, repeats = 1 }: RunOptions): RunPlan {
  const beat = 60 / bpm;
  const barLength = beat * BEATS_PER_BAR;
  const slot = barLength / pattern.slots.length;
  const chords = Array.from({ length: repeats }, () => progression.chords).flat();
  const bars = chords.map((chordId, index) => ({ index, chordId, start: index * barLength, end: (index + 1) * barLength }));
  const strums: PlannedStrum[] = [];
  for (const bar of bars) {
    pattern.slots.forEach((dir, i) => {
      if (dir) strums.push({ bar: bar.index, slot: i, dir, at: bar.start + i * slot });
    });
  }
  return { beat, slot, barLength, bars, strums, length: bars.length * barLength };
}

/**
 * Pairs each planned strum with the strum heard nearest to it, within MATCH_WINDOW; each
 * heard strum counts once. Times on the same clock as the plan.
 * @returns each planned strum with its offset (seconds, + = late; null if none was heard), and the times heard but not asked for
 */
export function matchStrums<T extends { at: number }>(planned: T[], heard: number[], window = MATCH_WINDOW): Matched<T> {
  const times = [...heard].sort((a, b) => a - b);
  const used = new Set<number>();
  // Closest pairs first, so a strum between two slots goes to the one it is nearer.
  const pairs: { p: number; h: number; offset: number }[] = [];
  planned.forEach((strum, p) => {
    times.forEach((t, h) => {
      const offset = t - strum.at;
      if (Math.abs(offset) <= window) pairs.push({ p, h, offset });
    });
  });
  pairs.sort((a, b) => Math.abs(a.offset) - Math.abs(b.offset));
  const offsets = new Array<number | null>(planned.length).fill(null);
  for (const { p, h, offset } of pairs) {
    if (offsets[p] !== null || used.has(h)) continue;
    offsets[p] = offset;
    used.add(h);
  }
  return {
    strums: planned.map((strum, p) => ({ ...strum, offset: offsets[p] })),
    extras: times.filter((_, h) => !used.has(h)),
  };
}

/** How close a strum came to its slot, from its offset (null: not heard). */
export function gradeStrum(offset: number | null): StrumGrade {
  if (offset === null) return 'missed';
  if (Math.abs(offset) <= TIGHT) return 'tight';
  if (Math.abs(offset) <= CLOSE) return 'close';
  return offset < 0 ? 'early' : 'late';
}

/**
 * How the timing went: `onBeat` share of planned strums within CLOSE of the beat, `lean`
 * the mean offset of the strums heard (+ = behind the beat), `spread` their standard
 * deviation (how steady), all in seconds.
 */
export function timingSummary({ strums, extras }: Matched<{ at: number }>): TimingSummary {
  const hit = strums.map((s) => s.offset).filter((offset) => offset !== null);
  const mean = hit.length ? hit.reduce((a, b) => a + b, 0) / hit.length : null;
  const spread = mean !== null && hit.length > 1 ? Math.sqrt(hit.reduce((a, b) => a + (b - mean) ** 2, 0) / (hit.length - 1)) : null;
  const count = (grade: StrumGrade) => strums.filter((s) => gradeStrum(s.offset) === grade).length;
  return {
    planned: strums.length,
    heard: hit.length,
    missed: strums.length - hit.length,
    extra: extras.length,
    tight: count('tight'),
    close: count('close'),
    onBeat: strums.length ? (count('tight') + count('close')) / strums.length : null,
    lean: mean,
    spread,
  };
}

/** Frames in a row a bar's chord has to match to count as clean (about a tenth of a second). */
const CLEAN_FRAMES = 3;

/**
 * Judges each bar's chord from the frames heard during it. Only frames recorded entirely
 * within the bar count, so the previous bar's chord ringing over the change doesn't.
 * A bar is 'clean' once its chord matches, every string included, for a few frames in a
 * row; otherwise it reports what was wrong most often.
 */
export class BarJudge {
  templates: Template[];
  getLevel: () => Strictness;
  bars: Map<number, BarState>;

  constructor({ templates, getLevel }: BarJudgeOptions) {
    this.templates = templates;
    this.getLevel = getLevel;
    this.bars = new Map();
  }

  /** @param frame a listener frame, recorded entirely within the bar */
  addFrame(bar: BarRef, frame: Pick<Frame, 'voiced' | 'chroma' | 'notes'>): void {
    const state: BarState = this.bars.get(bar.index) ?? { chordId: bar.chordId, voiced: 0, streak: 0, clean: false, issues: new Map(), heard: new Map() };
    this.bars.set(bar.index, state);
    if (!frame.voiced || !frame.chroma) {
      state.streak = 0;
      return;
    }
    state.voiced++;
    const r = judgeChroma(frame.chroma, bar.chordId, this.templates, this.getLevel(), frame.notes);
    if (r.ok) {
      state.streak++;
      if (state.streak >= CLEAN_FRAMES) state.clean = true;
      return;
    }
    state.streak = 0;
    const key = r.chordOk
      ? r.missing.length
        ? `missing:${r.missing.join(',')}`
        : r.extra.length
          ? `extra:${r.extra.join(',')}`
          : `stray:${[...new Set(r.stray.map((m) => m % 12))].join(',')}`
      : `wrong:${r.best.id}`;
    state.issues.set(key, (state.issues.get(key) ?? 0) + 1);
  }

  /** How the bar went: clean, silent, or what was wrong most often (see BarVerdict). */
  verdict(bar: BarRef): BarVerdict {
    const state = this.bars.get(bar.index);
    const base = { index: bar.index, chordId: bar.chordId };
    if (!state || state.voiced === 0) return { ...base, result: 'silent', detail: null };
    if (state.clean) return { ...base, result: 'clean', detail: null };
    const [key] = [...state.issues.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['wrong:'];
    const [result, rest] = key.split(':');
    if (result === 'missing' || result === 'extra' || result === 'stray') return { ...base, result, detail: rest.split(',').map(Number) };
    return { ...base, result: 'wrong', detail: rest || null };
  }
}
