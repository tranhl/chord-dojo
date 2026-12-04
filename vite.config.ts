import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  // Relative URLs, so the built site works from any folder (GitHub Pages serves it from /<repo>/).
  base: './',
  plugins: [svelte()],
  // GitHub Pages deploys this folder (see .github/workflows/ci.yml).
  build: { outDir: '_site' },
  server: { port: 8765, strictPort: true },
  preview: { port: 8765, strictPort: true },
});
