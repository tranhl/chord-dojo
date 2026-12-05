<!--
  The major scale path: two lessons to start with, then the boxes one by one, the climb and
  any key; the neck in G, filled in as the boxes are learned; and why it's worth it.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { anyKey, ROUND, SCALE_ANY_KEY } from '../scale/any-key/any-key.svelte.ts';
  import { BOX_LESSONS, boxDrill, CLEAN_RUNS } from '../scale/box/box-drill.svelte.ts';
  import { BOXES, degreeOf, G_MAJOR, midiAt, OPEN } from '../scale/scale.ts';
  import { CLIMB, SCALE_CLIMB } from '../scale/climb/climb.svelte.ts';
  import { formatClock } from '../../common/format.ts';
  import { progress } from '../learn.svelte.ts';
  import { SCALE_BASICS } from '../scale/basics/scale-basics.svelte.ts';
  import { SCALE_HAND } from '../scale/hand/scale-hand.svelte.ts';
  import Check from '../../common/Check.svelte';
  import LessonCards from './LessonCards.svelte';
  import PathTabs from './PathTabs.svelte';
  import ScaleNeck from '../scale/ScaleNeck.svelte';
  import type { BoxLessonId } from '../scale/box/box-drill.types.ts';
  import type { LessonId } from '../learn.types.ts';
  import type { NeckDot } from '../scale/scale-neck.types.ts';
  import type { PathLesson } from './path.types.ts';

  const ORDER: LessonId[] = [SCALE_BASICS, SCALE_HAND, 'scale-box-1', 'scale-box-2', 'scale-boxes-3-5', SCALE_CLIMB, SCALE_ANY_KEY];
  const next = $derived(ORDER.find((id) => !progress.isDone(id)));

  /** Lessons 0 and 1, to start with. */
  const STARTS: { id: LessonId; no: number; key: string; title: string; text: string }[] = [
    {
      id: SCALE_BASICS,
      no: 0,
      key: 'scaleBasics',
      title: 'Start here: what a scale is',
      text: 'Hear do-re-mi, and the steps it’s made of, on one string. With your guitar, about 5 minutes.',
    },
    {
      id: SCALE_HAND,
      no: 1,
      key: 'scaleHand',
      title: 'Then: the scale under one hand',
      text: 'The same notes are in more than one place. Build a box one note at a time, then slide your hand and find the other four.',
    },
  ];

  /** A box lesson's card: its clean runs, out of CLEAN_RUNS a box. */
  function boxCard(id: BoxLessonId, key: string, title: string, text: string): PathLesson {
    const boxes = BOX_LESSONS[id];
    const runs = boxes.reduce((sum, box) => sum + Math.min(CLEAN_RUNS, boxDrill.cleanRuns(box)), 0);
    return { id, key, title, text, share: runs / (CLEAN_RUNS * boxes.length), meta: `${runs} of ${CLEAN_RUNS * boxes.length} clean runs`, started: runs > 0 };
  }

  const lessons: PathLesson[] = $derived([
    boxCard('scale-box-1', 'box1', 'Box 1', 'Play it up and back down while the app follows every note. Index finger on fret 2, no stretches.'),
    boxCard('scale-box-2', 'box2', 'Box 2', 'One step up the neck. Its lowest notes are box 1’s highest, so you already know some of it.'),
    boxCard('scale-boxes-3-5', 'boxes35', 'Boxes 3 to 5', 'Three more boxes carry on up the neck. Five boxes cover every fret.'),
    {
      id: SCALE_CLIMB,
      key: 'climb',
      title: 'Climb the neck',
      text: 'One long run from the bottom of the neck to the top, moving from each box into the next.',
      share: progress.isDone(SCALE_CLIMB) ? 1 : 0,
      meta: `All five boxes, ${CLIMB.length} notes in one go`,
      started: false,
    },
    {
      id: SCALE_ANY_KEY,
      key: 'anyKey',
      title: 'Any key',
      text: 'A key and a box number come up. Find the root, put your hand around it, play the box.',
      share: progress.isDone(SCALE_ANY_KEY) ? 1 : 0,
      meta: anyKey.best !== null ? `Best round: ${formatClock(anyKey.best)}` : `${ROUND} boxes a round, timed`,
      started: anyKey.best !== null,
    },
  ]);

  // The neck in G: each note of the scale, solid once a box it's in is learned, learning once one has a clean run.
  const learned = $derived(BOXES.filter((box) => boxDrill.cleanRuns(box.number) >= CLEAN_RUNS));
  const learning = $derived(BOXES.filter((box) => boxDrill.cleanRuns(box.number) > 0));
  const dots = $derived(
    OPEN.flatMap((_, string) =>
      Array.from({ length: 16 }, (_, fret): NeckDot | null => {
        const degree = degreeOf(midiAt({ string, fret }), G_MAJOR);
        if (!degree) return null;
        const inBox = (boxes: typeof BOXES) => boxes.some((box) => box.frets[string].includes(fret));
        return { string, fret, label: String(degree), kind: inBox(learned) ? 'done' : inBox(learning) ? 'note' : 'dim' };
      }).filter((dot) => dot !== null),
    ),
  );

  onMount(() => scrollTo(0, 0)); // back from a lesson, start at the top
</script>

<PathTabs />

<div class="learn-head">
  <span class="kicker">Learn · Path 2</span>
  <h1 class="learn-title">The major scale</h1>
  <p class="learn-lede">
    Seven notes that sound right together: do, re, mi. On the guitar you play them in boxes: the notes your hand reaches without moving. Five boxes cover the
    whole neck.
  </p>
</div>

{#each STARTS as start (start.id)}
  {@const done = progress.isDone(start.id)}
  <section class="start-here" class:featured={next === start.id} id="{start.key}Start" aria-labelledby="{start.key}Title">
    <span class="step-no" class:done aria-hidden="true">{start.no}</span>
    <div class="start-text">
      <h2 id="{start.key}Title">{start.title}</h2>
      <p>{start.text}</p>
    </div>
    <div class="slide-chips" aria-hidden="true">
      {#if start.no === 0}
        {#each [2, 2, 1, 2, 2, 2, 1] as step, i (i)}<span class:on={step === 1}>{step}</span>{/each}
      {:else}
        {#each ['1', '2', '3', '4'] as finger (finger)}<span>{finger}</span>{/each} a finger a fret
      {/if}
    </div>
    {#if done}
      <span class="lesson-status good"><Check />Done</span>
      <a class="btn" href="#learn/{start.id}" id="{start.key}Open">Revisit</a>
    {:else}
      <a class="btn" class:primary={next === start.id} href="#learn/{start.id}" id="{start.key}Open">Start</a>
    {/if}
  </section>
{/each}

<LessonCards {lessons} {next} first={2} />

<div class="scale-path-more">
  <section class="lesson-part scale-part" aria-labelledby="yourNeck">
    <div class="play-row">
      <h2 class="run-title" id="yourNeck">Your neck, in G</h2>
      <span class="spacer"></span>
      <span class="neck-legend"><span class="done"></span>Solid <span class="note"></span>Learning <span class="dim"></span>Not yet</span>
    </div>
    <ScaleNeck
      from={0}
      to={15}
      {dots}
      id="pathNeck"
      label="The G major scale on the neck, frets 0 to 15. Solid: boxes {learned.map((b) => b.number).join(', ') || 'none yet'}."
    />
    <p class="key-note">Numbers are the notes of the scale: 1 is G, the note the key is named after. A box is solid after {CLEAN_RUNS} clean runs.</p>
  </section>
  <section class="lesson-part scale-part">
    <h2 class="run-title">Why learn it</h2>
    <p class="key-note">
      Melodies, riffs and solos are made mostly of scale notes. Know the five boxes and you know where the right notes are, anywhere on the neck, in any key.
    </p>
    <h2 class="run-title">After this</h2>
    <p class="key-note">
      <strong>Chords in the boxes.</strong> Each box has a chord shape hidden in it, including your two barre shapes. Once the boxes are solid, the two paths
      join up.
    </p>
  </section>
</div>
