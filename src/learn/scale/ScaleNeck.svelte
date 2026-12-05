<!--
  The neck from fret `from` to `to`, six strings, the high e on top as the player looks down
  at it. `dots` puts notes on it (see NeckDot); `hand` shades the frets under the hand;
  `fingers` names the finger for each fret, under the neck; `bands` labels stretches of frets
  above it, in up to two lanes (the boxes).
-->
<script lang="ts">
  import { INLAYS, STRING_NAMES } from './scale.ts';
  import type { NeckBand, NeckDot } from './scale-neck.types.ts';

  interface Props {
    from: number;
    to: number;
    dots: NeckDot[];
    label: string;
    hand?: { lo: number; hi: number } | null;
    fingers?: Record<number, string> | null;
    bands?: NeckBand[];
    id?: string;
  }

  let { from, to, dots, label, hand = null, fingers = null, bands = [], id }: Props = $props();

  const frets = $derived(Array.from({ length: to - from + 1 }, (_, i) => from + i));
  const at = $derived(new Map(dots.map((dot) => [`${dot.string}:${dot.fret}`, dot])));
  const STRINGS = [5, 4, 3, 2, 1, 0];
  // Every item sits in a row of its own: bands in rows 1 and 2, the fret numbers in 3, the strings 4 to 9, the fingers 10.
  const inHand = (fret: number) => hand !== null && fret >= hand.lo && fret <= hand.hi;
</script>

<div class="neck-wrap">
  <div class="neck" {id} role="img" aria-label={label} style:--frets={frets.length}>
    {#each bands as band (band.label)}
      <span
        class="neck-band {band.kind}"
        style:grid-row={band.lane}
        style:grid-column="{band.lo - from + 2} / {band.hi - from + 3}">{band.label}</span
      >
    {/each}
    <span class="neck-corner" style:grid-row={3}></span>
    {#each frets as fret (fret)}<span class="neck-no" class:inlay={INLAYS.includes(fret)} style:grid-row={3}>{fret}</span>{/each}
    {#each STRINGS as string, i (string)}
      <span class="neck-name" style:grid-row={4 + i}>{STRING_NAMES[string]}</span>
      {#each frets as fret (fret)}
        {@const dot = at.get(`${string}:${fret}`)}
        <span class="neck-cell" class:nut={fret === 0} class:hand={inHand(fret)} style:grid-row={4 + i}>
          {#if dot}<span class="neck-dot {dot.kind}" class:ring={dot.ring}>{dot.label}</span>{/if}
        </span>
      {/each}
    {/each}
    {#if fingers}
      <span style:grid-row={10}></span>
      {#each frets as fret (fret)}<span class="neck-finger" class:reach={fingers[fret] === 'reach'} style:grid-row={10}>{fingers[fret] ?? ''}</span>{/each}
    {/if}
  </div>
</div>
