import { test, expect } from './fixtures.ts';
import type { Page } from '@playwright/test';

const OPEN_G = [3, 2, 0, 0, 0, 3];
const BARRE_G = [3, 5, 5, 4, 3, 3]; // the E shape at fret 3

/** Picks only barre chords: the Chords card cleared, then the E shape, major, at fret 3 alone (G). */
async function pickBarreG(page: Page) {
  const picked = page.locator('#chordGroups .chip[aria-pressed="true"]');
  while ((await picked.count()) > 0) await picked.first().click();
  await expect(page.locator('#poolCount')).toHaveText('0 selected');
  await expect(page.locator('#startBtn'), 'nothing to play yet').toBeDisabled();

  await page.locator('#barreShapes button', { hasText: 'E shape' }).click();
  await page.locator('#barreQualities button', { hasText: 'Minor' }).click();
  for (let i = 0; i < 2; i++) await page.locator('#barreFromUp').click(); // 1 → 3
  for (let i = 0; i < 4; i++) await page.locator('#barreToDown').click(); // 7 → 3
  await expect(page.locator('#barreFrom')).toHaveText('3');
  await expect(page.locator('#barreTo')).toHaveText('3');
  await expect(page.locator('#barreCount')).toHaveText('1 selected');
}

test('a run of barre chords alone: the barre G counts, the open G does not', async ({ page, app }) => {
  await app.open('practice');
  await pickBarreG(page);
  await expect(page.locator('#readyBarre')).toHaveText('1 barre chord · E shape · Major · fret 3');

  await app.start();
  const chord = await app.waitForChord();
  expect(chord.id).toBe('barre-E-major-3');
  const slide = page.locator('#carousel .slide[data-pos="current"]');
  await expect(slide.locator('.chord-name')).toHaveText('G');
  await expect(slide.locator('.chord-position')).toHaveText('E shape · fret 3');
  await expect(slide.locator('.chord-chart svg')).toHaveAttribute('aria-label', 'G chord: 3 5 5 4 3 3');
  await expect(page.locator('#chordAnnounce')).toHaveText('G (E shape, fret 3)');

  // The open G makes the same chord, but not the barre's voicing: the B on its A string is a stray note.
  // Its overtones may be called out with it ("stray B and F♯ are ringing"), as they are on Linux.
  await app.strum(OPEN_G);
  await expect(app.live()).toContainText(/Almost: (a )?stray B\b.* ringing/, { timeout: 5_000 });
  await page.waitForTimeout(1_500);
  await expect(page.locator('#scoreCorrect'), 'the open G is not counted').toHaveText('0/0');

  await app.strum(BARRE_G, { seed: 9 });
  await expect(page.locator('#scoreCorrect'), 'the barre G is').toHaveText('1/1', { timeout: 5_000 });
  await expect(page.locator('#lastVerdict')).toContainText('✓ G (E shape, fret 3)');

  // H hides the chart; the name and where it is played stay.
  await page.keyboard.press('h');
  await expect(slide.locator('.chord-chart')).toBeHidden();
  await expect(slide.locator('.chord-position')).toBeVisible();
});

test('the barre chords picked survive a reload', async ({ page, app }) => {
  await app.open();
  await page.locator('#barreShapes button', { hasText: 'A shape' }).click();
  await page.locator('#barreQualities button', { hasText: 'm7' }).click();
  await page.locator('#barreToUp').click(); // 7 → 8
  await expect(page.locator('#barreCount'), 'A shape: major, minor and m7 at frets 1 to 8').toHaveText('24 selected');

  await page.reload();
  await expect(page.locator('#barreShapes button[aria-pressed="true"]')).toHaveText(['A shape']);
  await expect(page.locator('#barreQualities button[aria-pressed="true"]')).toHaveText(['Major', 'Minor', 'm7']);
  await expect(page.locator('#barreFrom')).toHaveText('1');
  await expect(page.locator('#barreTo')).toHaveText('8');
  await expect(page.locator('#barreCount')).toHaveText('24 selected');
  await expect(page.locator('#poolCount'), 'the open chords picked are kept beside them').toHaveText('8 selected');
});
