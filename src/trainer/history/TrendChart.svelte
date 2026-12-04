<!-- Column chart of the average change time in recent runs; hover or focus a column for its details. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { formatSeconds, formatWhen, runSetup } from '../../common/format.ts';
  import { runSummary } from './history.ts';
  import type { RunRecord } from './history.types.ts';

  let { runs }: { runs: RunRecord[] } = $props();

  const TREND_RUNS = 30;

  const timed = $derived(runs.filter((r) => runSummary(r).averageTime !== null).slice(-TREND_RUNS));
  const top = $derived(timed.length < 2 ? 2 : Math.max(2, Math.ceil(Math.max(...timed.map((r) => runSummary(r).averageTime ?? 0))))); // whole seconds, at least 2
  const columns = $derived(
    timed.map((record) => {
      const summary = runSummary(record);
      const value = summary.averageTime ?? 0; // every run here has one (see timed)
      return {
        record,
        value,
        height: value / top,
        detail: `per change · ${summary.correct}/${summary.scored} right · ${formatWhen(record.started)} · ${runSetup(record)}`,
      };
    }),
  );

  let figure: HTMLElement;
  let tipEl: HTMLDivElement;
  let tip = $state<{ value: string; detail: string; left: number; top: number } | null>(null); // for the column hovered or focused

  async function showTip(event: { currentTarget: HTMLElement }, column: { value: number; detail: string; height: number }) {
    const col = event.currentTarget;
    tip = { value: formatSeconds(column.value), detail: column.detail, left: 0, top: 0 };
    // Place it once it has its size: just above the column, inside the figure.
    await tick();
    const box = figure.getBoundingClientRect();
    const rect = col.getBoundingClientRect();
    const half = tipEl.offsetWidth / 2;
    const centre = rect.left + rect.width / 2 - box.left;
    tip = {
      ...tip,
      left: Math.min(box.width - half, Math.max(half, centre)),
      top: rect.top - box.top + (1 - column.height) * rect.height - 6,
    };
  }

  // A new set of runs hides the tip.
  $effect(() => {
    void runs;
    tip = null;
  });
</script>

<figure class="trend" id="trend" hidden={timed.length < 2} bind:this={figure}>
  <figcaption class="sub-head">Average change time per run</figcaption>
  <div class="trend-plot" id="trendPlot">
    {#if timed.length >= 2}
      <div class="trend-chart">
        <div class="trend-axis" aria-hidden="true"><span>{top} s</span><span>{top / 2} s</span><span>0 s</span></div>
        <div class="trend-area">
          <div class="trend-grid" aria-hidden="true"><span></span><span></span><span></span></div>
          <div class="trend-cols">
            {#each columns as column, i (column.record)}
              <button
                type="button"
                class="trend-col"
                style:--v={column.height.toFixed(3)}
                aria-label="{formatSeconds(column.value)} {column.detail}"
                onpointerenter={(e) => showTip(e, column)}
                onfocus={(e) => showTip(e, column)}
                onpointerleave={() => (tip = null)}
                onblur={() => (tip = null)}
              >
                <span class="trend-bar"></span>
                {#if i === columns.length - 1}
                  <!-- Label only the latest run; the axis and the tooltip carry the rest. -->
                  <span class="trend-label">{formatSeconds(column.value)}</span>
                {/if}
              </button>
            {/each}
          </div>
        </div>
      </div>
    {/if}
  </div>
  <div
    class="trend-tip"
    id="trendTip"
    role="status"
    hidden={!tip}
    bind:this={tipEl}
    style:left={tip ? `${tip.left}px` : undefined}
    style:top={tip ? `${tip.top}px` : undefined}
  >
    {#if tip}<strong>{tip.value}</strong> {tip.detail}{/if}
  </div>
</figure>
