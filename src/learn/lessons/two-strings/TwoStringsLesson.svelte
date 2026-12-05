<!--
  Lesson 1, the notes on two strings: a timed drill (see two-strings.svelte.ts). Between
  runs the fretboard is a map of every note, the solid ones filled.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { formatSeconds } from '../../../common/format.ts';
  import { RUN_LENGTH, SOLID_RUN, SOLID_SECONDS, STRINGS, TARGETS, TIME_PER_NOTE } from './two-strings.ts';
  import { twoStrings as drill } from './two-strings.svelte.ts';
  import Segmented from '../../../common/Segmented.svelte';
  import Check from '../../../common/Check.svelte';
  import Fretboard from './Fretboard.svelte';
  import LessonBar from '../LessonBar.svelte';
  import type { NotesOption, StringsOption } from './two-strings.types.ts';

  const STRING_OPTIONS: { value: StringsOption; label: string }[] = [
    { value: 'E', label: 'Low E' },
    { value: 'A', label: 'A' },
    { value: 'both', label: 'Both' },
  ];
  const NOTE_OPTIONS: { value: NotesOption; label: string }[] = [
    { value: 'naturals', label: 'Naturals' },
    { value: 'all', label: 'All 12' },
  ];

  onMount(() => scrollTo(0, 0));

  const playing = $derived(drill.note !== null);
  const solid = $derived(new Set(TARGETS.filter((t) => drill.stats[t.id]?.solid).map((t) => t.id)));
</script>

<div class="learn-head">
  <a class="btn small ghost lesson-back" href="#learn" id="lessonBack">
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg>All lessons
  </a>
  <span class="kicker">Lesson 1 · {TARGETS.length} notes · timed</span>
  <h1 class="learn-title small">Notes on two strings</h1>
  <p class="learn-lede">
    Every barre chord's root sits on the low E or A string. A note comes up with its string: find it there before the time runs out.
  </p>
</div>

<section class="drill" class:running={drill.running} id="drill" aria-label="Notes on two strings">
  <div class="drill-top">
    <span class="drill-clock" id="drillClock">{playing ? formatSeconds(drill.left) : formatSeconds(drill.options.time)}</span>
    <span class="drill-count" id="drillCount">{drill.index} / {RUN_LENGTH}</span>
    <span class="spacer"></span>
    {#if drill.last}
      <span class="drill-last" class:miss={!drill.last.right} id="drillLast">
        {#if drill.last.right}<Check />{drill.last.name} · {formatSeconds(drill.last.seconds)}{:else}{drill.last.name}: time's up{/if}
      </span>
    {/if}
  </div>

  <div class="drill-prompt" aria-live="polite">
    {#if drill.note}
      <span class="drill-note" id="drillNote">{drill.note.name}</span>
      <span class="drill-where" id="drillWhere">on the {STRINGS[drill.note.string].label} string</span>
    {:else if drill.summary}
      <span class="drill-note small" id="drillSummary">{drill.summary.right} of {drill.summary.asked}</span>
      <span class="drill-where"
        >found{drill.summary.seconds !== null ? `, in ${formatSeconds(drill.summary.seconds)} on average` : ''}</span
      >
    {:else}
      <span class="drill-note small">Ready?</span>
      <span class="drill-where">{RUN_LENGTH} notes. Press Start, or Space</span>
    {/if}
  </div>

  <Fretboard marks={drill.marks} asked={drill.note?.string ?? null} map={!drill.running} {solid} />

  {#if drill.feedback}
    <p class="drill-feedback" id="drillFeedback">{drill.feedback}</p>
  {/if}
  <p class="drill-hint">
    {#if drill.running}
      Use the dots as landmarks. On the low E string, frets 3, 5, 7 and 12 are G, A, B and E. On the A string they're C, D, E and A.
    {:else}
      Every note on both strings, to fret 12. The filled ones are solid: found first time, in under {SOLID_SECONDS} seconds, {SOLID_RUN} times running.
    {/if}
  </p>
  <div class="drill-progress" aria-hidden="true"><span style:width="{(drill.index / RUN_LENGTH) * 100}%"></span></div>
</section>

<section class="controls card drill-options" aria-label="Drill options">
  <div class="control">
    <span class="field-label" id="drillStringsLabel">String</span>
    <Segmented
      id="drillStrings"
      aria-labelledby="drillStringsLabel"
      options={STRING_OPTIONS}
      value={drill.options.strings}
      disabled={drill.running}
      onpick={(v) => drill.setStrings(v)}
    />
  </div>
  <div class="control">
    <span class="field-label" id="drillNotesLabel">Notes</span>
    <Segmented
      id="drillNotes"
      aria-labelledby="drillNotesLabel"
      options={NOTE_OPTIONS}
      value={drill.options.notes}
      disabled={drill.running}
      onpick={(v) => drill.setNotes(v)}
    />
  </div>
  <div class="control">
    <span class="field-label" id="drillTimeLabel">Time per note</span>
    <div class="stepper">
      <button
        type="button"
        class="btn icon"
        aria-label="Less time"
        disabled={drill.running || drill.options.time <= TIME_PER_NOTE.min}
        onclick={() => drill.setTime(drill.options.time - TIME_PER_NOTE.step)}>−</button
      >
      <output class="time-value" id="drillTime" aria-labelledby="drillTimeLabel">{formatSeconds(drill.options.time)}</output>
      <button
        type="button"
        class="btn icon"
        aria-label="More time"
        disabled={drill.running || drill.options.time >= TIME_PER_NOTE.max}
        onclick={() => drill.setTime(drill.options.time + TIME_PER_NOTE.step)}>+</button
      >
    </div>
  </div>
  <span class="spacer"></span>
  <button type="button" class="btn primary start" class:running={drill.running} id="drillStart" onclick={() => drill.toggle()}>
    <svg class="icon-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" /></svg>
    <svg class="icon-stop" viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="3.5" width="9" height="9" rx="1.5" /></svg>
    <span>{drill.running ? 'Stop' : 'Start'}</span>
    <kbd aria-hidden="true">Space</kbd>
  </button>
</section>

<div class="drill-foot">
  <span class="drill-solid" id="drillSolid"><strong>{drill.solid}</strong> of {TARGETS.length} notes solid</span>
  {#if drill.status}<span class="hint" id="drillStatus" role="status">{drill.status}</span>{/if}
</div>
<p class="hint">Pick the note on its own, as the tuner hears it. The app hears the note, not the string, so the same pitch played on another string counts too.</p>

<LessonBar heard={drill.heard || 'Play a note.'} />
