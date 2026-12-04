<!-- A row of buttons, one per option ({ value, label, ariaLabel? }), with the one picked pressed. -->
<script lang="ts" generics="T">
  import type { HTMLAttributes } from 'svelte/elements';

  interface Props extends Omit<HTMLAttributes<HTMLDivElement>, 'class'> {
    options: { value: T; label: string; ariaLabel?: string }[];
    value: T;
    onpick: (value: T) => void;
    disabled?: boolean;
    class?: string;
  }

  let { options, value, onpick, disabled = false, class: className = '', ...attrs }: Props = $props();
</script>

<div class="segmented {className}" role="group" {...attrs}>
  {#each options as option (option.value)}
    <button
      type="button"
      data-value={String(option.value)}
      aria-pressed={String(option.value) === String(value) ? 'true' : 'false'}
      aria-label={option.ariaLabel}
      {disabled}
      onclick={() => onpick(option.value)}>{option.label}</button
    >
  {/each}
</div>
