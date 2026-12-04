import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.js'],
    // The detection tests synthesize and analyse thousands of strums.
    testTimeout: 120_000,
  },
});
