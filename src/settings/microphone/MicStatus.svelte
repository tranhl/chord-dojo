<!--
  The microphone's state when it isn't on, and the button to turn it on (or try again). Shown in Settings and
  in the Tuner alike; `prefix` names their elements (micOff, tunerMicOff, ...).
-->
<script lang="ts">
  import { mic } from '../../common/audio/mic.svelte.ts';
  import type { Snippet } from 'svelte';

  interface Props {
    prefix: string;
    class?: string;
    children?: Snippet;
  }

  let { prefix, class: className, children }: Props = $props();
</script>

<div class={className} id="{prefix}Off" hidden={mic.state === 'on'}>
  {@render children?.()}
  <p class="hint" id="{prefix}Waiting" hidden={mic.state !== 'pending'}>Waiting for permission…</p>
  <p class="error" id="{prefix}Error" role="alert" hidden={!mic.error}>{mic.error}</p>
  <button
    type="button"
    class="btn"
    id="{prefix}Enable"
    hidden={!(mic.state === 'off' || (mic.state === 'failed' && mic.canRetry))}
    onclick={() => mic.request()}>{mic.state === 'off' ? 'Turn on the microphone' : 'Try again'}</button
  >
</div>
