<!--
  Lesson 0, how barre chords work: three short parts, each asking the player to play
  something, with the app listening along (see basics.svelte.ts).
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { LOW_E_NOTES } from './barre.ts';
  import { describeStrings } from '../../../common/audio/chroma.ts';
  import { basics } from './basics.svelte.ts';
  import Check from '../../../common/Check.svelte';
  import LessonBar from '../LessonBar.svelte';
  import ShapeChart from './ShapeChart.svelte';
  import type { Heard } from './basics.types.ts';

  const parts: (HTMLElement | null)[] = []; // each part's section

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

  function go(part: number) {
    parts[part - 1]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  onMount(() => {
    scrollTo(0, 0);
    findPart();
  });

  const name = $derived(LOW_E_NOTES[basics.fret]);
  // A barre played in part 1, before the open E it asks for.
  const barreTooSoon = $derived(basics.part === 1 && basics.heard !== null && 'fret' in basics.heard && basics.heard.placed && basics.heard.fret > 0);
  // Under part 2's chord: where the shape is. A line with `finger` shows the index finger's dot.
  const where = $derived(
    basics.fret === 0
      ? [{ text: 'Open E' }, { text: 'No barre' }]
      : basics.fret === 12
        ? [{ finger: true, text: 'on fret 12' }, { text: 'E again,' }, { text: 'an octave up' }]
        : [{ text: 'E shape' }, { finger: true, text: `on fret ${basics.fret}` }],
  );
  /** What the listening bar says was heard. */
  function said(heard: Heard | null) {
    if (!heard) return 'Play something.';
    if ('chord' in heard) return `Heard ${heard.chord}`;
    const chord = LOW_E_NOTES[heard.fret];
    if (!heard.placed) return `Heard ${chord}, but not the E shape`;
    const where = heard.fret === 0 ? 'open E' : `E shape, fret ${heard.fret}`;
    const quiet = heard.missing.length ? ` · ${describeStrings(heard.missing)} ${heard.missing.length > 1 ? "aren't" : "isn't"} ringing` : '';
    return `Heard ${chord} · ${where}${quiet}`;
  }

  /** Part 3's examples: the same shape, named by the note under the index finger. */
  const ROOT_EXAMPLES = [3, 5];
</script>

<svelte:window onscroll={findPart} onresize={findPart} />

<div class="learn-head">
  <a class="btn small ghost lesson-back" href="#learn" id="lessonBack">
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg>All lessons
  </a>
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
  <figure class="play-chart">
    <span class="chart-tag">Play this</span>
    <ShapeChart fret={0} label="Open E: 0 2 2 1 0 0, fingered with 2, 3 and 4. Play this." />
    <figcaption>Open E, fingers 2 3 4</figcaption>
  </figure>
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
    <figure class="play-chart">
      <span class="chart-tag">Play this</span>
      <ShapeChart fret={basics.fret} label="{name} major, the E shape with the index finger at fret {basics.fret}. Play this." />
      <figcaption id="slideCaption">{basics.fret === 0 ? 'Open E, no barre' : `${name}, barre on fret ${basics.fret}`}</figcaption>
    </figure>
    <div class="slide-name">
      <span class="slide-chord" id="slideChord">{name}</span>
      <span class="slide-where" id="slideWhere">
        {#each where as line (line.text)}
          <span>{#if line.finger}<span class="finger root small" aria-label="Index finger">1</span>{/if}{line.text}</span>
        {/each}
      </span>
    </div>
    <div class="slide-frets">
      <span class="field-label">Move the shape · the low E string</span>
      <div class="fret-picker" id="fretPicker">
        {#each LOW_E_NOTES as note, n (n)}
          <button type="button" aria-pressed={n === basics.fret ? 'true' : 'false'} aria-label="Fret {n}: {note}" onclick={() => basics.pick(n)}>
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
    <p>The root is the note a chord is named after. In the E shape it's the yellow dots: under your index finger on the low E string, and again higher up.</p>
  </div>
  <div class="root-examples">
    <span class="field-label">Under each string: the note it plays</span>
    <div class="root-charts">
      {#each ROOT_EXAMPLES as fret (fret)}
        <figure class="root-example">
          <ShapeChart {fret} notes label="{LOW_E_NOTES[fret]} major: the E shape at fret {fret}, its root {LOW_E_NOTES[fret]} on the low E, D and high e strings" />
          <figcaption>
            <span class="root-name">{LOW_E_NOTES[fret]}</span>
            <span class="root-where"><span class="finger root small" aria-label="Index finger">1</span>root on fret {fret}</span>
          </figcaption>
        </figure>
      {/each}
    </div>
  </div>
  <div class="root-sum-wrap">
    <span class="field-label" id="rootSumLabel">Every barre chord is two questions</span>
    <div class="root-sum" role="group" aria-labelledby="rootSumLabel">
      <div class="sum-term">
        <span class="sum-q"><span class="part-no">1</span>Which shape?</span>
        <ShapeChart fret={Math.max(1, basics.fret)} label="The E shape" />
        <span class="sum-a" id="rootShape">The E shape</span>
      </div>
      <span class="sum-op" aria-hidden="true">+</span>
      <div class="sum-term">
        <span class="sum-q"><span class="part-no">2</span>Where's the root?</span>
        <span class="root-strip" aria-hidden="true">
          {#each LOW_E_NOTES as note, n (n)}<span class:root={n === basics.fret}><b>{note}</b>{n}</span>{/each}
        </span>
        <span class="sum-a" id="rootWhere">Low E string, {basics.fret === 0 ? 'open' : `fret ${basics.fret}`}: {name}</span>
      </div>
      <span class="sum-op" aria-hidden="true">=</span>
      <div class="sum-term sum-chord">
        <span class="slide-chord" id="rootChord">{name}</span>
        <span class="sum-a">{name} major</span>
      </div>
    </div>
  </div>
  <div class="play-row">
    <span class="hint">Up next: the notes on the low E and A strings, to find any root.</span>
    <span class="spacer"></span>
    <a class="btn primary" href="#learn" id="lessonDone" onclick={() => basics.finish()}>Finish the lesson</a>
  </div>
</section>

<LessonBar heard={said(basics.heard)} part={basics.part} played={basics.played} onGo={go} />
