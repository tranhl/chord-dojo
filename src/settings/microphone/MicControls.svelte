<!--
  The microphone's controls once it's on: which input, its level against the noise gate, the gate,
  and Calibrate. Shown in Settings and in the intro alike; `prefix` names their elements
  (micGate, introGate, ...).
-->
<script lang="ts">
  import { meterPercent, mic } from '../../common/audio/mic.svelte.ts';
  import { settings } from '../settings.svelte.ts';
  import DevicePicker from './DevicePicker.svelte';
  import StrumDot from './StrumDot.svelte';

  let { prefix }: { prefix: string } = $props();
</script>

<div class="mic-controls">
  <label class="row">
    <span class="row-label">Input</span>
    <DevicePicker id="{prefix}Device" />
  </label>

  <div class="meter-wrap">
    <div class="meter" title="Input level (guitar range)">
      <div class="meter-fill" class:open={mic.level?.voiced} id="{prefix}Meter" style:width={mic.level ? `${mic.level.percent}%` : undefined}></div>
      <div class="meter-gate" id="{prefix}GateLine" style:left="{meterPercent(settings.gateDb)}%"></div>
    </div>
    <StrumDot />
  </div>

  <div class="row">
    <label class="row-label" for="{prefix}Gate">Noise gate</label>
    <input type="range" id="{prefix}Gate" min="-80" max="-20" step="1" value={settings.gateDb} oninput={(e) => mic.setGate(Number(e.currentTarget.value))} />
    <output id="{prefix}GateValue" for="{prefix}Gate">{settings.gateDb} dB</output>
  </div>
  <button type="button" class="btn small" id="{prefix}Calibrate" disabled={mic.calibrating} onclick={() => mic.calibrate()}
    >{mic.calibrating ? 'Stay quiet…' : 'Calibrate'}</button
  >
</div>
