<!--
  Lesson 3, find it: a timed run of chord names (see find-it.svelte.ts). The hints answer the
  two questions every barre chord is: where's the root (on the fretboard of the low E and A
  strings), and which shape (its charts).
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { BARRE_QUALITIES } from '../../../common/chords/barre.ts';
  import { chordDiagramSVG } from '../../../common/chords/diagram.ts';
  import { positionText } from '../../../common/chords/chords.ts';
  import { formatSeconds } from '../../../common/format.ts';
  import { HINTS, LIMIT, placesOf, RUN_LENGTH } from './find-it.ts';
  import { findIt as drill } from './find-it.svelte.ts';
  import { SHAPE_QUALITIES } from '../two-shapes/two-shapes.ts';
  import Segmented from '../../../common/Segmented.svelte';
  import Check from '../../../common/Check.svelte';
  import Fretboard from '../two-strings/Fretboard.svelte';
  import LessonBar from '../LessonBar.svelte';
  import type { Mark } from '../two-strings/two-strings.types.ts';
  import type { RootsOption } from './find-it.types.ts';

  const ROOT_OPTIONS: { value: RootsOption; label: string }[] = [
    { value: 'naturals', label: 'Naturals' },
    { value: 'all', label: 'All 12' },
  ];

  onMount(() => scrollTo(0, 0));

  const places = $derived(drill.target ? placesOf(drill.target) : []);
  // The root on the fretboard: under the barre of each shape, on the low E or A string.
  const roots = $derived(
    places.flatMap((chord): Mark[] => {
      const { position } = chord;
      if (!position || !drill.target) return [];
      return [{ string: position.shape, fret: position.fret, name: BARRE_QUALITIES[drill.target.quality].roots[drill.target.rootPc], kind: 'answer' }];
    }),
  );
  const missed = $derived(drill.phase === 'answer');
</script>

<div class="learn-head">
  <a class="btn small ghost lesson-back" href="#learn" id="lessonBack">
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg>All lessons
  </a>
  <span class="kicker">Lesson 3 · {RUN_LENGTH} chords · timed</span>
  <h1 class="learn-title small">Find it</h1>
  <p class="learn-lede">A chord comes up. Play it as a barre chord, in either shape, anywhere on the neck.</p>
</div>

<section class="drill" class:running={drill.running} id="findDrill" aria-label="Find it">
  <div class="drill-top">
    <span class="drill-clock" id="findClock">{formatSeconds(drill.elapsed)}</span>
    <span class="drill-count" id="findCount">{drill.index} / {RUN_LENGTH}</span>
    <span class="spacer"></span>
    {#if drill.last}
      <span class="drill-last" class:miss={!drill.last.found} id="findLast">
        {#if drill.last.found}<Check />{drill.last.name} · {formatSeconds(drill.last.seconds)}{:else}{drill.last.name}: time's up{/if}
      </span>
    {/if}
  </div>

  <div class="drill-prompt" aria-live="polite">
    {#if drill.target}
      <span class="drill-note" class:missed id="findChord">{drill.target.name}</span>
    {:else if drill.summary}
      <span class="drill-note small" id="findSummary">{drill.summary.found} of {drill.summary.asked}</span>
      <span class="drill-where"
        >found{drill.summary.seconds !== null ? `, ${formatSeconds(drill.summary.seconds)} on average` : ''}{drill.summary.hints
          ? `, ${drill.summary.hints} hint${drill.summary.hints > 1 ? 's' : ''}`
          : ''}</span
      >
    {:else}
      <span class="drill-note small">Ready?</span>
      <span class="drill-where">{RUN_LENGTH} chords. Press Start, or Space</span>
    {/if}
  </div>

  {#if drill.target}
    <div class="find-hints" id="findHints">
      {#if drill.hints >= 1}
        <Fretboard marks={roots} />
      {/if}
      {#if drill.hints >= 2}
        <div class="find-charts" id="findCharts">
          {#each places as chord (chord.id)}
            <figure class="play-chart">
              {@html chordDiagramSVG(chord)}
              {#if chord.position}<figcaption>{positionText(chord.position)}</figcaption>{/if}
            </figure>
          {/each}
        </div>
      {/if}
      {#if drill.phase === 'playing' && drill.hints < HINTS}
        <button type="button" class="btn" id="findHint" onclick={() => drill.hint()}>
          {drill.hints === 0 ? "Where's the root?" : 'Which shape?'}<kbd aria-hidden="true">H</kbd>
        </button>
      {/if}
    </div>
  {/if}
  <div class="drill-progress" aria-hidden="true"><span style:width="{(drill.elapsed / LIMIT) * 100}%"></span></div>
</section>

<section class="controls card drill-options" aria-label="Run options">
  <div class="control">
    <span class="field-label" id="findQualitiesLabel">Chords</span>
    <div class="chips" id="findQualities" role="group" aria-labelledby="findQualitiesLabel">
      {#each SHAPE_QUALITIES as quality (quality)}
        <button
          type="button"
          class="chip"
          data-quality={quality}
          aria-pressed={drill.options.qualities.includes(quality) ? 'true' : 'false'}
          disabled={drill.running}
          onclick={() => drill.toggleQuality(quality)}>{BARRE_QUALITIES[quality].label}</button
        >
      {/each}
    </div>
  </div>
  <div class="control">
    <span class="field-label" id="findRootsLabel">Roots</span>
    <Segmented
      id="findRoots"
      aria-labelledby="findRootsLabel"
      options={ROOT_OPTIONS}
      value={drill.options.roots}
      disabled={drill.running}
      onpick={(v) => drill.setRoots(v)}
    />
  </div>
  <span class="spacer"></span>
  <button type="button" class="btn primary start" class:running={drill.running} id="findStart" onclick={() => drill.toggle()}>
    <svg class="icon-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" /></svg>
    <svg class="icon-stop" viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="3.5" width="9" height="9" rx="1.5" /></svg>
    <span>{drill.running ? 'Stop' : 'Start'}</span>
    <kbd aria-hidden="true">Space</kbd>
  </button>
</section>

<div class="drill-foot">
  {#if drill.best}
    <span class="drill-solid" id="findBest"
      >Best run <strong>{drill.best.found} of {drill.best.asked}</strong>{drill.best.seconds !== null ? ` · ${formatSeconds(drill.best.seconds)}` : ''}{drill.best
        .hints
        ? ` · ${drill.best.hints} hint${drill.best.hints > 1 ? 's' : ''}`
        : ''}</span
    >
  {/if}
  {#if drill.status}<span class="hint" id="findStatus" role="status">{drill.status}</span>{/if}
</div>

<LessonBar heard={drill.heard || 'Play a chord.'} />
