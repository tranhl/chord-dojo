<!-- The Chord order card: shuffled or in order (challenges), the countdown, and the sound cues' volume. -->
<script lang="ts">
  import { chordLabel, chordOf } from '../../common/chords/chords.ts';
  import { needsWork } from '../history/spaced.ts';
  import { cue, ensureAudio } from '../../common/audio/audio.svelte.ts';
  import { history } from '../history/history.svelte.ts';
  import { setOrder } from './run-setup.ts';
  import { runChordIds, settings, updateSettings } from '../../settings/settings.svelte.ts';
  import Segmented from '../../common/Segmented.svelte';
  import type { Order } from '../../settings/settings.types.ts';

  const ORDERS: { value: Order; label: string }[] = [
    { value: 'random', label: 'Shuffle' },
    { value: 'sequential', label: 'In order' },
  ];
  const name = (id: string) => chordLabel(chordOf(id));

  /** How the next chord is picked, and in Practice which chords need work. */
  const hint = $derived.by(() => {
    if (settings.mode === 'practice') {
      const weak = needsWork(runChordIds(), history.cards).map(name);
      const parts = [
        'Practice picks chords by spaced repetition: ones you miss or skip come back within a few changes, and ones you’ve got are rested.',
      ];
      if (weak.length) parts.push(`Needs work: ${weak.join(', ')}.`);
      return parts.join(' ');
    }
    if (settings.order === 'random') return 'Shuffled. Every chord comes up once per round, never twice in a row.';
    const names = runChordIds().map(name);
    const shown = names.length > 8 ? [...names.slice(0, 8), '…'] : names;
    return names.length ? `Loops in the order you picked them: ${shown.join(' → ')}` : 'Loops in the order you pick the chords.';
  });
</script>

<section class="card" aria-labelledby="practiceHeading">
  <h2 id="practiceHeading">Chord order</h2>
  <div class="row" id="orderRow" hidden={settings.mode === 'practice'}>
    <span class="row-label" id="orderLabel">Order</span>
    <Segmented id="orderSeg" aria-labelledby="orderLabel" options={ORDERS} value={settings.order} onpick={setOrder} />
  </div>
  <p class="hint" id="orderHint">{hint}</p>
  <label class="switch">
    <input type="checkbox" id="countIn" checked={settings.countIn} onchange={(e) => updateSettings({ countIn: e.currentTarget.checked })} /><span
      class="track"
      aria-hidden="true"
    ></span>3-second countdown before the first chord
  </label>
  <div class="row">
    <label class="row-label" for="volume">Sound cues</label>
    <input
      type="range"
      id="volume"
      min="0"
      max="1"
      step="0.05"
      value={settings.volume}
      oninput={(e) => updateSettings({ volume: Number(e.currentTarget.value) })}
      onchange={() => {
        ensureAudio();
        cue('success'); // let the new level be heard
      }}
    />
  </div>
</section>
