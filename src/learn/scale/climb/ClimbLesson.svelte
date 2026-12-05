<!--
  Lesson 5 of the major scale, climb the neck (see climb.svelte.ts): the five parts, the neck
  with the boxes along it and the part under way on it, and what the app heard.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { boxIn, degreeOf, G_MAJOR, noteName, spanOf, STRING_LABELS } from '../scale.ts';
  import { CLIMB, climb, PARTS } from './climb.svelte.ts';
  import Check from '../../../common/Check.svelte';
  import LessonBar from '../../lessons/LessonBar.svelte';
  import ScaleNeck from '../ScaleNeck.svelte';
  import type { NeckBand, NeckDot } from '../scale-neck.types.ts';

  onMount(() => scrollTo(0, 0));

  const name = (midi: number) => noteName(midi, G_MAJOR);
  const next = $derived(CLIMB[climb.at]);
  /** Each part's notes, as indexes into CLIMB. */
  const partNotes = PARTS.map((_, part) => CLIMB.flatMap((note, i) => (note.part === part ? [i] : [])));
  const parts = PARTS.map(({ box, up }, part) => {
    const notes = partNotes[part].map((i) => CLIMB[i]);
    const { lo, hi } = spanOf(boxIn(box, G_MAJOR));
    return { label: `${up ? 'Up' : 'Down'} box ${box}`, range: `${name(notes[0].midi)} to ${name(notes.at(-1)?.midi ?? 0)} · frets ${lo}–${hi}` };
  });
  const bands = $derived(
    PARTS.map(({ box }, part): NeckBand => {
      const { lo, hi } = spanOf(boxIn(box, G_MAJOR));
      return { label: `Box ${box}`, lo, hi, lane: part % 2 === 0 ? 1 : 2, kind: part === climb.part ? 'on' : part < climb.part ? 'done' : 'later' };
    }),
  );
  const dots = $derived(
    partNotes[climb.part].map((i): NeckDot => {
      const note = CLIMB[i];
      const degree = degreeOf(note.midi, G_MAJOR);
      return { ...note, label: String(degree), kind: i < climb.at ? 'done' : degree === 1 ? 'root' : 'note', ring: i === climb.at };
    }),
  );
  const status = (part: number) => {
    const wrong = climb.wrong[part];
    if (part < climb.part) return wrong ? `${wrong} wrong` : 'Clean';
    if (part === climb.part) return climb.at === 0 ? 'Start here' : wrong ? `Now · ${wrong} wrong` : 'Now';
    return part === PARTS.length - 1 ? 'Last' : 'Next';
  };
</script>

<div class="learn-head">
  <a class="btn small ghost lesson-back" href="#learn/major-scale" id="lessonBack">
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg>All lessons
  </a>
  <span class="kicker">Lesson 5 · G major · {CLIMB.length} notes</span>
  <h1 class="learn-title small">Climb the neck</h1>
  <p class="learn-lede">
    One long run through all five boxes: up box 1, down box 2, up box 3, down box 4, up box 5. Each box starts where you are, so your hand moves up the neck a
    little at a time.
  </p>
</div>

<section class="lesson-part scale-part" aria-label="The climb">
  <ol class="climb-parts" id="climbParts">
    {#each parts as part, i (i)}
      <li class:done={i < climb.part} class:now={i === climb.part} class:missed={i < climb.part && climb.wrong[i] > 0}>
        <span class="climb-status">{#if i < climb.part && !climb.wrong[i]}<Check />{/if}{status(i)}</span>
        <strong>{part.label}</strong>
        <span class="climb-range">{part.range}</span>
      </li>
    {/each}
  </ol>
  <ScaleNeck
    from={0}
    to={15}
    {dots}
    {bands}
    id="climbNeck"
    label="The neck, frets 0 to 15, with the five boxes along it. {parts[climb.part].label} is under way; the next note, {name(next.midi)} on the {STRING_LABELS[
      next.string
    ]} string at fret {next.fret}, is ringed."
  />
  {#if climb.feedback}
    <p class="say wrong" id="climbSay">{climb.feedback}</p>
  {:else}
    <p class="say" class:good={climb.ended?.wrong === 0 && climb.at === 0} id="climbSay" aria-live="polite">
      {#if climb.ended && climb.at === 0}
        {climb.ended.wrong === 0 ? 'A clean climb, all five boxes. ' : `Climbed, with ${climb.ended.wrong} wrong note${climb.ended.wrong > 1 ? 's' : ''}. `}Again?
      {/if}
      Next: {name(next.midi)}, {STRING_LABELS[next.string]} string, fret {next.fret}.
    </p>
  {/if}
  <div class="play-row">
    <span class="field-label" id="climbCount">{climb.at} of {CLIMB.length} notes</span>
    <span class="spacer"></span>
    <button type="button" class="btn ghost" id="climbRestart" disabled={climb.at === 0} onclick={() => climb.restart()}>Start again</button>
  </div>
</section>
<p class="key-note">
  Where two boxes meet, the same note is in both: play it in whichever box you're moving into. The app follows the notes, not the strings, so either place
  counts. A clean climb is all five parts with no wrong notes.
</p>

<LessonBar heard={climb.heard || 'Play the ringed note.'} />
