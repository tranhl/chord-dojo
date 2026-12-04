<!-- A bar per note, showing how much of each the microphone hears; the notes of the chord on screen are highlighted. -->
<script lang="ts">
  import { chordOf, PITCH_NAMES } from '../../common/chords/chords.ts';
  import { live } from '../../trainer/live.svelte.ts';
  import { trainer } from '../../trainer/trainer.svelte.ts';

  const tones = $derived(new Set(trainer.chordId ? chordOf(trainer.chordId).notes.map((midi) => midi % 12) : []));
  const heights = $derived.by(() => {
    const bars = live.bars;
    if (bars === undefined) return []; // not listened yet
    const max = bars ? Math.max(...bars) : 0;
    return PITCH_NAMES.map((_, i) => (bars && max ? (bars[i] / max).toFixed(3) : '0'));
  });
</script>

<div class="chroma" id="chromaBars" aria-hidden="true">
  {#each PITCH_NAMES as name, pc (pc)}
    <div class="chroma-col" class:tone={tones.has(pc)}>
      <div class="chroma-bar" style:--h={heights[pc]}><span></span></div><span class="chroma-label">{name}</span>
    </div>
  {/each}
</div>
