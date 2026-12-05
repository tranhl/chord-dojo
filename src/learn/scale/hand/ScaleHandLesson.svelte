<!--
  Lesson 1 of the major scale, the scale under one hand (see scale-hand.svelte.ts): the same
  note in several places; box 1 built a note at a time; and the hand moved along the neck,
  where five places hold the whole scale.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { BOXES, degreeOf, FINGERS, G_MAJOR, noteName, STRING_LABELS } from '../scale.ts';
  import { BUILD, BUILD_HAND, buildStep, handAt, placesOf, TOP, TWINS } from './hand.ts';
  import { scaleHand as lesson } from './scale-hand.svelte.ts';
  import Check from '../../../common/Check.svelte';
  import LessonBar from '../../lessons/LessonBar.svelte';
  import ScaleNeck from '../ScaleNeck.svelte';
  import Segmented from '../../../common/Segmented.svelte';
  import type { NeckDot } from '../scale-neck.types.ts';

  onMount(() => scrollTo(0, 0));

  const name = (midi: number) => noteName(midi, G_MAJOR);

  // 1: every place the note picked is.
  const twinOptions = TWINS.map((midi) => ({ value: midi, label: name(midi) }));
  const twinPlaces = $derived(placesOf(lesson.twin));
  const twinDots = $derived(twinPlaces.map((place): NeckDot => ({ ...place, label: name(lesson.twin), kind: 'root' })));

  // 2: box 1 so far, the note to play ringed, and where it would have been, past the pinky.
  const said = $derived(buildStep(lesson.step));
  const buildDots = $derived([
    ...BUILD.slice(0, lesson.step).map(
      (note, i): NeckDot => ({
        ...note,
        label: String(degreeOf(note.midi, G_MAJOR)),
        kind: lesson.built || i < lesson.step - 1 ? 'done' : degreeOf(note.midi, G_MAJOR) === 1 ? 'root' : 'note',
        ring: i === lesson.step - 1 && !lesson.built,
      }),
    ),
    ...(said.ghost ? [{ ...said.ghost, label: name(BUILD[lesson.step - 1].midi), kind: 'ghost' } satisfies NeckDot] : []),
  ]);
  const buildFingers = Object.fromEntries(FINGERS.map((finger, i) => [BUILD_HAND.lo + i, finger]));

  // 3: the hand anywhere.
  const at = $derived(handAt(lesson.hand));
  const handDots = $derived(
    at.notes.map(
      (note): NeckDot => ({
        ...note,
        label: String(note.degree),
        kind: note.reach === 'out' ? 'dim' : note.reach === 'stretch' ? 'stretch' : note.degree === 1 ? 'root' : 'note',
      }),
    ),
  );
  const jumps = BOXES.map((box) => ({ value: box.index, label: `Box ${box.number}` }));
</script>

<div class="learn-head">
  <a class="btn small ghost lesson-back" href="#learn/major-scale" id="lessonBack">
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg>All lessons
  </a>
  <span class="kicker">Lesson 1 · 3 ideas · about 10 minutes</span>
  <span class="interactive-tag"><span aria-hidden="true"></span>Interactive lesson: have your guitar ready</span>
  <h1 class="learn-title small">The scale under one hand</h1>
  <p class="learn-lede">
    Along one string, G major takes twelve frets and your hand never stops moving. Guitarists keep the hand still instead, and fetch the notes from the other
    strings. All the notes of the scale your hand can reach in one place are called a box.
  </p>
</div>

<section class="lesson-part scale-part" aria-labelledby="handPart1">
  <div class="part-text">
    <h2 id="handPart1"><span class="part-no">1</span>The same note is in more than one place</h2>
    <p>
      Each string starts on the note five frets up the string below it (four, from G to B). So the A at fret 5 on the low E string is the same A as the open
      A string: same pitch, same sound. Most notes are in two or three places.
    </p>
  </div>
  <div class="play-row">
    <span class="field-label">Show every</span>
    <Segmented id="handTwin" aria-label="Show every" options={twinOptions} value={lesson.twin} onpick={(midi) => (lesson.twin = midi)} />
  </div>
  <ScaleNeck
    from={0}
    to={TOP}
    dots={twinDots}
    id="handTwins"
    label="Every place the same {name(lesson.twin)} is, frets 0 to {TOP}: {twinPlaces.map((p) => `${STRING_LABELS[p.string]} string fret ${p.fret}`).join(', ')}"
  />
</section>

<section class="lesson-part scale-part" aria-labelledby="handPart2">
  <div class="part-text">
    <h2 id="handPart2"><span class="part-no">2</span>Build a box, one note at a time</h2>
    <p>
      Put your index finger on fret 2 and leave your hand there: one finger per fret, frets 2 to 5. Start on G and climb the scale. Each time, find the next
      note without moving your hand. Play the ringed note and the next one comes up, or press Next note.
    </p>
  </div>
  <div class="play-row">
    <button type="button" class="btn primary" id="handNext" disabled={lesson.step === BUILD.length} onclick={() => lesson.go(1)}>Next note</button>
    <button type="button" class="btn" disabled={lesson.step === 1} onclick={() => lesson.go(-1)}>Back</button>
    <button type="button" class="btn ghost" onclick={() => lesson.restart()}>Start over</button>
    <span class="field-label" id="handStep">Note {lesson.step} of {BUILD.length}</span>
  </div>
  {#if lesson.feedback}
    <p class="say wrong" id="handSay">{lesson.feedback}</p>
  {:else}
    <p class="say" id="handSay" aria-live="polite">{said.text}</p>
  {/if}
  <ScaleNeck
    from={0}
    to={8}
    dots={buildDots}
    hand={BUILD_HAND}
    fingers={buildFingers}
    id="handBuild"
    label="Box 1 so far, the hand on frets 2 to 5: {BUILD.slice(0, lesson.step)
      .map((n) => `${name(n.midi)} on ${STRING_LABELS[n.string]} ${n.fret}`)
      .join(', ')}"
  />
  {#if lesson.step === BUILD.length}
    <p class="say good" id="handBuilt">
      {#if lesson.built}<Check />{/if}That's a box: every note of G major your hand reaches from fret 2. 17 notes, over two octaves, and your hand never moved.
      The rule that built it: stay under your hand, and when the next note is out of reach, it's on the next string.
    </p>
  {/if}
</section>

<section class="lesson-part scale-part" aria-labelledby="handPart3">
  <div class="part-text">
    <h2 id="handPart3"><span class="part-no">3</span>Move your hand, get another box</h2>
    <p>
      Slide your hand up the neck and different notes fall under it. In some places the whole scale fits under four fingers. In others a note sits a fret
      outside, and a finger stretches for it. Five places cover the whole neck, each overlapping the next: those are the five boxes, numbered up the neck.
    </p>
  </div>
  <div class="play-row">
    <div class="stepper" role="group" aria-label="Where your hand is">
      <button type="button" class="btn icon" aria-label="Hand down a fret" disabled={lesson.hand <= 1} onclick={() => lesson.moveHand(lesson.hand - 1)}>−</button>
      <output id="handFret">Index on fret {lesson.hand}</output>
      <button type="button" class="btn icon" aria-label="Hand up a fret" disabled={lesson.hand >= 12} onclick={() => lesson.moveHand(lesson.hand + 1)}>+</button>
    </div>
    <Segmented id="handJump" aria-label="Jump to a box" options={jumps} value={lesson.hand} onpick={(fret) => lesson.moveHand(fret)} />
  </div>
  <p class="say" class:good={at.box !== null} id="handSaid" aria-live="polite">{at.text}</p>
  <ScaleNeck
    from={0}
    to={TOP}
    dots={handDots}
    hand={{ lo: lesson.hand, hi: lesson.hand + 3 }}
    id="handNeck"
    label="G major with your index finger on fret {lesson.hand}: {at.text}"
  />
  <p class="key-note">
    Numbers are the notes of the scale; yellow 1 is G, the root. Dashed: a note a fret outside your hand, that a finger stretches for. Grey: out of reach from
    here.
  </p>
  <div class="play-row">
    <span class="hint">Up next: play box 1 up and back down while the app listens.</span>
    <span class="spacer"></span>
    <a class="btn primary" href="#learn/scale-box-1" id="lessonDone" onclick={() => lesson.finish()}>Finish the lesson</a>
  </div>
</section>

<LessonBar heard={lesson.heard || 'Play the ringed note in part 2.'} />
