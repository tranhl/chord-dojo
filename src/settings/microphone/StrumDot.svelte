<!-- A dot that flashes each time a strum is heard. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { mic } from '../../common/audio/mic.svelte.ts';

  let dot: HTMLSpanElement;
  $effect(() => {
    if (!mic.strums) return;
    untrack(() => {
      // Restart the flash, even if the last one is still playing.
      dot.classList.remove('flash');
      void dot.offsetWidth;
      dot.classList.add('flash');
    });
  });
</script>

<span class="strum-dot" id="strumDot" title="Flashes when a strum is detected" bind:this={dot}></span>
