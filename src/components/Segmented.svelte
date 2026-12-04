<!-- A row of buttons, one per option ({ value, label, ariaLabel? }), with the one picked pressed. -->
<script>
  let { options, value, onpick, disabled = false, class: className = '', ...attrs } = $props();
</script>

<div class="segmented {className}" role="group" {...attrs}>
  {#each options as option (option.value)}
    <button
      type="button"
      data-value={String(option.value)}
      aria-pressed={String(String(option.value) === String(value))}
      aria-label={option.ariaLabel}
      {disabled}
      onclick={() => onpick(option.value)}>{option.label}</button
    >
  {/each}
</div>
