<!--
  Lesson 0, how barre chords work: three short parts, each asking the player to play
  something, with the app listening along (see state/basics.svelte.js).
-->
<script>
  import { onMount } from 'svelte';
  import { LOW_E_NOTES } from '../../lib/barre.js';
  import { basics, PART_3_FRET } from '../../state/basics.svelte.js';
  import Check from './Check.svelte';
  import LessonBar from './LessonBar.svelte';
  import ShapeChart from './ShapeChart.svelte';

  const parts = []; // each part's section

  /** The part on screen: the last one whose top has passed 40% of the window, or at the page's end, the last. */
  function findPart() {
    const line = innerHeight * 0.4;
    let at = 1;
    parts.forEach((el, i) => {
      if (el && el.getBoundingClientRect().top <= line) at = i + 1;
    });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) at = parts.length;
    basics.part = at;
  }

  function go(part) {
    parts[part - 1]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  onMount(() => {
    scrollTo(0, 0);
    findPart();
  });

  const name = $derived(LOW_E_NOTES[basics.fret]);
  // A barre played in part 1, before the open E it asks for.
  const barreTooSoon = $derived(basics.part === 1 && basics.heard?.placed && basics.heard.fret > 0);
  // Under part 2's chord: where the shape is. A line with `finger` shows the index finger's dot.
  const where = $derived(
    basics.fret === 0
      ? [{ text: 'Open E' }, { text: 'No barre' }]
      : basics.fret === 12
        ? [{ finger: true, text: 'on fret 12' }, { text: 'E again,' }, { text: 'an octave up' }]
        : [{ text: 'E shape' }, { finger: true, text: `on fret ${basics.fret}` }],
  );
</script>

<svelte:window onscroll={findPart} onresize={findPart} />

<div class="learn-head">
  <span class="kicker">Start here · 3 ideas · about 5 minutes</span>
  <span class="interactive-tag"><span aria-hidden="true"></span>Interactive lesson: have your guitar ready</span>
  <h1 class="learn-title small">How barre chords work</h1>
  <p class="learn-lede">
    You already know the open E chord. With three ideas, that one shape becomes twelve chords. Keep your guitar on your lap: each part asks you to play
    something, and the app listens and checks it.
  </p>
</div>

<section class="lesson-part part-1" class:current={basics.part === 1} id="part1" aria-labelledby="part1Title" bind:this={parts[0]}>
  <div class="part-text">
    <h2 id="part1Title"><span class="part-no">1</span>Your finger becomes the nut</h2>
    <p>
      In an open E chord, three strings ring open: from the nut, the white bar at the top of the neck. Lay your index finger flat across a fret and it does
      the nut's job. Every string it holds rings from there instead.
    </p>
    <p>
      That's all a barre is, and you'll play one in part 2. For now, play the open E with fingers 2, 3 and 4 instead of 1, 2 and 3: that leaves your index
      finger free to become the barre.
    </p>
    <div class="play-row">
      <span class="play-prompt"
        >Play it: the open E, fingered <span class="fingers"
          ><span class="finger">2</span><span class="finger">3</span><span class="finger root">4</span></span
        ></span
      >
      {#if basics.played[0]}
        <span class="heard-badge" id="part1Heard"><Check />Heard it</span>
      {:else if barreTooSoon}
        <span class="play-note" id="part1Barre">That's the barre, for part 2. Here, just the open E.</span>
      {/if}
    </div>
  </div>
  <div class="part-charts">
    <figure class="chart-now">
      <span class="chart-tag">Play this</span>
      <ShapeChart fret={0} size="small" label="Open E: 0 2 2 1 0 0, fingered with 2, 3 and 4. Play this." />
      <figcaption>Open E, fingers 2 3 4</figcaption>
    </figure>
    <span class="chart-arrow" aria-hidden="true">→</span>
    <figure class="chart-later">
      <span class="chart-tag">Part 2</span>
      <ShapeChart fret={1} size="small" label="Later, in part 2: F, the same shape one fret up, with the index finger barring fret 1" />
      <figcaption>Then: F, one fret up</figcaption>
    </figure>
  </div>
</section>

<section class="lesson-part part-2" class:current={basics.part === 2} id="part2" aria-labelledby="part2Title" bind:this={parts[1]}>
  <div class="part-text">
    <h2 id="part2Title"><span class="part-no">2</span>Each fret is one note higher</h2>
    <p>
      Slide the whole shape up a fret and every string goes up one note together. The chord sounds the same, just higher, and gets a new name. Try it on
      your guitar: slide the shape up and down, and the chart follows what the app hears. No guitar to hand? Pick a fret below.
    </p>
  </div>
  <div class="shape-slide">
    <div class="slide-shape">
      <ShapeChart fret={basics.fret} label="{name} major, the E shape with the index finger at fret {basics.fret}" />
      <div class="slide-name">
        <span class="slide-chord" id="slideChord">{name}</span>
        <span class="slide-where" id="slideWhere">
          {#each where as line (line.text)}
            <span>{#if line.finger}<span class="finger root small" aria-label="Index finger">1</span>{/if}{line.text}</span>
          {/each}
        </span>
      </div>
    </div>
    <div class="slide-frets">
      <span class="field-label">Move the shape · the low E string</span>
      <div class="fret-picker" id="fretPicker">
        {#each LOW_E_NOTES as note, n (n)}
          <button type="button" aria-pressed={String(n === basics.fret)} aria-label="Fret {n}: {note}" onclick={() => basics.pick(n)}>
            <span class="fp-note">{note}</span><span class="fp-fret">{n}</span>
          </button>
        {/each}
      </div>
      <p class="hint">Top: the note at each fret of the low E string. Bottom: the fret number. The chord takes the name of the note under your index finger.</p>
    </div>
  </div>
</section>

<section class="lesson-part part-3" class:current={basics.part === 3} id="part3" aria-labelledby="part3Title" bind:this={parts[2]}>
  <div class="part-text wide">
    <h2 id="part3Title"><span class="part-no">3</span>The root names the chord</h2>
    <p>
      The root is the note a chord is named after: the G in G major, the A in A minor. In this shape it's the note on the low E string, under your index
      finger: the yellow dots above. Played in the same shape, root at fret 3 means G, root at fret 5 means A.
    </p>
    <p>
      So playing any barre chord is two questions: <strong>which shape</strong>, and <strong>where is its root?</strong> The next lesson teaches the second:
      the notes on the low E string, and on the A string, where the root of the other shape sits.
    </p>
  </div>
  <div class="play-row">
    {#if basics.awaiting === null}
      <span class="heard-badge large" id="part3Heard"><Check />Heard G: the E shape at fret {PART_3_FRET}</span>
      <span class="spacer"></span>
      <a class="btn primary" href="#learn" id="lessonDone">Back to the path</a>
    {:else}
      {#if basics.awaiting === 'shape'}
        <span class="heard-badge" id="part3Open"><Check />Open E</span>
      {/if}
      <span class="play-prompt" id="part3Prompt">
        {basics.awaiting === 'open' ? 'Play it: the open E, then the same shape at fret 3.' : 'Now the same shape at fret 3.'}
      </span>
    {/if}
  </div>
</section>

<LessonBar part={basics.part} played={basics.played} onGo={go} />
