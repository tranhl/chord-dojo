<!-- How a Chords run went (see reportRun): accuracy, pace, best streak, and each chord's average change. -->
<script>
  import { CHORD_MAP } from '../../common/chords/chords.js';
  import { formatSeconds, percent, runSetup } from '../../common/format.js';

  let { report } = $props();
  const { record, complete, summary, best, previousTime, chords: rows } = $derived(report);

  const delta = $derived.by(() => {
    if (summary.averageTime === null || previousTime === null) return null;
    const diff = summary.averageTime - previousTime;
    if (Math.abs(diff) < 0.05) return { good: false, text: 'same as last run' };
    return { good: diff < 0, text: `${formatSeconds(Math.abs(diff))} ${diff < 0 ? 'faster' : 'slower'} than last run` };
  });

  // Bars: each chord's average change time, against the time allowed in a challenge.
  const challenge = $derived(record.mode === 'challenge' && record.limit);
  const scale = $derived.by(() => {
    const slowest = Math.max(0, ...rows.map((r) => r.average ?? 0));
    return challenge ? Math.max(record.limit, slowest) : Math.max(1, slowest);
  });
  const status = (row) => (row.missed ? 'bad' : row.slow ? 'slow' : 'good');
  const MARK = { bad: '✗', slow: '◷', good: '✓' };
  const detail = (row) =>
    [`${row.correct} of ${row.attempts} right`, row.slow && `${row.slow} too slow`, row.missed && `${row.missed} missed`]
      .filter(Boolean)
      .join(', ');
</script>

<div class="results">
  <p class="results-head">
    <strong>{complete ? 'Run complete' : 'Stopped early'}</strong>{` · ${runSetup(record)} · ${summary.played} chord${summary.played === 1 ? '' : 's'}`}
  </p>
  <div class="results-hero">
    <div class="hero-stat">
      <span class="hero-value">{percent(summary.accuracy)}</span><span class="hero-label">{summary.correct} of {summary.scored} right</span>
    </div>
    <div class="hero-stat">
      <span class="hero-value">{summary.averageTime === null ? '–' : formatSeconds(summary.averageTime)}</span><span class="hero-label"
        >{summary.timedOut ? `average change · misses count as ${formatSeconds(record.limit)}` : 'average change'}</span
      >{#if delta}<span class="hero-delta" class:good={delta.good}>{delta.text}</span>{/if}
    </div>
    <div class="hero-stat"><span class="hero-value">{best}</span><span class="hero-label">best streak</span></div>
  </div>
  <div class="results-chords">
    <h3 class="sub-head">
      {challenge ? `By chord · average change out of ${formatSeconds(record.limit)}` : 'By chord · average change'}
    </h3>
    <ol class="chord-bars">
      {#each rows as row (row.id)}
        <li class="cb-row">
          <span class="cb-name">{CHORD_MAP.get(row.id).name}</span><span class="cb-track"
            ><span class="cb-bar" style:width="{row.average === null ? 0 : Math.max(2, (100 * row.average) / scale).toFixed(1)}%"></span></span
          ><span class="cb-time">{row.average === null ? '–' : formatSeconds(row.average)}</span><span
            class="cb-score {status(row)}"
            aria-label={detail(row)}>{MARK[status(row)]} {row.correct}/{row.attempts}</span
          >
        </li>
      {/each}
    </ol>
  </div>
</div>
