<!-- The app's logo: a chord box on a gold square. -->
<script>
  let { class: className } = $props();
</script>

<svg class={className} viewBox="0 0 32 32" aria-hidden="true">
  <rect width="32" height="32" rx="8" fill="var(--accent)" />
  <g stroke="var(--accent-ink)" stroke-width="1.6">
    <path d="M9 8h14M9 13h14M9 18h14M9 23h14" />
    <path d="M9 8v15M14.6 8v15M20.2 8v15" stroke-width="1.2" />
  </g>
  <circle cx="14.6" cy="15.5" r="2.6" fill="var(--accent-ink)" />
</svg>
