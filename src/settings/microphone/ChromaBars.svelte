<!-- A bar per note, showing how much of each the microphone hears; the notes of the chord on screen are highlighted. -->
<script>
  import { CHORD_MAP, PITCH_NAMES } from '../../common/chords/chords.js';
  import { live } from '../../trainer/live.svelte.js';
  import { trainer } from '../../trainer/trainer.svelte.js';

  const tones = $derived(new Set(trainer.chordId ? CHORD_MAP.get(trainer.chordId).notes.map((midi) => midi % 12) : []));
  const heights = $derived.by(() => {
    const bars = live.bars;
    if (bars === undefined) return []; // not listened yet
    const max = bars ? Math.max(...bars) : 0;
    return PITCH_NAMES.map((_, i) => (max ? (bars[i] / max).toFixed(3) : '0'));
  });
</script>

<div class="chroma" id="chromaBars" aria-hidden="true">
  {#each PITCH_NAMES as name, pc (pc)}
    <div class="chroma-col" class:tone={tones.has(pc)}>
      <div class="chroma-bar" style:--h={heights[pc]}><span></span></div><span class="chroma-label">{name}</span>
    </div>
  {/each}
</div>
