<!--
  Buzz detection in Settings: the buzz meter, the line where buzz starts counting (learned from
  the player's own correctly played chords), and how sensitive it is.
-->
<script lang="ts">
  import { BASELINE_MIN_SAMPLES, BUZZ_FLOOR_DB, BUZZ_SENSITIVITY } from '../../common/audio/buzz.ts';
  import { currentBuzzThreshold, relearnBuzz } from '../../trainer/buzz.ts';
  import { live } from '../../trainer/live.svelte.ts';
  import { mic } from '../../common/audio/mic.svelte.ts';
  import { buzzDetectionOn, settings, updateSettings } from '../settings.svelte.ts';
  import Segmented from '../../common/Segmented.svelte';
  import type { BuzzSensitivity } from '../../common/audio/buzz.types.ts';

  const SENSITIVITY = Object.keys(BUZZ_SENSITIVITY)
    .filter((value): value is BuzzSensitivity => value in BUZZ_SENSITIVITY)
    .map((value) => ({ value, label: BUZZ_SENSITIVITY[value].label }));
  const buzzPercent = (db: number) => Math.min(100, Math.max(0, ((db - BUZZ_FLOOR_DB) / 80) * 100));

  const available = $derived(buzzDetectionOn());
  const shown = $derived(available && mic.state === 'on'); // the meter moves only while listening
  const level = $derived(live.buzzLevel);
  const threshold = $derived(currentBuzzThreshold());
  const learned = $derived(settings.buzzBaseline.length);
  const status = $derived(
    !shown
      ? ''
      : learned < BASELINE_MIN_SAMPLES
      ? `Learning your clean sound from correctly played chords (${learned}/${BASELINE_MIN_SAMPLES}). Until then only obvious buzz is flagged.`
      : level == null
        ? 'Strum to measure. The line marks where buzz starts counting.'
        : level > threshold
          ? 'Buzzing.'
          : 'Clean.',
  );

  function setSensitivity(buzzSensitivity: BuzzSensitivity) {
    updateSettings({ buzzSensitivity });
    live.refresh();
  }
</script>

<div class="buzz-panel" id="buzzPanel" role="group" aria-labelledby="buzzHeading">
  <p class="buzz-head"><strong id="buzzHeading">Buzz detection</strong> A chord counts only once it rings clean, with no fret buzz.</p>
  <p class="hint warn" id="buzzOff" hidden={available}>Off on the Distorted tone: distortion sounds like fret buzz.</p>
  <div class="buzz-controls" id="buzzControls" hidden={!available}>
    <div class="row">
      <span class="row-label">Buzz</span>
      <div class="meter buzz-meter" title="Fret buzz level. The line marks where buzz starts counting.">
        <div
          class="meter-fill"
          class:open={level != null && level <= threshold}
          class:over={level != null && level > threshold}
          id="buzzFill"
          style:width={shown ? `${level == null ? 0 : buzzPercent(level)}%` : undefined}
        ></div>
        <div class="meter-gate" id="buzzMark" style:left={shown ? `${buzzPercent(threshold)}%` : undefined}></div>
      </div>
    </div>
    <p class="hint" id="buzzStatus">{status}</p>
    <div class="row">
      <span class="row-label" id="buzzSensLabel">Sensitivity</span>
      <Segmented id="buzzSeg" aria-labelledby="buzzSensLabel" options={SENSITIVITY} value={settings.buzzSensitivity} onpick={setSensitivity} />
    </div>
    <button type="button" class="link" id="relearnBuzz" onclick={relearnBuzz}>Re-learn my clean sound (new guitar or mic)</button>
  </div>
</div>
