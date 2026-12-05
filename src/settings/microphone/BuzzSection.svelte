<!--
  Settings' Buzz detection section: the buzz meter while listening, the line where buzz starts
  counting (learned from the player's own correctly played chords), and how sensitive it is.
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
      ? `Learning your clean sound · ${learned}/${BASELINE_MIN_SAMPLES}`
      : level == null
        ? ''
        : level > threshold
          ? 'Buzzing'
          : 'Clean',
  );

  function setSensitivity(buzzSensitivity: BuzzSensitivity) {
    updateSettings({ buzzSensitivity });
    live.refresh();
  }
</script>

<section class="modal-section" id="buzzSection" aria-labelledby="buzzHeading">
  <h3 class="sub-head" id="buzzHeading">Buzz detection</h3>
  <p class="hint warn" id="buzzOff" hidden={available}>Off on the Distorted tone.</p>
  <div class="buzz-controls" id="buzzControls" hidden={!available}>
    {#if shown}
      <div class="row">
        <span class="row-label">Level</span>
        <div class="meter buzz-meter" title="Fret buzz level. The line marks where buzz starts counting.">
          <div
            class="meter-fill"
            class:open={level != null && level <= threshold}
            class:over={level != null && level > threshold}
            id="buzzFill"
            style:width="{level == null ? 0 : buzzPercent(level)}%"
          ></div>
          <div class="meter-gate" id="buzzMark" style:left="{buzzPercent(threshold)}%"></div>
        </div>
      </div>
      <p class="hint" id="buzzStatus">{status}</p>
    {/if}
    <div class="row">
      <span class="row-label" id="buzzSensLabel">Sensitivity</span>
      <Segmented id="buzzSeg" aria-labelledby="buzzSensLabel" options={SENSITIVITY} value={settings.buzzSensitivity} onpick={setSensitivity} />
    </div>
    <button type="button" class="btn small" id="relearnBuzz" disabled={learned === 0} onclick={relearnBuzz}>Re-learn clean sound</button>
  </div>
</section>
