<!--
  Lesson 2, the two shapes: the eight on a board (see two-shapes.svelte.ts), the E shape's row
  over the A shape's, major to m7. Each chart is the chord at its row's fret, each string named
  by the part it plays; a finger a quality moves from the major shape is hollow where it was.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { BARRE_FRET_MAX, BARRE_FRET_MIN, BARRE_SHAPE_IDS, BARRE_SHAPES } from '../../../common/chords/barre.ts';
  import { barreChordAt } from '../../../common/chords/chords.ts';
  import { chordDiagramSVG } from '../../../common/chords/diagram.ts';
  import { describeStrings } from '../../../common/audio/chroma.ts';
  import { LESSON_SHAPES, movedFromMajor, rolesOf, SHAPE_QUALITIES } from './two-shapes.ts';
  import { twoShapes as lesson } from './two-shapes.svelte.ts';
  import Check from '../../../common/Check.svelte';
  import LessonBar from '../LessonBar.svelte';
  import type { BarreShape } from '../../../common/chords/chords.types.ts';
  import type { ShapeQuality } from './two-shapes.types.ts';

  onMount(() => scrollTo(0, 0));

  /** A cell's chord, and its chart: each string's part, the moved fingers' places hollow. */
  function cell(shape: BarreShape, quality: ShapeQuality, fret: number) {
    const chord = barreChordAt(shape, quality, fret);
    const moved = movedFromMajor(shape, quality);
    const svg = chordDiagramSVG(chord, {
      labels: rolesOf(chord),
      marked: moved.map((m) => m.string),
      ghosts: moved.map((m) => ({ string: m.string, fret: fret + m.from })),
    });
    return { chord, svg };
  }
</script>

<div class="learn-head">
  <a class="btn small ghost lesson-back" href="#learn" id="lessonBack">
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg>All lessons
  </a>
  <span class="kicker">Lesson 2 · {LESSON_SHAPES.length} shapes</span>
  <h1 class="learn-title small">The two shapes</h1>
  <p class="learn-lede">
    The E shape has its root on the low E string, the A shape on the A string. Move a finger or two and each makes four chords. Play all eight, with the
    barre anywhere.
  </p>
</div>

<section class="shape-board" id="shapeBoard" aria-label="The eight shapes">
  {#each BARRE_SHAPE_IDS as shape (shape)}
    {@const fret = lesson.frets[shape]}
    <div class="sb-row">
      <div class="sb-head">
        <h2 class="sb-shape">{shape} shape</h2>
        <span class="sb-root">Root on {describeStrings([BARRE_SHAPES[shape].rootString])}</span>
        <div class="stepper sb-fret" role="group" aria-label="Where the {shape} shape's charts are">
          <button type="button" class="btn icon" aria-label="Down a fret" disabled={fret <= BARRE_FRET_MIN} onclick={() => lesson.nudge(shape, -1)}>−</button>
          <output id="shapeFret{shape}">fret {fret}</output>
          <button type="button" class="btn icon" aria-label="Up a fret" disabled={fret >= BARRE_FRET_MAX} onclick={() => lesson.nudge(shape, 1)}>+</button>
        </div>
      </div>
      <div class="sb-cells">
        {#each SHAPE_QUALITIES as quality (quality)}
          {@const id = `${shape}-${quality}`}
          {@const { chord, svg } = cell(shape, quality, fret)}
          {@const played = lesson.played.includes(id)}
          <button
            type="button"
            class="sb-cell"
            class:asked={lesson.asked === id}
            class:played
            class:now={lesson.now === id}
            id="shape-{id}"
            aria-pressed={lesson.asked === id ? 'true' : 'false'}
            aria-label="{chord.name}, the {shape} shape at fret {fret}{played ? ', played' : ''}"
            onclick={() => lesson.ask(id)}
          >
            <span class="sb-top">
              <span class="sb-name">{chord.name}</span>
              {#if played}<Check />{:else if lesson.asked === id}<span class="chart-tag">Play this</span>{/if}
            </span>
            {@html svg}
          </button>
        {/each}
      </div>
    </div>
  {/each}
</section>

<div class="drill-foot">
  <span class="drill-solid" id="shapesPlayed"><strong>{lesson.played.length}</strong> of {LESSON_SHAPES.length} played</span>
  {#if lesson.done}<a class="btn primary" href="#learn/find-it" id="shapesNext">Next: Find it</a>{/if}
</div>

<LessonBar heard={lesson.heard || 'Play the shape marked.'} />
