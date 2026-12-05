<!-- The Learn view: a path, or the lesson open on it. -->
<script lang="ts">
  import { navigation } from '../app/navigation.svelte.ts';
  import AnyKeyLesson from './scale/any-key/AnyKeyLesson.svelte';
  import BasicsLesson from './lessons/basics/BasicsLesson.svelte';
  import BoxLesson from './scale/box/BoxLesson.svelte';
  import ClimbLesson from './scale/climb/ClimbLesson.svelte';
  import FindItLesson from './lessons/find-it/FindItLesson.svelte';
  import LearnPath from './path/LearnPath.svelte';
  import ScaleBasicsLesson from './scale/basics/ScaleBasicsLesson.svelte';
  import ScaleHandLesson from './scale/hand/ScaleHandLesson.svelte';
  import ScalePath from './path/ScalePath.svelte';
  import TwoShapesLesson from './lessons/two-shapes/TwoShapesLesson.svelte';
  import TwoStringsLesson from './lessons/two-strings/TwoStringsLesson.svelte';
  import type { Component } from 'svelte';
  import type { LessonId } from './learn.types.ts';

  const PAGES: Record<LessonId, Component> = {
    'barre-basics': BasicsLesson,
    'two-strings': TwoStringsLesson,
    'two-shapes': TwoShapesLesson,
    'find-it': FindItLesson,
    'scale-basics': ScaleBasicsLesson,
    'scale-hand': ScaleHandLesson,
    'scale-box-1': BoxLesson,
    'scale-box-2': BoxLesson,
    'scale-boxes-3-5': BoxLesson,
    'scale-climb': ClimbLesson,
    'scale-any-key': AnyKeyLesson,
  };
  const Page = $derived(navigation.lesson ? PAGES[navigation.lesson] : null);
</script>

<main class="learn-view" id="learnView" aria-label="Learn" hidden={navigation.view !== 'learn'}>
  {#key navigation.lesson}
    {#if Page}
      <Page />
    {:else if navigation.path === 'major-scale'}
      <ScalePath />
    {:else}
      <LearnPath />
    {/if}
  {/key}
</main>
