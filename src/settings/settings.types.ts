import type { BarreSelection } from '../common/chords/barre.types.ts';
import type { BuzzSensitivity } from '../common/audio/buzz.types.ts';
import type { StrictnessName, ToneName } from '../common/audio/chroma.types.ts';
import type { ResponseName } from '../common/audio/response.types.ts';
import type { Slot } from '../rhythm/rhythm.types.ts';

/** Challenge: each chord against the clock. Practice: no clock, chords missed come back sooner. */
export type Mode = 'challenge' | 'practice';

/** The order in Challenge (Practice always uses spaced repetition). */
export type Order = 'random' | 'sequential';

/** The cards beside the stage that fold away: the open chords and the barre chords. */
export type SidePanel = 'chords' | 'barre';

/** The player's settings, as saved in this browser. */
export interface Settings {
  mode: Mode;
  /** Seconds to play each chord (in Practice, the target). */
  timeLimit: number;
  /** Chords per run; 0 = endless. */
  runLength: number;
  showChart: boolean;
  showNext: boolean;
  order: Order;
  /** The sound cues' volume, 0–1. */
  volume: number;
  /** The open chords to practise (ids). */
  pool: string[];
  /** The barre chords to practise beside them (see the Barre card). */
  barre: BarreSelection;
  /** The side panels folded away to their headings. */
  collapsed: SidePanel[];
  gateDb: number;
  strictness: StrictnessName;
  /** How quickly the Chords view's live feedback follows the sound. */
  response: ResponseName;
  /** The guitar's sound. */
  tone: ToneName;
  micDeviceId: string | null;
  buzzSensitivity: BuzzSensitivity;
  /** Buzz levels of recent chords played right, to learn the player's clean sound. */
  buzzBaseline: number[];
  /** The tuner's reference pitch, Hz. */
  a4: number;
  /** The first-visit intro was seen (or skipped). */
  introDone: boolean;
  /** Rhythm: a preset progression's id, or 'custom'. */
  progression: string;
  /** Rhythm: a preset pattern's id, or 'custom'. */
  pattern: string;
  /** The player's own progression: chord ids, one a bar. */
  customProgression: string[] | null;
  /** The player's own pattern: 8 or 16 slots. */
  customPattern: Slot[] | null;
  bpm: number;
  /** Times through the progression. */
  repeats: number;
}
