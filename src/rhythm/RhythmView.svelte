<!--
  The Rhythm view: pick a progression, a strumming pattern and a tempo, then play along with
  the metronome. Every strum is timed against its slot, and every bar's chord is checked.
-->
<script lang="ts">
  import { navigation } from '../app/navigation.svelte.ts';
  import RhythmBuild from './RhythmBuild.svelte';
  import RhythmControls from './RhythmControls.svelte';
  import RhythmStage from './RhythmStage.svelte';
</script>

<main class="rhythm-view" id="rhythmView" aria-label="Rhythm" hidden={navigation.view !== 'rhythm'}>
  <RhythmStage />
  <RhythmControls />
  <RhythmBuild />
  <p class="hint rhythm-hint">
    One bar of clicks counts you in; then play one chord a bar, strumming where the arrows are. Every strum is timed
    against the beat, and every bar's chord is checked string by string. The app hears when you strum, not which
    way, so the arrows are a guide. Headphones keep the click out of the mic, but it is safe through speakers too.
  </p>
</main>
