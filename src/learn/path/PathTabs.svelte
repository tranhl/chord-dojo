<!-- The Learn paths, one to show at a time. -->
<script lang="ts">
  import { navigation } from '../../app/navigation.svelte.ts';
  import { PATHS } from '../lessons.ts';
  import type { PathId } from '../learn.types.ts';

  const IDS = Object.keys(PATHS) as PathId[];
</script>

<nav class="path-tabs" id="pathTabs" aria-label="Paths">
  {#each IDS as id, i (id)}
    <a href={PATHS[id].href} aria-current={navigation.path === id ? 'page' : undefined}><span class="path-no">{i + 1}</span>{PATHS[id].name}</a>
  {/each}
</nav>
