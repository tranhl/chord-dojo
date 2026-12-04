<!--
  A chord chart of the E shape with the index finger at `fret` (0: the open E, fingered 2 3 4).
  The root's dots are yellow; above fret 1 the index finger lies across every string as a bar,
  with the fret named at the left.
-->
<script>
  import { E_SHAPE, eShape, ROOT_STRINGS } from '../../lib/barre.js';
  import { STRING_NAMES } from '../../lib/chords.js';

  let { fret, size = 'large', label } = $props();

  const GAP = 20; // between strings
  const ROW = 26; // a fret
  const TOP = 22;
  const ROWS = 4;
  const left = $derived(size === 'large' ? 40 : 14); // room for the fret number
  const x = (string) => left + string * GAP;
  const bottom = TOP + ROWS * ROW;
  const width = $derived(left + 5 * GAP + 14);

  const shape = $derived(eShape(fret));
  const base = $derived(Math.max(1, fret)); // the chart's top fret
  const y = (at) => TOP + (at - base + 0.5) * ROW;
  // A dot on every fretted string, but under the bar only the ends: the root on the low E, and the high e.
  const dots = $derived(
    shape.frets.flatMap((at, s) =>
      at > 0 && (E_SHAPE[s] > 0 || s === 0 || s === 5) ? [{ s, at, finger: shape.fingers[s], root: ROOT_STRINGS.includes(s) }] : [],
    ),
  );
</script>

<svg class="shape-chart {size}" viewBox="0 0 {width} {bottom + 18}" role="img" aria-label={label}>
  {#each { length: ROWS + 1 } as _, i (i)}
    <line class={i === 0 && base === 1 ? 'sc-nut' : 'sc-fret'} x1={x(0) - (i === 0 ? 1 : 0)} y1={TOP + i * ROW} x2={x(5) + (i === 0 ? 1 : 0)} y2={TOP + i * ROW} />
  {/each}
  {#if base > 1}
    <text class="sc-base" x={left - 20} y={y(base)}>{base}fr</text>
  {/if}
  {#each STRING_NAMES as name, s (s)}
    <line class="sc-string" x1={x(s)} y1={TOP} x2={x(s)} y2={bottom} />
    <text class="sc-name" x={x(s)} y={bottom + 11}>{name}</text>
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
