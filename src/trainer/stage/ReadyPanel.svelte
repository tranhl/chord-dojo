<!-- Between runs, before the first: what Start will do, and anything stopping it (no chords, no microphone). -->
<script lang="ts">
  import { GRACE } from '../attempt.ts';
  import { BARRE_QUALITIES } from '../../common/chords/barre.ts';
  import { barreChords, chordOf, CHORDS } from '../../common/chords/chords.ts';
  import { formatClock, formatSeconds } from '../../common/format.ts';
  import { mic } from '../../common/audio/mic.svelte.ts';
  import { buzzDetectionOn, runChordIds, settings } from '../../settings/settings.svelte.ts';

  const MODE_HINT = {
    challenge: 'Play each chord before time runs out. Get it right and the next one comes straight away.',
    practice: 'No time limit: each chord waits until you play it. Chords you miss or skip come back sooner.',
  };

  const count = $derived(runChordIds().length);
  const inOrder = $derived(settings.mode === 'challenge' && settings.order === 'sequential');
  // In order, the run loops through the chords in the order they were picked.
  const chords = $derived(inOrder ? settings.pool.map(chordOf) : CHORDS.filter((chord) => settings.pool.includes(chord.id)));
  /** The barre chords, described as they were picked: "14 barre chords · E shape · Major, Minor · frets 1–7". */
  const barre = $derived.by(() => {
    const { shapes, qualities, from, to } = settings.barre;
    const n = barreChords(settings.barre).length;
    if (n === 0) return null;
    return [
      `${n} barre chord${n === 1 ? '' : 's'}`,
      shapes.length > 1 ? `${shapes.join(' and ')} shapes` : `${shapes[0]} shape`,
      qualities.map((q) => BARRE_QUALITIES[q].label).join(', '),
      from === to ? `fret ${from}` : `frets ${from}–${to}`,
    ].join(' · ');
  });
  const setup = $derived(
    [
      settings.mode === 'practice' ? 'Practice · no time limit' : `Challenge · ${formatSeconds(settings.timeLimit)} per chord`,
      settings.runLength ? `${settings.runLength} chords` : 'endless',
      settings.mode === 'challenge' && settings.runLength ? `up to ${formatClock((settings.timeLimit + GRACE) * settings.runLength)}` : null,
      buzzDetectionOn() ? null : 'no buzz check',
    ]
      .filter(Boolean)
      .join(' · '),
  );
</script>

<div class="ready">
  {#if count === 0}
    <p class="ready-title">No chords picked</p>
    <p class="ready-setup">Choose some in the Chords or Barre chords card.</p>
  {:else}
    <p class="ready-title">Ready when you are</p>
    <p class="ready-setup">{setup}</p>
    <p class="ready-about">{MODE_HINT[settings.mode]}</p>
    <ul class="ready-chords" aria-label="Chords in this run">
      {#each chords as chord (chord.id)}
        <li>{chord.name}</li>
      {/each}
      {#if barre}
        <li class="ready-barre" id="readyBarre">{barre}</li>
      {/if}
    </ul>
    {#if mic.state === 'off'}
      <p class="ready-mic hint">Start turns on the microphone: allow it when your browser asks.</p>
    {:else if mic.state === 'failed'}
      <!-- Nothing can be scored without the microphone: say why, and offer to ask again. -->
      <div class="ready-mic">
        <p class="error">{mic.error || 'The trainer needs the microphone to hear you play.'}</p>
        {#if mic.canRetry}
          <button type="button" class="btn small" onclick={() => mic.request()}>Try again</button>
        {/if}
      </div>
    {/if}
  {/if}
</div>
