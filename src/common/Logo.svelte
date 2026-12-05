<!--
  The app's logo: six strings, thinnest on top as on the app's necks, and a sun where they flip,
  thickest on top. The favicon in index.html is the same drawing.
-->
<script lang="ts">
  let { class: className }: { class?: string } = $props();
  const sun = $props.id(); // the sun's clip, one per logo on the page
</script>

<svg class={className} viewBox="0 0 32 32" aria-hidden="true">
  <clipPath id={sun}><circle cx="16" cy="15.45" r="10.95" /></clipPath>
  <rect width="32" height="32" fill="var(--accent)" />
  <path d="M2 4.5h28v1H2zM2 8.35h28v1.3H2zM2 12.2h28v1.6H2zM2 16h28v2H2zM2 19.8h28v2.4H2zM2 23.6h28v2.8H2z" fill="var(--accent-ink)" />
  <circle cx="16" cy="15.45" r="10.95" fill="var(--accent)" />
  <path
    d="M2 5.5h28v4.4H2zM2 11.18h28v3.4H2zM2 15.86h28v2.5H2zM2 19.64h28v1.7H2zM2 22.62h28v1H2zM2 24.9h28v0.5H2z"
    fill="var(--accent-ink)"
    clip-path="url(#{sun})"
  />
  <!-- Where the high e meets the low E, drawn end to end so no seam shows at the sun's edge. -->
  <path d="M2 24.9h28v0.5H2z" fill="var(--accent-ink)" />
</svg>
