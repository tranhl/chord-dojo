<!-- The Learn path: barre chords, lesson by lesson. Lesson 0 is here; the rest are to come. -->
<script>
  import { onMount } from 'svelte';
  import { BASICS } from '../../state/basics.svelte.js';
  import { progress } from '../../state/learn.svelte.js';
  import Check from './Check.svelte';

  const LATER = [
    { title: 'Notes on two strings', text: "Every barre chord's root sits on the low E or A string. Learn the notes there, up to the 12th fret.", meta: '24 notes, timed' },
    { title: 'The two shapes', text: 'The E and A shapes. Minor, 7 and m7 each move one finger, and the chart shows which note it holds.', meta: '8 shapes: E and A × major, minor, 7, m7' },
    { title: 'Find it', text: "A chord name comes up, with no chart. Play it anywhere on the neck. Hints come one at a time if you're stuck.", meta: 'Scored on how fast you find it' },
    { title: 'Barre clinic', text: "Hold a barre chord and pick each string in turn. The app points at the string that's dead or buzzing, and says why.", meta: 'Open to everyone, from day one' },
  ];

  const done = $derived(progress.isDone(BASICS));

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

<ol class="lesson-grid" aria-label="Lessons to come">
  {#each LATER as lesson, i (lesson.title)}
    <li class="lesson-card">
      <div class="lesson-card-top">
        <span class="step-no" aria-hidden="true">{i + 1}</span>
        <span class="lesson-status">Coming soon</span>
      </div>
      <h2>{lesson.title}</h2>
      <p>{lesson.text}</p>
      <span class="lesson-meta">{lesson.meta}</span>
    </li>
  {/each}
</ol>
