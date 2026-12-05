<!-- A card beside the stage that folds away to its head (the title and a count), and stays as it was left. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { settings, updateSettings } from '../../settings/settings.svelte.ts';
  import type { SidePanel } from '../../settings/settings.types.ts';

  let { panel, head, children }: { panel: SidePanel; head: Snippet; children: Snippet } = $props();

  const open = $derived(!settings.collapsed.includes(panel));

  function setOpen(isOpen: boolean) {
    if (isOpen === open) return;
    updateSettings({ collapsed: isOpen ? settings.collapsed.filter((p) => p !== panel) : [...settings.collapsed, panel] });
  }
</script>

<details class="card side-panel" data-panel={panel} bind:open={() => open, setOpen}>
  <summary class="card-head">
    {@render head()}
    <svg class="chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
  </summary>
  <div class="side-panel-body">
    {@render children()}
  </div>
</details>
