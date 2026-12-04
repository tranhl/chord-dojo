<!-- Make it your own: the progression, a chord a bar, and the strumming pattern, a slot at a time. -->
<script>
  import { tick } from 'svelte';
  import { CATEGORIES, CHORDS } from '../../lib/chords.js';
  import { MAX_BARS } from '../../lib/rhythm.js';
  import { rhythm } from '../../state/rhythm.svelte.js';
  import { ARROWS, COUNTS, slotLabel } from './text.js';

  const GROUPS = CATEGORIES.map((category) => ({ ...category, chords: CHORDS.filter((c) => c.category === category.id) }));

  let list;
  const chords = $derived(rhythm.progression.chords);
  const slots = $derived(rhythm.pattern.slots);

  /** Keeps focus in the list after a bar comes or goes. */
  async function focusBar(index) {
    await tick();
    const selects = list.querySelectorAll('select');
    selects[Math.min(index, selects.length - 1)]?.focus();
  }

  function removeBar(index) {
    rhythm.editProgression((bars) => bars.splice(index, 1));
    focusBar(index); // the bar that took this one's place
  }

  function addBar() {
    rhythm.editProgression((bars) => bars.push(bars.at(-1)));
    focusBar(Infinity);
  }
</script>

<section class="card rhythm-build" aria-labelledby="buildHeading">
  <div class="card-head">
    <h2 id="buildHeading">Make it your own</h2>
    <span class="hint">Changing a preset saves it as Custom.</span>
  </div>
  <div class="build-part">
    <div class="group-head">
      <span class="group-title" id="barEditLabel">Chords, one a bar</span>
      <button type="button" class="link" id="addBar" disabled={rhythm.running || chords.length >= MAX_BARS} onclick={addBar}>+ Add a bar</button>
    </div>
    <ol class="bar-edit" id="barEdit" aria-labelledby="barEditLabel" bind:this={list}>
      {#each chords as id, i (i)}
        <li data-bar={i}>
          <select
            aria-label="Bar {i + 1}"
            value={id}
            disabled={rhythm.running}
            onchange={(e) => {
              const chord = e.currentTarget.value;
              rhythm.editProgression((bars) => (bars[i] = chord));
            }}
          >
            {#each GROUPS as group (group.id)}
              <optgroup label={group.label}>
                {#each group.chords as chord (chord.id)}
                  <option value={chord.id}>{chord.name}</option>
                {/each}
              </optgroup>
            {/each}
          </select><button
            type="button"
            class="bar-remove"
            aria-label="Remove bar {i + 1}"
            hidden={chords.length === 1}
            disabled={rhythm.running}
            onclick={() => removeBar(i)}>×</button
          >
        </li>
      {/each}
    </ol>
  </div>
  <div class="build-part">
    <div class="group-head">
      <span class="group-title" id="strumEditLabel">Strums</span>
      <span class="hint">Tap a slot: down, up or rest</span>
    </div>
    <div class="strum-edit" id="strumEdit" role="group" aria-labelledby="strumEditLabel">
      {#each COUNTS as count, i (i)}
        <button
          type="button"
          class="strum-slot {i % 2 ? 'off' : 'on'}"
          class:strum={Boolean(slots[i])}
          data-slot={i}
          aria-label={slotLabel(i, slots[i])}
          disabled={rhythm.running}
          onclick={() => rhythm.editStrum(i)}
        >
          <span class="arrow">{ARROWS[slots[i]] ?? '·'}</span><span class="count">{count}</span>
        </button>
      {/each}
    </div>
  </div>
</section>
