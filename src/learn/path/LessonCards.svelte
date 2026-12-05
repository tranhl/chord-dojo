<!-- A path's lessons, a card each, numbered from `first`: what each teaches, how far it's got, and the button to open it. -->
<script lang="ts">
  import { progress } from '../learn.svelte.ts';
  import Check from '../../common/Check.svelte';
  import type { LessonId } from '../learn.types.ts';
  import type { PathLesson } from './path.types.ts';

  interface Props {
    lessons: PathLesson[];
    /** The first lesson not yet done, which stands out. */
    next: LessonId | undefined;
    first: number;
  }

  let { lessons, next, first }: Props = $props();
</script>

<ol class="lesson-grid" aria-label="Lessons">
  {#each lessons as lesson, i (lesson.id)}
    {@const finished = progress.isDone(lesson.id)}
    <li class="lesson-card" class:featured={next === lesson.id} id="{lesson.key}Card">
      <div class="lesson-card-top">
        <span class="step-no" class:done={finished} aria-hidden="true">{first + i}</span>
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
