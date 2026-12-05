<!--
  Lesson 6 of the major scale, any key (see any-key.svelte.ts): a key and a box to find, the
  round's clock, hints one at a time, and the options between rounds.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { anyKey as round, HINTS, ROUND } from './any-key.svelte.ts';
  import { boxIn, degreeOf, noteName, notesOf, spanOf } from '../scale.ts';
  import { formatClock } from '../../../common/format.ts';
  import { rootHint } from './any-key.ts';
  import Check from '../../../common/Check.svelte';
  import LessonBar from '../../lessons/LessonBar.svelte';
  import ScaleNeck from '../ScaleNeck.svelte';
  import Segmented from '../../../common/Segmented.svelte';
  import type { AnyKeyOptions } from './any-key.types.ts';
  import type { NeckDot } from '../scale-neck.types.ts';

  onMount(() => scrollTo(0, 0));

  const KEY_OPTIONS: { value: AnyKeyOptions['keys']; label: string }[] = [
    { value: 'naturals', label: 'C D E F G A B' },
    { value: 'all', label: 'All 12' },
  ];
  const BOX_OPTIONS: { value: AnyKeyOptions['boxes']; label: string }[] = [
    { value: 'two', label: 'Boxes 1 and 2' },
    { value: 'all', label: 'All five' },
  ];
  const HINT_NAMES = ['Where the root is.', 'Where your index finger goes.', 'The whole box, on the neck.'];

  const box = $derived(round.ask ? boxIn(round.ask.box, round.ask.key) : null);
  const span = $derived(box ? spanOf(box) : null);
  const hintTexts = $derived(round.ask && box ? [rootHint(round.ask), `Your index finger goes on fret ${box.index}.`, 'Here it is.'] : []);
  const dots = $derived.by(() => {
    const ask = round.ask;
    if (!ask || !box) return [];
    return notesOf(box).map((note, i): NeckDot => {
      const degree = degreeOf(note.midi, ask.key);
      return { ...note, label: String(degree), kind: degree === 1 ? 'root' : 'note', ring: i === 0 };
    });
  });
  const said = $derived.by(() => {
    const ask = round.ask;
    if (!ask) return '';
    if (round.feedback) return round.feedback;
    const names = round.played.map((midi) => noteName(midi, ask.key));
    if (!names.length) return `Play box ${ask.box} of ${ask.key.name} major, from its lowest note to its highest.`;
    const shown = names.length > 4 ? `…${names.slice(-3).join(', ')}` : names.join(', ');
    return `Heard ${shown}: ${names.length} of ${round.length} notes in. Keep going.`;
  });
</script>

<div class="learn-head">
  <a class="btn small ghost lesson-back" href="#learn/major-scale" id="lessonBack">
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg>All lessons
  </a>
  <span class="kicker">Lesson 6 · {ROUND} boxes a round · timed</span>
  <h1 class="learn-title small">Any key</h1>
  <p class="learn-lede">A key and a box number come up. Find the root, put your hand around it, and play the box from its lowest note to its highest.</p>
</div>

<section class="any-key" class:running={round.running} id="anyKey" aria-label="Any key">
  <div class="ak-top">
    <div class="ak-ask" aria-live="polite">
      {#if round.ask}
        <span class="field-label">Play the box, lowest note to highest</span>
        <span class="ak-key" id="anyKeyKey">{round.ask.key.name} major</span>
        <span class="ak-box" id="anyKeyBox">Box {round.ask.box}</span>
      {:else if round.summary}
        <span class="field-label">Round done</span>
        <span class="ak-key" id="anyKeySummary">{formatClock(round.summary.seconds)}</span>
        <span class="ak-box">
          {#if round.summary.hints === 0}<Check />No hints{:else}{round.summary.hints} hint{round.summary.hints > 1 ? 's' : ''}{/if}
        </span>
      {:else}
        <span class="field-label">Ready when you are</span>
        <span class="ak-key">Any key</span>
        <span class="ak-box">{ROUND} boxes</span>
      {/if}
    </div>
    <div class="ak-stats">
      <div><span class="field-label">Time</span><span class="ak-stat" id="anyKeyTime">{formatClock(round.elapsed)}</span></div>
      <div><span class="field-label">Box</span><span class="ak-stat" id="anyKeyCount">{round.index}/{ROUND}</span></div>
    </div>
  </div>

  {#if round.ask}
    <ol class="ak-hints" id="anyKeyHints">
      {#each HINT_NAMES as hintName, i (i)}
        <li class:shown={i < round.hints}><strong>Hint {i + 1}</strong><span>{i < round.hints ? hintTexts[i] : hintName}</span></li>
      {/each}
    </ol>
    {#if round.hints >= HINTS && box && span}
      <ScaleNeck
        from={Math.max(0, span.lo - 1)}
        to={span.hi + 1}
        {dots}
        hand={{ lo: box.index, hi: box.index + 3 }}
        id="anyKeyNeck"
        label="Box {round.ask.box} of {round.ask.key.name} major, frets {span.lo} to {span.hi}, its lowest note ringed."
      />
    {/if}
    <p class="say" class:wrong={round.feedback !== ''} id="anyKeySay">{said}</p>
  {:else if round.status}
    <p class="say" id="anyKeyStatus">{round.status}</p>
  {/if}

  <div class="play-row">
    <button type="button" class="btn primary" id="anyKeyStart" onclick={() => round.toggle()}>{round.running ? 'Stop' : 'Start a round'}</button>
    {#if round.ask}
      <button type="button" class="btn" id="anyKeyHint" disabled={round.hints >= HINTS} onclick={() => round.hint()}>Next hint</button>
    {/if}
    <span class="spacer"></span>
    {#if round.best !== null}<span class="field-label" id="anyKeyBest">Best round: {formatClock(round.best)}</span>{/if}
  </div>
</section>

<div class="ak-more">
  <section class="lesson-part scale-part">
    <h2 class="run-title">How to find any box</h2>
    <ol class="ak-steps">
      <li>Remember where the box's root sits: in box 3, under your pinky on the A string.</li>
      <li>Find the key's note on that string. “Notes on two strings”, in the barre chords path, covers the low E and A strings.</li>
      <li>Put that finger on it, one finger per fret, and play the box. The pattern is the same in every key; only the frets move.</li>
    </ol>
  </section>
  <section class="lesson-part scale-part">
    <h2 class="run-title">Before you start</h2>
    <span class="field-label">Keys</span>
    <Segmented id="anyKeyKeys" aria-label="Keys" options={KEY_OPTIONS} value={round.options.keys} disabled={round.running} onpick={(keys) => round.setOptions({ keys })} />
    <span class="field-label">Boxes</span>
    <Segmented id="anyKeyBoxes" aria-label="Boxes" options={BOX_OPTIONS} value={round.options.boxes} disabled={round.running} onpick={(boxes) => round.setOptions({ boxes })} />
  </section>
</div>
<p class="key-note">
  Each box starts on a different note, so playing it from its lowest note to its highest tells the app which box you found, in any octave. A round is {ROUND};
  a round with no hints finishes the lesson, and your best time is kept.
</p>

<LessonBar heard={round.heard || (round.running ? 'Play the box.' : 'Start a round when you’re ready.')} />
