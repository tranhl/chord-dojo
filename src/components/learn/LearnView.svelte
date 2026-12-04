<!-- The Learn view: the path, or the lesson open on it. -->
<script>
  import { BASICS } from '../../state/basics.svelte.js';
  import { navigation } from '../../state/navigation.svelte.js';
  import { TWO_STRINGS } from '../../state/two-strings.svelte.js';
  import BasicsLesson from './BasicsLesson.svelte';
  import LearnPath from './LearnPath.svelte';
  import TwoStringsLesson from './TwoStringsLesson.svelte';
</script>

<main class="learn-view" id="learnView" aria-label="Learn" hidden={navigation.view !== 'learn'}>
  {#if navigation.lesson === BASICS}
    <BasicsLesson />
  {:else if navigation.lesson === TWO_STRINGS}
    <TwoStringsLesson />
  {:else}
    <LearnPath />
  {/if}
</main>
