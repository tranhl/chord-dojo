/** The Rhythm view's words: what went wrong in a bar, and which way the timing leaned. */
import { describeStrings } from '../common/audio/chroma.ts';
import { CHORD_MAP, PITCH_NAMES } from '../common/chords/chords.ts';
import { BEATS_PER_BAR } from './rhythm.ts';
import type { BarVerdict, Slot, Stroke } from './rhythm.types.ts';
import type { SlotCount, StatText } from './text.types.ts';

const BETWEEN: Record<number, string[]> = { 2: ['&'], 4: ['e', '&', 'a'] }; // what's counted between the beats, in eighths and sixteenths
const SPOKEN: Record<string, string> = { '&': 'and' };

/**
 * A bar's count, slot by slot, for a pattern of `size` slots: 1 & 2 & … or 1 e & a 2 e & a ….
 */
export function counts(size: number): SlotCount[] {
  const perBeat = size / BEATS_PER_BAR;
  return Array.from({ length: size }, (_, i) => {
    const beat = String(Math.floor(i / perBeat) + 1);
    const count = i % perBeat ? BETWEEN[perBeat][(i % perBeat) - 1] : beat;
    return { count, beat: count === beat, spoken: count === beat ? beat : `${beat} ${SPOKEN[count] ?? count}` };
  });
}

export const ARROWS: Record<Stroke, string> = { D: '↓', U: '↑' };
export const DIRECTIONS: Record<Stroke, string> = { D: 'down', U: 'up' };

/** A time offset in ms, without its sign. */
export const ms = (seconds: number): string => `${Math.round(Math.abs(seconds) * 1000)} ms`;

/** A slot's name for screen readers: "2 and: up". @param count one of counts() */
export const slotLabel = (count: SlotCount, dir: Slot): string => `${count.spoken}: ${dir ? DIRECTIONS[dir] : 'rest'}`;

/** What went wrong in a bar, in words. */
export function barText({ result, detail }: BarVerdict): string {
  switch (result) {
    case 'clean':
      return 'Clean';
    case 'missing':
      return `${describeStrings(detail)} not sounding`;
    case 'extra':
      return `Mute ${describeStrings(detail)}`;
    case 'stray':
      return `Stray ${detail.map((pc) => PITCH_NAMES[pc]).join(', ')} ringing`;
    case 'wrong':
      return detail ? `Sounded like ${CHORD_MAP.get(detail)?.name ?? 'another chord'}` : 'Not the chord';
    default:
      return 'Not heard';
  }
}

/** Which way the timing leaned, for the results. */
export function leanText(lean: number | null): StatText {
  if (lean === null) return { value: '–', label: 'feel' };
  const value = `${lean < 0 ? '−' : '+'}${ms(lean)}`;
  if (Math.abs(lean) < 0.01) return { value, label: 'right on the beat' };
  return { value, label: lean < 0 ? 'ahead of the beat' : 'behind the beat' };
}
