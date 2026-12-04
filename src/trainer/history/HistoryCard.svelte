<!--
  The History card: totals, the trend of change times, recent runs and how each chord is coming
  along, from the runs and spaced-repetition cards saved in this browser.
-->
<script lang="ts">
  import { CHORD_MAP, chordLabel, chordOf } from '../../common/chords/chords.ts';
  import { formatClock, formatSeconds, formatTotal, formatWhen, percent, runSetup } from '../../common/format.ts';
  import { historyTotals, runSummary } from './history.ts';
  import { averageTime, cardStatus } from './spaced.ts';
  import { history } from './history.svelte.ts';
  import { runChordIds, settings } from '../../settings/settings.svelte.ts';
  import TrendChart from './TrendChart.svelte';
  import type { Result } from '../attempt.types.ts';
  import type { RunRecord } from './history.types.ts';
  import type { CardStatus } from './spaced.types.ts';

  const RECENT_RUNS = 8;
  const RESULT_LABEL: Record<Result, string> = { correct: 'right', slow: 'too slow', wrong: 'wrong', buzz: 'buzzing', silent: 'nothing heard', skipped: 'skipped' };
  const STATUS_LABEL: Record<CardStatus, string> = { missed: 'Needs work', learning: 'Learning', solid: 'Solid', new: 'Not scored yet' };
  const ORDER_LABEL: Record<string, string | undefined> = { random: 'Shuffle', sequential: 'In order', focus: 'Focus' };
  const RANK: Record<CardStatus, number> = { missed: 0, learning: 1, new: 2, solid: 3 };

  const runs = $derived(history.runs);
  const cards = $derived(history.cards);
  const hasRuns = $derived(runs.length > 0);
  const hasCards = $derived(Object.keys(cards).length > 0);
  const totals = $derived(historyTotals(runs));

  const recent = $derived(
    runs
      .slice(-RECENT_RUNS)
      .reverse()
      .map((record) => {
        const summary = runSummary(record);
        const bits = [`${summary.played} chord${summary.played === 1 ? '' : 's'}`, runSetup(record)];
        if (record.mode !== 'practice') bits.push(ORDER_LABEL[record.order] ?? record.order);
        if (summary.averageTime !== null) bits.push(`${formatSeconds(summary.averageTime)} per change`);
        if (!record.hard) bits.push('no buzz check');
        if (!record.complete && record.planned) bits.push('stopped early');
        return { record, summary, meta: bits.join(' · ') };
      }),
  );

  const inRun = $derived(new Set(runChordIds()));
  /** Every chord that has been scored or is being practised, weakest first. */
  const progress = $derived(
    !hasRuns
      ? []
      : [...CHORD_MAP.keys()]
      .filter((id) => cards[id] || inRun.has(id))
      .sort((a, b) => RANK[cardStatus(cards[a])] - RANK[cardStatus(cards[b])] || (cards[a]?.ease ?? 9) - (cards[b]?.ease ?? 9))
      .map((id) => {
        const card = cards[id];
        const status = cardStatus(card);
        const time = averageTime(card);
        const title = card?.seen
          ? `${STATUS_LABEL[status]}: ${card.correct} of ${card.seen} right overall, ${card.reps} in a row now` +
            (time === null ? '' : `; ${formatSeconds(time)} per change on average`)
          : STATUS_LABEL[status];
        return { id, status, time, title };
      }),
  );

  const tick = (record: RunRecord, i: number) => {
    const result = record.results[i];
    const time = record.times[i] === null ? '' : `, ${formatSeconds(record.times[i])}`;
    return { result, title: `${chordLabel(chordOf(record.chords[i]))}: ${result ? RESULT_LABEL[result] : 'not scored'}${time}` };
  };

  function exportHistory() {
    const data = history.export($state.snapshot(settings));
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `chord-dojo-history-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function clearHistory() {
    const ok = window.confirm('Delete all saved runs and chord progress from this browser? Your settings are kept. This can’t be undone.');
    if (ok) history.clear();
  }
</script>

<section class="card runs-card" aria-labelledby="runsHeading">
  <div class="card-head">
    <h2 id="runsHeading">History</h2>
    <div class="card-actions" id="historyActions" hidden={!hasRuns && !hasCards}>
      <button type="button" class="btn ghost small" id="exportHistory" onclick={exportHistory}>Export</button>
      <button type="button" class="btn ghost small" id="clearHistory" onclick={clearHistory}>Clear</button>
    </div>
  </div>
  <p class="hint" id="historyEmpty" hidden={hasRuns}>
    Each run you finish or stop is saved here, in this browser. Runs are scored through the microphone.
  </p>
  <div class="runs-body" id="historyBody" hidden={!hasRuns}>
      <div class="score-stats">
        <div class="stat"><span class="stat-value" id="totalRuns">{totals.runs}</span><span class="stat-label">Runs</span></div>
        <div class="stat"><span class="stat-value" id="totalTime">{formatTotal(totals.seconds)}</span><span class="stat-label">Time practised</span></div>
        <div class="stat"><span class="stat-value" id="totalChords">{totals.chords}</span><span class="stat-label">Chords played</span></div>
        <div class="stat">
          <span class="stat-value" id="recentAccuracy">{percent(totals.recentAccuracy)}</span><span class="stat-label">Accuracy, last 10 runs</span>
        </div>
      </div>

      <TrendChart {runs} />

      <div>
        <h3 class="sub-head">Recent runs</h3>
        <ol class="run-list" id="runList">
          {#each recent as { record, summary, meta } (record)}
            <li class="run-item">
              <div class="run-main"><span class="run-when">{formatWhen(record.started)}</span><span class="run-meta">{meta}</span></div>
              <ol class="run-strip" aria-hidden="true">
                {#each record.chords as _, i (i)}
                  {@const t = tick(record, i)}
                  <li class={t.result ?? 'unscored'} title={t.title}></li>
                {/each}
              </ol>
              <span class="run-score" title={summary.scored ? `${summary.correct} of ${summary.scored} right` : 'Not scored'}
                >{summary.scored ? percent(summary.accuracy) : formatClock(record.seconds)}</span
              >
            </li>
          {/each}
        </ol>
      </div>

      <div id="chordProgressWrap" hidden={!hasCards}>
        <h3 class="sub-head">Chords</h3>
        <ul class="chord-progress" id="chordProgress">
          {#each progress as chord (chord.id)}
            <li class="progress-chip {chord.status}" title={chord.title}>
              <span class="key {chord.status}"></span><strong>{chordLabel(chordOf(chord.id))}</strong><span
                >{chord.time === null ? '–' : formatSeconds(chord.time)}</span
              >
            </li>
          {/each}
        </ul>
        <p class="hint legend">
          <span class="key missed"></span>Needs work <span class="key learning"></span>Learning
          <span class="key solid"></span>Solid (right 3+ times running) <span class="key new"></span>Not scored yet
        </p>
      </div>
  </div>
</section>
