/** A judged chord, in words: "✓ G · 1.2 s", "✗ C: low E string missing". */
import { describeNotes, describeStrings } from '../../common/audio/chroma.ts';
import { chordLabel, chordOf } from '../../common/chords/chords.ts';
import { formatSeconds } from '../../common/format.ts';
import { CONFIDENT_MATCH, heardChord } from '../live.svelte.ts';
import type { Verdict } from '../attempt.types.ts';

export function verdictText(verdict: Verdict): string {
  const name = chordLabel(chordOf(verdict.chordId));
  if (verdict.result === 'correct') return `✓ ${name} · ${formatSeconds(verdict.time)}`;
  if (verdict.result === 'slow') return `${name}: ${formatSeconds(verdict.time)}, too slow`;
  if (verdict.result === 'silent') return `${name}: nothing heard`;
  if (verdict.result === 'skipped') return `${name}: skipped`;
  if (verdict.result === 'buzz') return `≈ ${name}: buzzing`;
  if (verdict.missing?.length) return `✗ ${name}: ${describeStrings(verdict.missing)} missing`;
  if (verdict.extra?.length) return `✗ ${name}: ${describeStrings(verdict.extra)} should be muted`;
  if (verdict.stray?.length) return `✗ ${name}: ${describeNotes(verdict.stray)}`;
  const best = heardChord(verdict.ranked);
  const heard = best && best.score >= CONFIDENT_MATCH ? chordLabel(chordOf(best.id)) : 'unclear';
  return `✗ ${name} (heard ${heard})`;
}
