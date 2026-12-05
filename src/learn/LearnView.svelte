<!-- The Learn view: the path, or the lesson open on it. -->
<script lang="ts">
  import { BASICS } from './lessons/basics/basics.svelte.ts';
  import { navigation } from '../app/navigation.svelte.ts';
  import { TWO_STRINGS } from './lessons/two-strings/two-strings.svelte.ts';
  import BasicsLesson from './lessons/basics/BasicsLesson.svelte';
  import LearnPath from './path/LearnPath.svelte';
  import TwoShapesLesson from './lessons/two-shapes/TwoShapesLesson.svelte';
  import { TWO_SHAPES } from './lessons/two-shapes/two-shapes.svelte.ts';
  import TwoStringsLesson from './lessons/two-strings/TwoStringsLesson.svelte';
</script>

<main class="learn-view" id="learnView" aria-label="Learn" hidden={navigation.view !== 'learn'}>
  {#if navigation.lesson === BASICS}
    <BasicsLesson />
  {:else if navigation.lesson === TWO_STRINGS}
    <TwoStringsLesson />
  {:else if navigation.lesson === TWO_SHAPES}
    <TwoShapesLesson />
  {:else}
    <LearnPath />
  {/if}
</main>
