<!-- The run options under the stage: Challenge or Practice, time per chord, shuffled or in order, chords per run, and what the stage shows. -->
<script lang="ts">
  import { RUN_OPTIONS, TIME_STEP } from "../../settings/settings.ts";
  import { formatSeconds } from "../../common/format.ts";
  import {
    setMode,
    setOrder,
    setRunLength,
    setShowChart,
    setShowNext,
    setTimeLimit,
  } from "./run-setup.ts";
  import { settings } from "../../settings/settings.svelte.ts";
  import Segmented from "../../common/Segmented.svelte";
  import type { Mode, Order } from "../../settings/settings.types.ts";

  const MODES: { value: Mode; label: string }[] = [
    { value: "challenge", label: "Challenge" },
    { value: "practice", label: "Practice" },
  ];
  // Practice always picks by spaced repetition: only challenges have an order.
  const ORDERS: { value: Order; label: string }[] = [
    { value: "random", label: "Shuffle" },
    { value: "sequential", label: "In order" },
  ];
  const LENGTHS = RUN_OPTIONS.map((n) => ({
    value: n,
    label: n ? String(n) : "∞",
    ariaLabel: n ? undefined : "Endless",
  }));
</script>

<section class="controls card run-options" aria-label="Run settings">
  <div class="control" id="modeControl">
    <span class="field-label" id="modeLabel">Mode</span>
    <Segmented
      class="mode-seg"
      id="modeSeg"
      aria-labelledby="modeLabel"
      options={MODES}
      value={settings.mode}
      onpick={setMode}
    />
  </div>
  <div class="control" id="timeField" hidden={settings.mode === "practice"}>
    <span class="field-label" id="timeLabel">Time per chord</span>
    <div class="stepper">
      <button
        type="button"
        class="btn icon"
        id="timeDown"
        aria-label="Less time"
        onclick={() => setTimeLimit(settings.timeLimit - TIME_STEP)}
      >
        −
      </button>
      <output class="time-value" id="timeValue" aria-labelledby="timeLabel">
        {formatSeconds(settings.timeLimit)}
      </output>
      <button
        type="button"
        class="btn icon"
        id="timeUp"
        aria-label="More time"
        onclick={() => setTimeLimit(settings.timeLimit + TIME_STEP)}
      >
        +
      </button>
    </div>
  </div>
  <div class="control" id="orderField" hidden={settings.mode === "practice"}>
    <span class="field-label" id="orderLabel">Order</span>
    <Segmented
      id="orderSeg"
      aria-labelledby="orderLabel"
      options={ORDERS}
      value={settings.order}
      onpick={setOrder}
    />
  </div>
  <div class="control">
    <span class="field-label" id="runLabel">Chords per run</span>
    <Segmented
      id="runSeg"
      aria-labelledby="runLabel"
      options={LENGTHS}
      value={settings.runLength}
      onpick={setRunLength}
    />
  </div>
  <div class="control">
    <span class="field-label" id="showLabel">Show</span>
    <div class="toggles" role="group" aria-labelledby="showLabel">
      <label class="toggle" title="Chord chart (H)">
        <input
          type="checkbox"
          id="showChart"
          checked={settings.showChart}
          onchange={(e) => setShowChart(e.currentTarget.checked)}
        /><span>Chart</span>
      </label>
      <label class="toggle" title="The next chord, waiting to the right">
        <input
          type="checkbox"
          id="showNext"
          checked={settings.showNext}
          onchange={(e) => setShowNext(e.currentTarget.checked)}
        /><span>Next</span>
      </label>
    </div>
  </div>
</section>
