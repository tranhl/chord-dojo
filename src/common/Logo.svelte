<!-- The app's logo: a chord chart (a C) on a yellow square. -->
<script lang="ts">
  let { class: className }: { class?: string } = $props();
</script>

<svg class={className} viewBox="0 0 32 32" aria-hidden="true">
  <rect width="32" height="32" fill="var(--accent)" />
  <g fill="var(--accent-ink)">
    <rect x="6" y="5" width="20" height="4" />
    <path d="M7 9v18.5M10.6 9v18.5M14.2 9v18.5M17.8 9v18.5M21.4 9v18.5M25 9v18.5M6.5 15h19M6.5 21h19" stroke="var(--accent-ink)" stroke-width="1.2" fill="none" />
    <circle cx="10.6" cy="24.2" r="2.8" />
    <circle cx="14.2" cy="18" r="2.8" />
    <circle cx="21.4" cy="12" r="2.8" />
  </g>
</svg>
