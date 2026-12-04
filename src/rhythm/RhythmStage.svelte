<!--
  The Rhythm view's stage: the chord for this bar (and the next), the lane of strums with the
  one being played, Start, and after a run how it went.
-->
<script lang="ts">
  import { CHORD_MAP, chordOf } from '../common/chords/chords.ts';
  import { chordDiagramSVG } from '../common/chords/diagram.ts';
  import { SIXTEENTHS } from './rhythm.ts';
  import { rhythm } from './rhythm.svelte.ts';
  import { settings } from '../settings/settings.svelte.ts';
  import RhythmResults from './RhythmResults.svelte';
  import { ARROWS, barText, counts, slotLabel } from './text.ts';

  const position = $derived(rhythm.running ? rhythm.position : null);
  const done = $derived(!rhythm.running && rhythm.result !== null);
  const pattern = $derived(rhythm.pattern);
  const labels = $derived(counts(pattern.slots.length));

  // The chord for the bar on show (before a run: the first), and the one after it.
  const bars = $derived.by((): [string, string | undefined] => {
    if (position) return [position.bars[position.shownBar].chordId, position.bars[position.shownBar + 1]?.chordId];
    const { chords } = rhythm.progression;
    return [chords[0], chords[1]];
  });
  const chord = $derived(chordOf(bars[0]));
  const next = $derived(bars[1] ? CHORD_MAP.get(bars[1]) : null);

  const where = $derived.by(() => {
    if (position) {
      if (position.counting) return `Count-in ${position.beat}`;
      return position.over ? 'Last bar' : `Bar ${position.bar + 1} of ${position.bars.length}`;
    }
    if (rhythm.running || done) return '';
    return `${rhythm.progression.label}, ${settings.repeats}× through`;
  });

  const last = $derived(rhythm.running ? rhythm.lastBar : null);

  const slotClass = (i: number) => {
    const slot = position?.slots[i];
    const strum = slot ? slot.strum : Boolean(pattern.slots[i]);
    return ['slot', labels[i].beat ? 'on' : 'off', strum ? 'strum' : '', slot?.now ? 'now' : '', slot?.grade ?? ''].join(' ').trim();
  };
</script>

<section
  class="card rhythm-stage"
  class:running={rhythm.running}
  class:counting={position?.counting}
  class:done
  id="rhythmStage"
  aria-label="Rhythm"
  data-downbeat={rhythm.downbeat ?? undefined}
>
  <div class="rhythm-top">
    <span class="rhythm-where" id="rhythmWhere">{where}</span>
    <span class="rhythm-last {last ? (last.result === 'clean' ? 'good' : 'bad') : ''}" id="rhythmLast" aria-live="polite"
      >{last ? `${last.result === 'clean' ? '✓' : '✗'} ${chordOf(last.chordId).name}: ${barText(last)}` : ''}</span
    >
  </div>
  <div class="rhythm-play" id="rhythmPlay" hidden={done}>
    <div class="rhythm-chords">
      <div class="rhythm-now">
        <span class="rhythm-name" id="rhythmName">{chord.name}</span>
        <div class="rhythm-diagram" id="rhythmDiagram" aria-hidden="true">{@html chordDiagramSVG(chord, { labels: false })}</div>
      </div>
      <span class="rhythm-next" id="rhythmNext">{next ? `then ${next.name}` : ''}</span>
    </div>
    <ol class="lane" class:sixteenths={pattern.slots.length === SIXTEENTHS} id="rhythmLane" aria-label="Strumming pattern, one bar">
      {#each labels as label, i (i)}
        <li class={slotClass(i)} aria-label={slotLabel(label, pattern.slots[i])}>
          <span class="arrow">{pattern.slots[i] ? ARROWS[pattern.slots[i]] : '·'}</span><span class="count">{label.count}</span>
        </li>
      {/each}
    </ol>
  </div>
  <div class="results rhythm-results" id="rhythmResults" hidden={!done}>
    {#if done && rhythm.result}<RhythmResults result={rhythm.result} />{/if}
  </div>
  <p class="status" id="rhythmStatus" aria-live="polite">{rhythm.status}</p>
  <button type="button" class="btn primary start" class:running={rhythm.running} id="rhythmStart" onclick={() => rhythm.toggle()}>
    <svg class="icon-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" /></svg>
    <svg class="icon-stop" viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="3.5" width="9" height="9" rx="1.5" /></svg>
    <span id="rhythmStartLabel">{rhythm.running ? 'Stop' : done ? 'Again' : 'Start'}</span>
    <kbd aria-hidden="true">Space</kbd>
  </button>
  <div class="progress" aria-hidden="true">
    <div class="progress-fill" id="rhythmProgress" style:transform="scaleX({rhythm.progress})"></div>
  </div>
</section>
