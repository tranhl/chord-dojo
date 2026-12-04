<!--
  The bar that floats at the foot of a lesson: whether the app is listening, how loud, and
  what it heard (`heard`, as the lesson says it); and, given `played`, the lesson's parts, to
  go back or on to one.
-->
<script lang="ts">
  import { audio } from '../../common/audio/audio.svelte.ts';
  import { mic } from '../../common/audio/mic.svelte.ts';

  interface Props {
    heard: string;
    part?: number;
    /** Whether each part has been played. */
    played?: boolean[] | null;
    onGo?: (part: number) => void;
  }

  let { heard, part = 1, played = null, onGo = () => {} }: Props = $props();

  const listening = $derived(mic.state === 'on' && audio.running);
  const state = $derived(mic.state === 'on' ? (audio.running ? 'Listening' : 'Paused') : mic.state === 'pending' ? 'Asking…' : 'Mic off');
  // Five bars, lit from the level meter's percentage (−90 to 0 dB).
  const lit = $derived(listening && mic.level ? Math.max(0, Math.min(5, Math.round((mic.level.percent - 35) / 10))) : 0);

  const text = $derived(
    mic.state === 'on'
      ? audio.running
        ? heard
        : 'Click anywhere to start listening.'
      : mic.state === 'pending'
        ? 'Waiting for permission to use the microphone…'
        : mic.error || 'Turn the microphone on to play along.',
  );
  const canTurnOn = $derived(mic.state === 'off' || (mic.state === 'failed' && mic.canRetry));
</script>

<div class="lesson-bar" class:listening id="lessonBar">
  <div class="lb-status">
    <svg class="lb-mic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8 21.5h8" /></svg>
    <span class="lb-state" id="lessonListening">{state}</span>
    {#if listening}
      <span class="lb-level" aria-hidden="true">
        {#each { length: 5 } as _, i (i)}<span class:lit={i < lit} style:height="{6 + i * 3}px"></span>{/each}
      </span>
    {/if}
    <span class="lb-heard" id="lessonHeard" role="status">{text}</span>
    {#if canTurnOn}
      <button type="button" class="btn small" id="lessonMicOn" onclick={() => mic.request()}>{mic.state === 'off' ? 'Turn on' : 'Try again'}</button>
    {/if}
  </div>
  {#if played}
  <nav class="lb-parts" aria-label="Lesson parts">
    <button type="button" aria-label="Previous part" disabled={part === 1} onclick={() => onGo(part - 1)}>‹</button>
    {#each played as done, i (i)}
      <button
        type="button"
        class:played={done}
        aria-current={part === i + 1 ? 'step' : undefined}
        aria-label="Part {i + 1}{part === i + 1 ? ', you are here' : done ? ', played' : ''}"
        onclick={() => onGo(i + 1)}>{i + 1}</button
      >
    {/each}
    <button type="button" aria-label="Next part" disabled={part === played.length} onclick={() => onGo(part + 1)}>›</button>
  </nav>
  {/if}
</div>
