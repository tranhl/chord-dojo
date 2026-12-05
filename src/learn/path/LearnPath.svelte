<!-- The Learn path: barre chords, lesson by lesson. The first lesson not yet done stands out. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { BASICS } from '../lessons/basics/basics.svelte.ts';
  import { findIt, FIND_IT } from '../lessons/find-it/find-it.svelte.ts';
  import { LESSON_SHAPES } from '../lessons/two-shapes/two-shapes.ts';
  import { progress } from '../learn.svelte.ts';
  import { RUN_LENGTH } from '../lessons/find-it/find-it.ts';
  import { twoShapes, TWO_SHAPES } from '../lessons/two-shapes/two-shapes.svelte.ts';
  import { twoStrings, TWO_STRINGS } from '../lessons/two-strings/two-strings.svelte.ts';
  import { TARGETS } from '../lessons/two-strings/two-strings.ts';
  import Check from '../../common/Check.svelte';
  import type { LessonId } from '../learn.types.ts';
  import type { PathLesson } from './path.types.ts';

  const done = $derived(progress.isDone(BASICS));
  const ORDER: LessonId[] = [BASICS, TWO_STRINGS, TWO_SHAPES, FIND_IT];
  const next = $derived(ORDER.find((id) => !progress.isDone(id)));

  /** Lessons 1 on. */
  const lessons: PathLesson[] = $derived([
    {
      id: TWO_STRINGS,
      key: 'twoStrings',
      title: 'Notes on two strings',
      text: "Every barre chord's root sits on the low E or A string. Learn the notes there, up to the 12th fret.",
      share: twoStrings.solid / TARGETS.length,
      meta: `${twoStrings.solid} of ${TARGETS.length} notes solid`,
      started: Object.values(twoStrings.stats).some((stat) => stat.seen > 0),
    },
    {
      id: TWO_SHAPES,
      key: 'twoShapes',
      title: 'The two shapes',
      text: 'The E and A shapes, each as a major, minor, 7 and m7 chord. Move a finger or two to go from one to the next.',
      share: twoShapes.played.length / LESSON_SHAPES.length,
      meta: `${twoShapes.played.length} of ${LESSON_SHAPES.length} shapes played`,
      started: twoShapes.played.length > 0,
    },
    {
      id: FIND_IT,
      key: 'findIt',
      title: 'Find it',
      text: "A chord comes up, with no chart. Play it anywhere on the neck. Hints come one at a time if you're stuck.",
      share: (findIt.best?.found ?? 0) / RUN_LENGTH,
      meta: findIt.best ? `Best run: ${findIt.best.found} of ${findIt.best.asked}` : `${RUN_LENGTH} chords a run, timed`,
      started: findIt.best !== null,
    },
  ]);

  onMount(() => scrollTo(0, 0)); // back from a lesson, start at the top
</script>

<div class="learn-head">
  <span class="kicker">Learn · Path</span>
  <h1 class="learn-title">Barre chords</h1>
  <p class="learn-lede">
    Two shapes, and the notes on two strings, give you every major, minor, 7 and m7 chord on the neck. Learn the parts, then put them together.
  </p>
</div>

<section class="start-here" class:featured={!done} id="startHere" aria-labelledby="startHereTitle">
  <span class="step-no" class:done aria-hidden="true">0</span>
  <div class="start-text">
    <h2 id="startHereTitle">Start here: how barre chords work</h2>
    <p>What a barre does, why sliding a shape up the neck renames the chord, and what the root is. With your guitar, about 5 minutes.</p>
  </div>
  <div class="slide-chips" aria-hidden="true">
    <span>E</span>→<span>F</span>→<span>F♯</span>→<span class="on">G</span>
  </div>
  {#if done}
    <span class="lesson-status good" id="startHereDone"><Check />Done</span>
    <a class="btn" href="#learn/{BASICS}" id="startHereOpen">Revisit</a>
  {:else}
    <a class="btn primary" href="#learn/{BASICS}" id="startHereOpen">Start</a>
  {/if}
</section>

<ol class="lesson-grid" aria-label="Lessons">
  {#each lessons as lesson, i (lesson.id)}
    {@const finished = progress.isDone(lesson.id)}
    <li class="lesson-card" class:featured={next === lesson.id} id="{lesson.key}Card">
      <div class="lesson-card-top">
        <span class="step-no" class:done={finished} aria-hidden="true">{i + 1}</span>
        {#if finished}
          <span class="lesson-status good"><Check />Done</span>
        {:else if lesson.started}
          <span class="lesson-status now">In progress</span>
        {:else if next === lesson.id}
          <span class="lesson-status now">Up next</span>
        {/if}
      </div>
      <h2>{lesson.title}</h2>
      <p>{lesson.text}</p>
      <div class="lesson-progress" aria-hidden="true"><span style:width="{lesson.share * 100}%"></span></div>
      <span class="lesson-meta" id="{lesson.key}Meta">{lesson.meta}</span>
      <a class="btn lesson-open" class:primary={next === lesson.id} href="#learn/{lesson.id}" id="{lesson.key}Open"
        >{finished ? 'Revisit' : lesson.started ? 'Continue' : 'Start'}</a
      >
    </li>
  {/each}
</ol>
