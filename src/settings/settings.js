import { CHORD_MAP } from '../common/chords/chords.js';
import { STRICTNESS, TONES } from '../common/audio/chroma.js';
import { BUZZ_SENSITIVITY, BASELINE_MAX_SAMPLES } from '../common/audio/buzz.js';
import { BPM_MAX, BPM_MIN, BPM_STEP, CUSTOM, GRIDS, MAX_BARS, PATTERNS, PROGRESSIONS, currentPattern, maxBpm } from '../rhythm/rhythm.js';
import { storageKey } from '../common/storage.js';
import { PRESETS } from '../trainer/setup/presets.js';

const STORAGE_KEY = storageKey('settings:v1');

export const TIME_MIN = 1;
export const TIME_MAX = 10;
export const TIME_STEP = 0.5;
export const RUN_OPTIONS = [8, 16, 24, 32, 0]; // chords per run; 0 = endless
export const MODES = ['challenge', 'practice'];
export const ORDERS = ['random', 'sequential']; // practice mode always uses spaced repetition
export const A4_MIN = 430; // tuner reference pitch, Hz
export const A4_MAX = 450;

export const DEFAULTS = Object.freeze({
  mode: 'challenge',
  timeLimit: 3, // seconds to play each chord (practice mode: the target)
  runLength: 16,
  showChart: true,
  showNext: true,
  order: 'random',
  countIn: true, // 3-second countdown before the first chord
  volume: 0.6, // sound cues
  pool: PRESETS[0].chords,
  gateDb: -50,
  strictness: 'normal',
  tone: 'clean', // the guitar's sound: 'clean' | 'distorted'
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
export function clampBpm(value, max = BPM_MAX) {
  return Math.min(max, Math.max(BPM_MIN, Math.round(value / BPM_STEP) * BPM_STEP));
}

export function clampTime(value) {
  return Math.min(TIME_MAX, Math.max(TIME_MIN, Math.round(value / TIME_STEP) * TIME_STEP));
}

function sanitize(raw) {
  const s = { ...DEFAULTS, ...raw };
  const pattern = s.pattern === CUSTOM || PATTERNS.some((p) => p.id === s.pattern) ? s.pattern : DEFAULTS.pattern;
  const customPattern = sanitizePattern(s.customPattern);
  return {
    mode: MODES.includes(s.mode) ? s.mode : DEFAULTS.mode,
    timeLimit: Number.isFinite(s.timeLimit) ? clampTime(s.timeLimit) : DEFAULTS.timeLimit,
    runLength: RUN_OPTIONS.includes(s.runLength) ? s.runLength : DEFAULTS.runLength,
    showChart: Boolean(s.showChart),
    showNext: Boolean(s.showNext),
    order: ORDERS.includes(s.order) ? s.order : DEFAULTS.order,
    countIn: Boolean(s.countIn),
    volume: Number.isFinite(s.volume) ? Math.min(1, Math.max(0, s.volume)) : DEFAULTS.volume,
    pool: Array.isArray(s.pool) ? [...new Set(s.pool.filter((id) => CHORD_MAP.has(id)))] : [...DEFAULTS.pool],
    gateDb: Number.isFinite(s.gateDb) ? Math.min(-20, Math.max(-80, s.gateDb)) : DEFAULTS.gateDb,
    strictness: s.strictness in STRICTNESS ? s.strictness : DEFAULTS.strictness,
    tone: s.tone in TONES ? s.tone : DEFAULTS.tone,
    micDeviceId: typeof s.micDeviceId === 'string' ? s.micDeviceId : null,
    // Settings saved before the intro existed mean the app has been used already.
    introDone: typeof raw.introDone === 'boolean' ? raw.introDone : Object.keys(raw).length > 0,
    buzzSensitivity: s.buzzSensitivity in BUZZ_SENSITIVITY ? s.buzzSensitivity : DEFAULTS.buzzSensitivity,
    buzzBaseline: Array.isArray(s.buzzBaseline)
      ? s.buzzBaseline.filter(Number.isFinite).slice(-BASELINE_MAX_SAMPLES)
      : [],
    a4: Number.isFinite(s.a4) ? Math.min(A4_MAX, Math.max(A4_MIN, Math.round(s.a4))) : DEFAULTS.a4,
    progression:
      s.progression === CUSTOM || PROGRESSIONS.some((p) => p.id === s.progression) ? s.progression : DEFAULTS.progression,
    pattern,
    customProgression: sanitizeProgression(s.customProgression),
    customPattern,
    bpm: Number.isFinite(s.bpm) ? clampBpm(s.bpm, maxBpm(currentPattern({ pattern, customPattern }))) : DEFAULTS.bpm,
    repeats: REPEAT_OPTIONS.includes(s.repeats) ? s.repeats : DEFAULTS.repeats,
  };
}

function sanitizeProgression(chords) {
  if (!Array.isArray(chords)) return null;
  const valid = chords.filter((id) => CHORD_MAP.has(id)).slice(0, MAX_BARS);
  return valid.length ? valid : null;
}

function sanitizePattern(slots) {
  if (!Array.isArray(slots) || !GRIDS.includes(slots.length)) return null;
  return slots.map((dir) => (dir === 'D' || dir === 'U' ? dir : null));
}

export function loadSettings() {
  try {
    return sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}'));
  } catch {
    return sanitize({});
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable (private mode, quota); settings then last for this visit only.
  }
}
