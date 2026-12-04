/** The Rhythm view's words: what went wrong in a bar, and which way the timing leaned. */
import { describeStrings } from '../../lib/chroma.js';
import { CHORD_MAP, PITCH_NAMES } from '../../lib/chords.js';

export const COUNTS = ['1', '&', '2', '&', '3', '&', '4', '&'];
export const ARROWS = { D: '↓', U: '↑' };
export const DIRECTIONS = { D: 'down', U: 'up' };

/** A time offset in ms, without its sign. */
export const ms = (seconds) => `${Math.round(Math.abs(seconds) * 1000)} ms`;

/** A slot's name for screen readers: "and: up". */
export const slotLabel = (i, dir) => `${COUNTS[i] === '&' ? 'and' : COUNTS[i]}: ${DIRECTIONS[dir] ?? 'rest'}`;

/** What went wrong in a bar, in words. */
export function barText({ result, detail }) {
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

/** Which way the timing leaned: { value, label } for the results. */
export function leanText(lean) {
  if (lean === null) return { value: '–', label: 'feel' };
  const value = `${lean < 0 ? '−' : '+'}${ms(lean)}`;
  if (Math.abs(lean) < 0.01) return { value, label: 'right on the beat' };
  return { value, label: lean < 0 ? 'ahead of the beat' : 'behind the beat' };
}
