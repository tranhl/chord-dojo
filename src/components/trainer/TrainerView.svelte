<!-- The Chords view: play each chord as it comes up, against the clock or at your own pace. -->
<script>
  import { navigation } from '../../state/navigation.svelte.js';
  import ChordOrder from './ChordOrder.svelte';
  import ChordPool from './ChordPool.svelte';
  import HistoryCard from './HistoryCard.svelte';
  import RunOptions from './RunOptions.svelte';
  import ScoreCard from './ScoreCard.svelte';
  import Stage from './Stage.svelte';
</script>

<main class="layout" id="trainerView" aria-label="Chords" hidden={navigation.view !== 'trainer'}>
  <div class="main-col">
    <Stage />
    <RunOptions />
    <ScoreCard />
    <HistoryCard />
  </div>

  <aside class="side-col">
    <ChordPool />
    <ChordOrder />
  </aside>
</main>
