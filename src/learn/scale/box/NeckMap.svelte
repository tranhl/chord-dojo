<!--
  Lesson 4's map: the major scale from the open strings to fret 15, with the five boxes named
  above it, in a key picked from four. Pick a box to see which notes it takes.
-->
<script lang="ts">
  import { BOX_NUMBERS, boxIn, degreeOf, KEYS, midiAt, OPEN, spanOf } from '../scale.ts';
  import ScaleNeck from '../ScaleNeck.svelte';
  import Segmented from '../../../common/Segmented.svelte';
  import type { BoxNumber } from '../scale.types.ts';
  import type { NeckBand, NeckDot } from '../scale-neck.types.ts';

  /** The boxes the player knows already, shown filled. */
  let { known }: { known: BoxNumber[] } = $props();

  const TOP = 15;
  const MAP_KEYS = ['F', 'G', 'A', 'C'].map((name) => KEYS.find((key) => key.name === name) ?? KEYS[0]);
  let show = $state<BoxNumber | 0>(0); // 0: all
  let keyName = $state('G');

  const key = $derived(MAP_KEYS.find((k) => k.name === keyName) ?? MAP_KEYS[1]);
  /** Each box in the key, an octave down when it would run past TOP. */
  const boxes = $derived(
    BOX_NUMBERS.map((number) => {
      const box = boxIn(number, key);
      return spanOf(box).hi > TOP ? { ...box, index: box.index - 12, frets: box.frets.map((frets) => frets.map((fret) => fret - 12)) } : box;
    }),
  );
  const bands = $derived.by(() => {
    // Two lanes: each box in the first one it doesn't overlap (neighbours share a fret or two).
    const ends = [-1, -1];
    return [...boxes]
      .sort((a, b) => spanOf(a).lo - spanOf(b).lo)
      .map((box): NeckBand => {
        const { lo, hi } = spanOf(box);
        const lane = lo > ends[0] ? 1 : 2;
        ends[lane - 1] = hi;
        const kind = show === box.number ? 'on' : known.includes(box.number) ? 'known' : 'later';
        return { label: `Box ${box.number}${known.includes(box.number) ? '' : ' · new'}`, lo: Math.max(lo, 0), hi, lane, kind };
      });
  });
  const dots = $derived(
    OPEN.flatMap((_, string) =>
      Array.from({ length: TOP + 1 }, (_, fret): NeckDot | null => {
        const degree = degreeOf(midiAt({ string, fret }), key);
        if (!degree) return null;
        const lit = show === 0 || boxes[show - 1].frets[string].includes(fret);
        return { string, fret, label: String(degree), kind: !lit ? 'dim' : degree === 1 ? 'root' : 'note' };
      }).filter((dot) => dot !== null),
    ),
  );
  const CAPTION: Record<number, string> = {
    0: 'Every note of the scale, from the open strings to fret 15. Pick a box to see which notes it takes.',
    1: 'Box 1: lesson 2. Its top two frets are box 2’s bottom two.',
    2: 'Box 2: lesson 3. It shares frets with box 1 below it and box 3 above.',
    3: 'Box 3: like box 1, every note is under a finger, no stretches.',
    4: 'Box 4: your pinky stretches up a fret on the B string.',
    5: 'Box 5. Past it, box 1 comes round again twelve frets up: the neck repeats every 12 frets.',
  };
  const showOptions = [{ value: 0, label: 'All' }, ...BOX_NUMBERS.map((n) => ({ value: n, label: `Box ${n}` }))];
  const keyOptions = MAP_KEYS.map((k) => ({ value: k.name, label: k.name }));
</script>

<div class="play-row">
  <span class="field-label">Show</span>
  <Segmented id="mapShow" aria-label="Show" options={showOptions} value={show} onpick={(value) => (show = value as BoxNumber | 0)} />
  <span class="spacer"></span>
  <span class="field-label">Key</span>
  <Segmented id="mapKey" aria-label="Key" options={keyOptions} value={keyName} onpick={(name) => (keyName = name)} />
</div>
<ScaleNeck
  from={0}
  to={TOP}
  {dots}
  {bands}
  id="neckMap"
  label="{key.name} major on the neck, frets 0 to {TOP}, with the five boxes: {boxes
    .map((box) => `box ${box.number}, frets ${spanOf(box).lo} to ${spanOf(box).hi}`)
    .join(', ')}"
/>
<p class="key-note" id="mapCaption">{CAPTION[show]}</p>
