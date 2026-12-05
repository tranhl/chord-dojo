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
</main>
