<!--
  A chord chart of the E shape with the index finger at `fret` (0: the open E, fingered 2 3 4).
  The root's dots are yellow; above fret 1 the index finger lies across every string as a bar,
  with the fret named above, where the open strings' circles would be. With `notes`, each string
  is labelled with the note it plays rather than its name, the root's in yellow.
-->
<script lang="ts">
  import { E_SHAPE, eShape, ROOT_STRINGS, shapeNoteNames } from './barre.ts';
  import { STRING_NAMES } from '../../../common/chords/chords.ts';

  interface Props {
    fret: number;
    label: string;
    notes?: boolean;
  }

  let { fret, label, notes = false }: Props = $props();

  const GAP = 20; // between strings
  const ROW = 26; // a fret
  const TOP = 22;
  const ROWS = 4;
  const SIDE = 14;
  const x = (string: number) => SIDE + string * GAP;
  const bottom = TOP + ROWS * ROW;
  const width = 5 * GAP + 2 * SIDE;

  const shape = $derived(eShape(fret));
  const names = $derived(notes ? shapeNoteNames(fret) : STRING_NAMES);
  const base = $derived(Math.max(1, fret)); // the chart's top fret
  const y = (at: number) => TOP + (at - base + 0.5) * ROW;
  // A dot on every fretted string, but under the bar only the ends: the root on the low E, and the high e.
  const dots = $derived(
    shape.frets.flatMap((at, s) =>
      at > 0 && (E_SHAPE[s] > 0 || s === 0 || s === 5) ? [{ s, at, finger: shape.fingers[s], root: ROOT_STRINGS.includes(s) }] : [],
    ),
  );
</script>

<svg class="shape-chart" viewBox="0 0 {width} {bottom + 18}" role="img" aria-label={label}>
  {#each { length: ROWS + 1 } as _, i (i)}
    <line class={i === 0 && base === 1 ? 'sc-nut' : 'sc-fret'} x1={x(0) - (i === 0 ? 1 : 0)} y1={TOP + i * ROW} x2={x(5) + (i === 0 ? 1 : 0)} y2={TOP + i * ROW} />
  {/each}
  {#if base > 1}
    <text class="sc-base" x={(x(0) + x(5)) / 2} y={TOP - 11}>fret {base}</text>
  {/if}
  {#each names as name, s (s)}
    <line class="sc-string" x1={x(s)} y1={TOP} x2={x(s)} y2={bottom} />
    <text class="sc-name" class:note={notes} class:root={notes && ROOT_STRINGS.includes(s)} x={x(s)} y={bottom + 11}>{name}</text>
    {#if shape.frets[s] === 0}
      <circle class="sc-open" class:root={ROOT_STRINGS.includes(s)} cx={x(s)} cy={TOP - 11} r="5" />
    {/if}
  {/each}
  {#if fret > 0}
    <rect class="sc-bar" x={x(0)} y={y(fret) - 6} width={x(5) - x(0)} height="12" />
  {/if}
  {#each dots as dot (dot.s)}
    <circle class="sc-dot" class:root={dot.root} cx={x(dot.s)} cy={y(dot.at)} r="8.5" />
    <text class="sc-finger" x={x(dot.s)} y={y(dot.at)}>{dot.finger}</text>
  {/each}
</svg>
