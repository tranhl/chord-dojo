<!-- The Learn view: the path, or the lesson open on it. -->
<script>
  import { BASICS } from '../../state/basics.svelte.js';
  import { navigation } from '../../state/navigation.svelte.js';
  import BasicsLesson from './BasicsLesson.svelte';
  import LearnPath from './LearnPath.svelte';
</script>

<main class="learn-view" id="learnView" aria-label="Learn" hidden={navigation.view !== 'learn'}>
  {#if navigation.lesson === BASICS}
    <BasicsLesson />
  {:else}
    <LearnPath />
  {/if}
</main>
