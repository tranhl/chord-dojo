import { BARRE_FRET_MAX, BARRE_FRET_MIN, BARRE_SHAPE_IDS } from '../common/chords/barre.ts';
import { CATEGORIES, CHORD_MAP } from '../common/chords/chords.ts';
import { STRICTNESS, TONES } from '../common/audio/chroma.ts';
import { RESPONSE } from '../common/audio/response.ts';
import { BUZZ_SENSITIVITY, BASELINE_MAX_SAMPLES } from '../common/audio/buzz.ts';
import { BPM_MAX, BPM_MIN, BPM_STEP, CUSTOM, GRIDS, MAX_BARS, PATTERNS, PROGRESSIONS, currentPattern, maxBpm } from '../rhythm/rhythm.ts';
import { storageKey } from '../common/storage.ts';
import { PRESETS } from '../trainer/setup/presets.ts';
import type { BarreSelection } from '../common/chords/barre.types.ts';
import type { Slot } from '../rhythm/rhythm.types.ts';
import type { Mode, Order, Settings, SidePanel } from './settings.types.ts';

const STORAGE_KEY = storageKey('settings:v1');

export const TIME_MIN = 1;
export const TIME_MAX = 10;
export const TIME_STEP = 0.5;
export const RUN_OPTIONS = [8, 16, 24, 32, 0]; // chords per run; 0 = endless
export const MODES: readonly Mode[] = ['challenge', 'practice'];
export const ORDERS: readonly Order[] = ['random', 'sequential']; // practice mode always uses spaced repetition
export const SIDE_PANELS: readonly SidePanel[] = ['chords', 'barre'];
export const A4_MIN = 430; // tuner reference pitch, Hz
export const A4_MAX = 450;

export const DEFAULTS: Readonly<Settings> = Object.freeze<Settings>({
  mode: 'challenge',
  timeLimit: 3, // seconds to play each chord (practice mode: the target)
  runLength: 16,
  showChart: true,
  showNext: true,
  order: 'random',
  volume: 0.6, // sound cues
  pool: PRESETS[0].chords,
  barre: { shapes: [], qualities: ['major', 'minor'], from: 1, to: 7 }, // no shapes: no barre chords
  collapsed: [], // side panels folded away
  gateDb: -50,
  strictness: 'normal',
  response: 'balanced', // how quickly readings follow the sound
  tone: 'clean', // the guitar's sound
  micDeviceId: null,
  buzzSensitivity: 'normal',
  buzzBaseline: [], // buzz levels of recent correctly played chords, to learn your clean sound
  a4: 440, // tuner reference
  introDone: false, // seen (or skipped) the first-visit intro
  progression: PROGRESSIONS[0].id, // rhythm mode: a preset's id, or 'custom'
  pattern: 'quarters',
  customProgression: null, // the player's own: chord ids, one a bar
  customPattern: null, // the player's own: 8 or 16 slots (eighths or sixteenths) of 'D' | 'U' | null
  bpm: 70,
  repeats: 2, // times through the progression
});

export const REPEAT_OPTIONS = [1, 2, 4];

/** A tempo the stepper can show: in steps, from BPM_MIN to `max` (the pattern's, see maxBpm). */
export function clampBpm(value: number, max = BPM_MAX): number {
  return Math.min(max, Math.max(BPM_MIN, Math.round(value / BPM_STEP) * BPM_STEP));
}

export function clampTime(value: number): number {
  return Math.min(TIME_MAX, Math.max(TIME_MIN, Math.round(value / TIME_STEP) * TIME_STEP));
}

/** Whether a value read back is one of these. */
const oneOf = <T>(list: readonly T[], value: unknown): value is T => (list as readonly unknown[]).includes(value);
const isKey = <K extends string>(record: Record<K, unknown>, key: unknown): key is K => typeof key === 'string' && key in record;
const isNumber = (value: unknown): value is number => Number.isFinite(value);
const isChordId = (id: unknown): id is string => typeof id === 'string' && CHORD_MAP.has(id);
const isOpenChordId = (id: unknown): id is string => typeof id === 'string' && CHORD_MAP.get(id)?.position === null;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const CATEGORY_IDS = CATEGORIES.map((c) => c.id);

/** Settings read back, whatever was saved: anything unknown or out of range falls back to the default. */
function sanitize(raw: Record<string, unknown>): Settings {
  const s: Record<string, unknown> = { ...DEFAULTS, ...raw };
  const pattern = typeof s.pattern === 'string' && (s.pattern === CUSTOM || PATTERNS.some((p) => p.id === s.pattern)) ? s.pattern : DEFAULTS.pattern;
  const customPattern = sanitizePattern(s.customPattern);
  return {
    mode: oneOf(MODES, s.mode) ? s.mode : DEFAULTS.mode,
    timeLimit: isNumber(s.timeLimit) ? clampTime(s.timeLimit) : DEFAULTS.timeLimit,
    runLength: oneOf(RUN_OPTIONS, s.runLength) ? s.runLength : DEFAULTS.runLength,
    showChart: Boolean(s.showChart),
    showNext: Boolean(s.showNext),
    order: oneOf(ORDERS, s.order) ? s.order : DEFAULTS.order,
    volume: isNumber(s.volume) ? Math.min(1, Math.max(0, s.volume)) : DEFAULTS.volume,
    pool: Array.isArray(s.pool) ? [...new Set(s.pool.filter(isOpenChordId))] : [...DEFAULTS.pool],
    barre: sanitizeBarre(s.barre),
    collapsed: Array.isArray(s.collapsed) ? SIDE_PANELS.filter((panel) => (s.collapsed as unknown[]).includes(panel)) : [],
    gateDb: isNumber(s.gateDb) ? Math.min(-20, Math.max(-80, s.gateDb)) : DEFAULTS.gateDb,
    strictness: isKey(STRICTNESS, s.strictness) ? s.strictness : DEFAULTS.strictness,
    response: isKey(RESPONSE, s.response) ? s.response : DEFAULTS.response,
    tone: isKey(TONES, s.tone) ? s.tone : DEFAULTS.tone,
    micDeviceId: typeof s.micDeviceId === 'string' ? s.micDeviceId : null,
    // Settings saved before the intro existed mean the app has been used already.
    introDone: typeof raw.introDone === 'boolean' ? raw.introDone : Object.keys(raw).length > 0,
    buzzSensitivity: isKey(BUZZ_SENSITIVITY, s.buzzSensitivity) ? s.buzzSensitivity : DEFAULTS.buzzSensitivity,
    buzzBaseline: Array.isArray(s.buzzBaseline) ? s.buzzBaseline.filter(isNumber).slice(-BASELINE_MAX_SAMPLES) : [],
    a4: isNumber(s.a4) ? Math.min(A4_MAX, Math.max(A4_MIN, Math.round(s.a4))) : DEFAULTS.a4,
    progression:
      typeof s.progression === 'string' && (s.progression === CUSTOM || PROGRESSIONS.some((p) => p.id === s.progression))
        ? s.progression
        : DEFAULTS.progression,
    pattern,
    customProgression: sanitizeProgression(s.customProgression),
    customPattern,
    bpm: isNumber(s.bpm) ? clampBpm(s.bpm, maxBpm(currentPattern({ pattern, customPattern }))) : DEFAULTS.bpm,
    repeats: oneOf(REPEAT_OPTIONS, s.repeats) ? s.repeats : DEFAULTS.repeats,
  };
}

/** The barre chords picked: known shapes and qualities only, between frets in range, the lower first. */
function sanitizeBarre(value: unknown): BarreSelection {
  const saved = isRecord(value) ? value : {};
  const { shapes, qualities, from, to } = DEFAULTS.barre;
  const list = (v: unknown): unknown[] | null => (Array.isArray(v) ? v : null);
  const fret = (v: unknown, fallback: number) => (isNumber(v) ? Math.min(BARRE_FRET_MAX, Math.max(BARRE_FRET_MIN, Math.round(v))) : fallback);
  const savedShapes = list(saved.shapes);
  const savedQualities = list(saved.qualities);
  const [low, high] = [fret(saved.from, from), fret(saved.to, to)].sort((a, b) => a - b);
  return {
    shapes: savedShapes ? BARRE_SHAPE_IDS.filter((id) => savedShapes.includes(id)) : [...shapes],
    qualities: savedQualities ? CATEGORY_IDS.filter((id) => savedQualities.includes(id)) : [...qualities],
    from: low,
    to: high,
  };
}

function sanitizeProgression(chords: unknown): string[] | null {
  if (!Array.isArray(chords)) return null;
  const valid = chords.filter(isChordId).slice(0, MAX_BARS);
  return valid.length ? valid : null;
}

function sanitizePattern(slots: unknown): Slot[] | null {
  if (!Array.isArray(slots) || !GRIDS.includes(slots.length)) return null;
  return slots.map((dir): Slot => (dir === 'D' || dir === 'U' ? dir : null));
}

export function loadSettings(): Settings {
  try {
    return sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}'));
  } catch {
    return sanitize({});
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable (private mode, quota); settings then last for this visit only.
  }
}
