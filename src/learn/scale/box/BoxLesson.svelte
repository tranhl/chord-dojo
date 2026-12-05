<!--
  Lessons 2 to 4 of the major scale, a box at a time (see box-drill.svelte.ts): the box and
  where each finger goes, then the box played up and back down while the app follows.
  Lesson 4 opens with the map of all five.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { BOX_LESSONS, boxDrill as drill, CLEAN_RUNS } from './box-drill.svelte.ts';
  import { boxIn, degreeOf, fingerFor, G_MAJOR, noteName, ORDINALS, spanOf, STRING_LABELS } from '../scale.ts';
  import Check from '../../../common/Check.svelte';
  import LessonBar from '../../lessons/LessonBar.svelte';
  import NeckMap from './NeckMap.svelte';
  import ScaleNeck from '../ScaleNeck.svelte';
  import Segmented from '../../../common/Segmented.svelte';
  import type { BoxLessonId } from './box-drill.types.ts';
  import type { NeckDot } from '../scale-neck.types.ts';

  onMount(() => scrollTo(0, 0));

  const LESSONS: Record<BoxLessonId, { no: number; title: string; lede: string; next: { href: string; label: string } }> = {
    'scale-box-1': {
      no: 2,
      title: 'Box 1',
      lede: 'The box you built in lesson 1. Play it up and back down while the app follows every note.',
      next: { href: '#learn/scale-box-2', label: 'Next: Box 2' },
    },
    'scale-box-2': {
      no: 3,
      title: 'Box 2',
      lede: 'One step up the neck. Its lowest notes are box 1’s highest, so you already know some of it.',
      next: { href: '#learn/scale-boxes-3-5', label: 'Next: Boxes 3 to 5' },
    },
    'scale-boxes-3-5': {
      no: 4,
      title: 'Boxes 3 to 5',
      lede: 'You know boxes 1 and 2. Boxes 3, 4 and 5 carry on up the neck, and each one starts where the last one ends: neighbours share a fret or two. Together the five cover every fret.',
      next: { href: '#learn/scale-climb', label: 'Next: Climb the neck' },
    },
  };
  const EXPLAIN: Record<number, string> = {
    1: 'Index finger on fret 2, one finger per fret up to your pinky on fret 5: every note is under a finger, no stretches. The root, G, is under your middle finger on both E strings, and under your pinky on the D string.',
    2: 'Index finger on fret 5, pinky on fret 8. On the D and G strings your index reaches back a fret, to fret 4. The root is under your index finger on the D string, and under your pinky on the B string.',
    3: 'Index finger on fret 7, one finger per fret to fret 10: no stretches. The root is under your pinky on the A string, and under your middle finger on the B string.',
    4: 'Index finger on fret 9, pinky on fret 12. On the B string your pinky stretches up to fret 13. The root is under your middle finger on the A string, and under your pinky on the G string.',
    5: 'Index finger on fret 12, pinky on fret 15. On the G string your index reaches back to fret 11. The root is under your index finger on the G string, and under your pinky on both E strings.',
  };

  const lesson = $derived(LESSONS[drill.lesson]);
  const boxes = $derived(BOX_LESSONS[drill.lesson]);
  const box = $derived(boxIn(drill.box, G_MAJOR));
  const span = $derived(spanOf(box));
  const next = $derived(drill.run[drill.at]);
  const dots = $derived(
    drill.notes.map((note): NeckDot => {
      const degree = degreeOf(note.midi, G_MAJOR);
      return { ...note, label: String(degree), kind: degree === 1 ? 'root' : 'note', ring: note.string === next.string && note.fret === next.fret };
    }),
  );
  const fingers = $derived(Object.fromEntries(Array.from({ length: span.hi - span.lo + 1 }, (_, i) => [span.lo + i, fingerFor(box, span.lo + i)])));
  const name = (midi: number) => noteName(midi, G_MAJOR);
  const learned = $derived(boxes.every((b) => drill.cleanRuns(b) >= CLEAN_RUNS));
</script>

<div class="learn-head">
  <a class="btn small ghost lesson-back" href="#learn/major-scale" id="lessonBack">
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg>All lessons
  </a>
  <span class="kicker">Lesson {lesson.no} · G major · up and back down</span>
  <h1 class="learn-title small">{lesson.title}</h1>
  <p class="learn-lede">{lesson.lede}</p>
</div>

{#if drill.lesson === 'scale-boxes-3-5'}
  <section class="lesson-part scale-part" aria-labelledby="mapTitle">
    <div class="part-text">
      <h2 id="mapTitle">Five boxes, one neck</h2>
      <p>
        Slide your hand a fret at a time and most places leave gaps in the scale. Five places don't, with at most one stretch, and each overlaps the next so
        you can move between them. After box 5 the pattern starts again at box 1, twelve frets up. Teachers call these the five positions; here, box 1 is the
        one with the root under your middle finger on the low E string, and each box keeps its number in every key.
      </p>
    </div>
    <NeckMap known={[1, 2]} />
  </section>
{/if}

<section class="lesson-part scale-part box-part" aria-labelledby="boxTitle">
  {#if boxes.length > 1}
    <div class="play-row">
      <span class="field-label">Box, in order up the neck</span>
      <Segmented
        id="boxPick"
        aria-label="Box"
        options={boxes.map((b) => ({ value: b, label: `Box ${b}` }))}
        value={drill.box}
        onpick={(b) => drill.pick(b)}
      />
    </div>
  {/if}
  <div class="part-text">
    <h2 id="boxTitle">Box {drill.box}</h2>
    <span class="field-label" id="boxMeta">G major · frets {span.lo}–{span.hi} · {drill.notes.length} notes</span>
    <p>{EXPLAIN[drill.box]}</p>
  </div>
  <ScaleNeck
    from={span.lo}
    to={span.hi}
    {dots}
    {fingers}
    id="boxNeck"
    label="Box {drill.box} of G major, frets {span.lo} to {span.hi}: {box.frets
      .map((frets, string) => `${STRING_LABELS[string]} ${frets.join(' ')}`)
      .join('; ')}"
  />
  <p class="key-note">Numbers are the notes of the scale; yellow 1 is G, the root. Under the frets: which finger; reach means stretch to it. Ringed: the next note to play.</p>
</section>

<section class="lesson-part scale-part" aria-labelledby="runTitle">
  <div class="play-row">
    <h2 class="run-title" id="runTitle">Up and back down</h2>
    <span class="spacer"></span>
    {#each boxes as b (b)}
      <span class="clean-runs" class:learned={drill.cleanRuns(b) >= CLEAN_RUNS} id="boxClean{b}">
        {#if drill.cleanRuns(b) >= CLEAN_RUNS}<Check />{/if}{boxes.length > 1 ? `Box ${b}: ` : 'Clean runs '}<strong
          >{Math.min(drill.cleanRuns(b), CLEAN_RUNS)} of {CLEAN_RUNS}</strong
        >
      </span>
    {/each}
  </div>
  <div class="run-strip bars" id="boxRun" role="img" aria-label="{drill.at} of {drill.run.length} notes played">
    {#each drill.run as _, i (i)}<span class:done={i < drill.at} class:next={i === drill.at}></span>{/each}
  </div>
  {#if drill.feedback}
    <p class="say wrong" id="boxSay">{drill.feedback}</p>
  {:else}
    <p class="say" class:good={drill.ended?.clean && drill.at <= 1} id="boxSay" aria-live="polite">
      {#if drill.ended && drill.at <= 1}
        {drill.ended.clean ? 'A clean run. ' : `Run done, with ${drill.ended.wrong} wrong note${drill.ended.wrong > 1 ? 's' : ''}. `}Keep going: up again.
      {/if}
      Next: {name(next.midi)}, {STRING_LABELS[next.string]} string, fret {next.fret} (the {ORDINALS[degreeOf(next.midi, G_MAJOR) - 1]} note).
    </p>
  {/if}
  <p class="key-note">
    Play each note in turn, low to high and back, as slowly as you like. A wrong note doesn't stop the run: find the right one and carry on. {CLEAN_RUNS} runs with
    no wrong notes learn the box.
  </p>
  {#if learned}
    <div class="play-row">
      <span class="heard-badge" id="boxLearned"><Check />{boxes.length > 1 ? 'All three learned' : `Box ${drill.box} learned`}</span>
      <span class="spacer"></span>
      <a class="btn primary" href={lesson.next.href} id="boxNextLesson">{lesson.next.label}</a>
    </div>
  {/if}
</section>

<LessonBar heard={drill.heard || 'Play the ringed note.'} />
