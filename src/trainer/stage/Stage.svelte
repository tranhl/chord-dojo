<!--
  The Chords view's stage: the chord to play (with the next one waiting), the clock, what the
  microphone hears, and Start. Between runs it shows what Start will do, or how the last run went.
-->
<script lang="ts">
  import { mic } from '../../common/audio/mic.svelte.ts';
  import { runChordIds, settings } from '../../settings/settings.svelte.ts';
  import { trainer } from '../trainer.svelte.ts';
  import Carousel from './Carousel.svelte';
  import LiveReadout from './LiveReadout.svelte';
  import ReadyPanel from './ReadyPanel.svelte';
  import ResultsPanel from './ResultsPanel.svelte';
  import { verdictText } from './verdict.ts';

  const idle = $derived(!trainer.running);
  const progress = $derived(trainer.progress.value);
</script>

<section
  class="stage card"
  class:idle
  class:results={idle && trainer.lastResult}
  class:counting={trainer.phase === 'countin'}
  class:practice={settings.mode === 'practice'}
  class:no-chart={!settings.showChart}
  id="stage"
  aria-label="Practice"
>
  <div class="stage-top">
    <div class="stage-left">
      <span class="timer" id="timer" aria-hidden="true">{trainer.timer}</span>
      <span class="run-count" id="runCount">{trainer.runCount}</span>
    </div>
    <div class="last-verdict {trainer.lastVerdict?.result ?? ''}" id="lastVerdict" aria-live="polite">
      {trainer.lastVerdict ? verdictText(trainer.lastVerdict) : ''}
    </div>
  </div>
  <p class="status" id="status">{trainer.status}</p>
  <!-- Between runs: what Start will do, or how the last run went. -->
  <div class="stage-panel" id="stagePanel" hidden={!idle}>
    {#if idle}
      {#if trainer.lastResult}
        <ResultsPanel report={trainer.lastResult} />
      {:else}
        <ReadyPanel />
      {/if}
    {/if}
  </div>
  <!-- The chord to play, with the next one waiting faded to its right. -->
  <Carousel />
  <p class="sr-only" id="chordAnnounce" aria-live="polite">{trainer.announce}</p>
  <div class="stage-bottom">
    <LiveReadout />
    <div class="stage-actions">
      <button
        type="button"
        class="btn primary start"
        class:running={trainer.running}
        id="startBtn"
        disabled={runChordIds().length === 0 && trainer.phase === 'idle'}
        onclick={() => trainer.toggle()}
      >
        <svg class="icon-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" /></svg>
        <svg class="icon-stop" viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="3.5" width="9" height="9" rx="1.5" /></svg>
        <span id="startLabel">{trainer.running ? 'Stop' : 'Start'}</span>
        <kbd aria-hidden="true">Space</kbd>
      </button>
      <button
        type="button"
        class="btn skip"
        id="skipBtn"
        hidden={!(trainer.phase === 'playing' && settings.mode === 'practice')}
        onclick={() => trainer.skip()}>Skip <kbd aria-hidden="true">→</kbd></button
      >
    </div>
  </div>
  <div class="progress" aria-hidden="true">
    <div
      class="progress-fill"
      class:low={trainer.progress.low}
      id="progress"
      style:transform={progress == null ? undefined : `scaleX(${progress.toFixed(4)})`}
    ></div>
  </div>
</section>
