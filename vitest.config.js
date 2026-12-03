import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    // The detection tests synthesize and analyse thousands of strums.
    testTimeout: 120_000,
  },
});
