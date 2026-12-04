<!-- The Chords view: play each chord as it comes up, against the clock or at your own pace. -->
<script lang="ts">
  import { navigation } from '../app/navigation.svelte.ts';
  import BarrePool from './setup/BarrePool.svelte';
  import ChordOrder from './setup/ChordOrder.svelte';
  import ChordPool from './setup/ChordPool.svelte';
  import HistoryCard from './history/HistoryCard.svelte';
  import RunOptions from './setup/RunOptions.svelte';
  import ScoreCard from './score/ScoreCard.svelte';
  import Stage from './stage/Stage.svelte';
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
    <BarrePool />
    <ChordOrder />
  </aside>
</main>
