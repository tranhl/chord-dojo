<!-- The Barre chords card: which barre chords to practise, by shape, quality and the frets the barre lies across. -->
<script lang="ts">
  import { BARRE_FRET_MAX, BARRE_FRET_MIN, BARRE_QUALITIES, BARRE_SHAPE_IDS, BARRE_SHAPES } from '../../common/chords/barre.ts';
  import { barreChords, CATEGORIES, STRING_MIDI } from '../../common/chords/chords.ts';
  import { describeStrings } from '../../common/audio/chroma.ts';
  import { setBarre } from './run-setup.ts';
  import { settings } from '../../settings/settings.svelte.ts';
  import SidePanel from './SidePanel.svelte';

  const QUALITY_IDS = CATEGORIES.map((c) => c.id);
  const ROOTS = BARRE_QUALITIES.major.roots;

  /** The list with `item` added (in `order`) or taken out. */
  const toggled = <T,>(list: T[], item: T, order: readonly T[]) => order.filter((x) => (x === item ? !list.includes(x) : list.includes(x)));

  const barre = $derived(settings.barre);
  const count = $derived(barreChords(barre).length);
  const allQualities = $derived(QUALITY_IDS.every((id) => barre.qualities.includes(id)));

  /** "E shape: F to B": the roots at each end of the range, for each shape picked. */
  const span = $derived(
    barre.shapes
      .map((shape) => {
        const root = (fret: number) => ROOTS[(STRING_MIDI[BARRE_SHAPES[shape].rootString] + fret) % 12];
        return `${shape} shape: ${barre.from === barre.to ? root(barre.from) : `${root(barre.from)} to ${root(barre.to)}`}`;
      })
      .join(' · '),
  );
</script>

<SidePanel panel="barre">
  {#snippet head()}
    <h2 id="barreHeading">Barre chords</h2>
    <span class="hint" id="barreCount">{count} selected</span>
  {/snippet}
  <div class="chord-group">
    <div class="group-head"><span class="group-title" id="barreShapesLabel">Shapes</span></div>
    <div class="chips" id="barreShapes" role="group" aria-labelledby="barreShapesLabel">
      {#each BARRE_SHAPE_IDS as shape (shape)}
        <button
          type="button"
          class="chip"
          data-shape={shape}
          aria-pressed={barre.shapes.includes(shape) ? 'true' : 'false'}
          title="Root on {describeStrings([BARRE_SHAPES[shape].rootString])}"
          onclick={() => setBarre({ shapes: toggled(barre.shapes, shape, BARRE_SHAPE_IDS) })}>{shape} shape</button
        >
      {/each}
    </div>
  </div>
  <div class="chord-group">
    <div class="group-head">
      <span class="group-title" id="barreQualitiesLabel">Qualities</span>
      <button type="button" class="link" id="barreQualitiesAll" onclick={() => setBarre({ qualities: allQualities ? [] : [...QUALITY_IDS] })}
        >{allQualities ? 'Clear' : 'All'}</button
      >
    </div>
    <div class="chips" id="barreQualities" role="group" aria-labelledby="barreQualitiesLabel">
      {#each QUALITY_IDS as quality (quality)}
        <button
          type="button"
          class="chip"
          data-quality={quality}
          aria-pressed={barre.qualities.includes(quality) ? 'true' : 'false'}
          onclick={() => setBarre({ qualities: toggled(barre.qualities, quality, QUALITY_IDS) })}>{BARRE_QUALITIES[quality].label}</button
        >
      {/each}
    </div>
  </div>
  <div class="fret-range">
    <div class="row">
      <span class="row-label" id="barreFromLabel">From fret</span>
      <div class="stepper" role="group" aria-labelledby="barreFromLabel">
        <button type="button" class="btn icon" id="barreFromDown" aria-label="Lower first fret" disabled={barre.from <= BARRE_FRET_MIN} onclick={() => setBarre({ from: barre.from - 1 })}
          >−</button
        >
        <output id="barreFrom" aria-labelledby="barreFromLabel">{barre.from}</output>
        <button type="button" class="btn icon" id="barreFromUp" aria-label="Raise first fret" disabled={barre.from >= barre.to} onclick={() => setBarre({ from: barre.from + 1 })}
          >+</button
        >
      </div>
    </div>
    <div class="row">
      <span class="row-label" id="barreToLabel">To fret</span>
      <div class="stepper" role="group" aria-labelledby="barreToLabel">
        <button type="button" class="btn icon" id="barreToDown" aria-label="Lower last fret" disabled={barre.to <= barre.from} onclick={() => setBarre({ to: barre.to - 1 })}
          >−</button
        >
        <output id="barreTo" aria-labelledby="barreToLabel">{barre.to}</output>
        <button type="button" class="btn icon" id="barreToUp" aria-label="Raise last fret" disabled={barre.to >= BARRE_FRET_MAX} onclick={() => setBarre({ to: barre.to + 1 })}
          >+</button
        >
      </div>
    </div>
  </div>
  <p class="hint" id="barreHint">
    {barre.shapes.length ? span : 'Pick a shape to add barre chords: the E shape has its root on the low E string, the A shape on the A string.'}
  </p>
</SidePanel>
