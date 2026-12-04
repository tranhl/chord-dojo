import { test as base, expect } from '@playwright/test';
import { installFakeMic } from './fake-mic.ts';
import type { FakeStrumOptions } from './fake-mic.types.ts';
import type { TestFixtures } from './fixtures.types.ts';

/**
 * `page` comes with the fake microphone installed, and `app` has helpers for driving the
 * trainer by "playing" chords into it.
 */
export const test = base.extend<TestFixtures>({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(installFakeMic);
    // No countdown before the first chord, unless a test saved settings of its own.
    await page.addInitScript(() => {
      const key = 'chord-dojo:settings:v1';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ countIn: false }));
    });
    await use(page);
    expect(errors, 'errors thrown in the page').toEqual([]);
  },
  app: async ({ page }, use) => {
    await use({
      /** Opens the trainer with the microphone on, in `mode` ('challenge' | 'practice'). */
      async open(mode = 'challenge') {
        await page.goto('/');
        await expect(page.locator('#micBadge'), 'the microphone is on').toHaveText('Listening');
        await page.locator('#modeSeg button', { hasText: mode === 'practice' ? 'Practice' : 'Challenge' }).click();
      },
      /** The chord on screen, open or barre, as announced ("G (E shape, fret 3)"): { id, name, frets }, or null. */
      async chord() {
        return page.evaluate(async () => {
          const { CHORD_MAP, chordLabel } = await import('/src/common/chords/chords.ts');
          const label = document.getElementById('chordAnnounce')?.textContent;
          const chord = [...CHORD_MAP.values()].find((c) => chordLabel(c) === label);
          return chord ? { id: chord.id, name: chord.name, frets: chord.frets } : null;
        });
      },
      /**
       * Waits for a chord to be on screen and listened for, and returns it. The app ignores
       * strums in the first 0.2 s after a chord appears, so this waits a little past that.
       */
      async waitForChord() {
        await expect(page.locator('#stage')).not.toHaveClass(/counting/);
        await expect.poll(() => this.chord(), { timeout: 10_000 }).not.toBeNull();
        await page.waitForTimeout(400);
        const chord = await this.chord();
        if (!chord) throw new Error('the chord went away');
        return chord;
      },
      strum(frets, options) {
        return page.evaluate<void, [number[], FakeStrumOptions]>(([f, o]) => window.fakeMic.strum(f, o), [frets, options ?? {}]);
      },
      live: () => page.locator('#live'),
      start: () => page.locator('#startBtn').click(),
    });
  },
});

export { expect };
