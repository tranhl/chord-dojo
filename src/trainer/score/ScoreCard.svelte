<!-- The score for the run in progress: accuracy, streaks, average change time, the latest chords and the ones that need work. -->
<script lang="ts">
  import { chordLabel, chordOf } from '../../common/chords/chords.ts';
  import { formatSeconds } from '../../common/format.ts';
  import { trainer } from '../trainer.svelte.ts';
  import { verdictText } from '../stage/verdict.ts';

  const score = trainer.score;
  const name = (id: string) => chordLabel(chordOf(id));
</script>

<section class="score card" id="score" aria-labelledby="scoreHeading">
  <div class="card-head">
    <h2 id="scoreHeading">This run</h2>
  </div>
  <div class="score-stats">
    <div class="stat">
      <span class="stat-value" id="scoreAccuracy">{score.total ? `${Math.round((100 * score.correct) / score.total)}%` : '–'}</span><span
        class="stat-label">Accuracy</span
      >
    </div>
    <div class="stat"><span class="stat-value" id="scoreCorrect">{score.correct}/{score.total}</span><span class="stat-label">Correct</span></div>
    <div class="stat"><span class="stat-value" id="scoreStreak">{score.streak}</span><span class="stat-label">Streak</span></div>
    <div class="stat"><span class="stat-value" id="scoreBest">{score.best}</span><span class="stat-label">Best streak</span></div>
    <div class="stat">
      <span class="stat-value" id="scoreTime">{score.averageTime === null ? '–' : formatSeconds(score.averageTime)}</span><span
        class="stat-label">Avg change</span
      >
    </div>
  </div>
  <ol class="history" id="history" aria-label="Recent chords">
    {#each score.latest as verdict, i (i)}
      <li class={verdict.result} title={verdictText(verdict)}>{name(verdict.chordId)}</li>
    {/each}
  </ol>
  <p class="hint" id="scoreEmpty" hidden={score.total > 0}>Press Start and play each chord as it appears. Each one is scored as you go.</p>
  <div class="trouble" id="trouble">
    {#if score.trouble.length}
      <span>Needs work</span>{#each score.trouble as [id, entry] (id)}<span class="trouble-item"><strong>{name(id)}</strong>{entry.correct}/{entry.attempts}</span>{/each}
    {/if}
  </div>
</section>
