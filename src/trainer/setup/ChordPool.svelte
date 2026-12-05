<!-- The Chords card: which chords to practise, picked one by one, by group or from a preset. -->
<script lang="ts">
  import { CATEGORIES, CHORDS } from '../../common/chords/chords.ts';
  import { PRESETS } from './presets.ts';
  import { setPool } from './run-setup.ts';
  import { settings } from '../../settings/settings.svelte.ts';
  import SidePanel from './SidePanel.svelte';
  import type { Chord } from '../../common/chords/chords.types.ts';

  const GROUPS = CATEGORIES.map((category) => ({ ...category, chords: CHORDS.filter((c) => c.category === category.id) }));
  const picked = (id: string) => settings.pool.includes(id);

  function toggleGroup(group: { chords: Chord[] }) {
    const ids = group.chords.map((c) => c.id);
    const allOn = ids.every(picked);
    setPool(allOn ? settings.pool.filter((id) => !ids.includes(id)) : [...settings.pool, ...ids]);
  }

  const toggleChord = (id: string) => setPool(picked(id) ? settings.pool.filter((x) => x !== id) : [...settings.pool, id]);
</script>

<SidePanel panel="chords">
  {#snippet head()}
    <h2 id="chordsHeading">Chords</h2>
    <span class="hint" id="poolCount">{settings.pool.length} selected</span>
  {/snippet}
  <div class="presets" id="presets" role="group" aria-label="Presets">
    {#each PRESETS as preset (preset.label)}
      <button type="button" class="chip preset" onclick={() => setPool(preset.chords)}>{preset.label}</button>
    {/each}
  </div>
  <div class="chord-groups" id="chordGroups">
    {#each GROUPS as group (group.id)}
      <div class="chord-group">
        <div class="group-head">
          <span class="group-title">{group.label}</span>
          <button type="button" class="link" data-group={group.id} onclick={() => toggleGroup(group)}
            >{group.chords.every((c) => picked(c.id)) ? 'Clear' : 'All'}</button
          >
        </div>
        <div class="chips" role="group" aria-label="{group.label} chords">
          {#each group.chords as chord (chord.id)}
            <button type="button" class="chip" data-id={chord.id} aria-pressed={picked(chord.id) ? 'true' : 'false'} onclick={() => toggleChord(chord.id)}
              >{chord.name}</button
            >
          {/each}
        </div>
      </div>
    {/each}
  </div>
</SidePanel>
