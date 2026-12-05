import type { Page } from '@playwright/test';
import { test, expect } from './fixtures.ts';

/**
 * Plucks one string (0 is the low E, 5 the high e) at a fret, damped as the finger lifts for
 * the next note.
 */
const pluck = (page: Page, string: number, fret: number) =>
  page.evaluate(([s, f]) => window.fakeMic.strum([0, 1, 2, 3, 4, 5].map((i) => (i === s ? f : -1)), { until: 0.3 }), [string, fret]);

/** Box 1 of G major, lowest note to highest: [string, fret]. */
const BOX_1 = [
  [0, 2], [0, 3], [0, 5], [1, 2], [1, 3], [1, 5], [2, 2], [2, 4], [2, 5], [3, 2], [3, 4], [3, 5], [4, 3], [4, 5], [5, 2], [5, 3], [5, 5],
] as const;

test('scale: the path tab leads to lesson 0, which follows the scale up and down the low E string and says how far off a wrong note is', async ({ page }) => {
  await page.goto('/#learn');
  await page.locator('#pathTabs a', { hasText: 'The major scale' }).click();
  await expect(page).toHaveURL(/#learn\/major-scale$/);
  await expect(page.locator('#scaleBasicsOpen')).toHaveText('Start');
  await page.locator('#scaleBasicsOpen').click();
  await expect(page).toHaveURL(/#learn\/scale-basics$/);
  await expect(page.locator('#lessonCrumb')).toContainText('The major scale');
  await expect(page.locator('#lessonListening')).toHaveText('Listening');

  // G major, from fret 3. A fret too high first: the lesson says so, and waits.
  await pluck(page, 0, 4);
  await expect(page.locator('#scaleSay')).toHaveText("That's A♭: not in G major. One fret high; you want G.");
  const up = [3, 5, 7, 8, 10, 12, 14, 15];
  const run = [...up, ...up.slice(0, -1).reverse()];
  for (const [i, fret] of run.entries()) {
    await pluck(page, 0, fret);
    await expect(page.locator('#scaleRun span.done')).toHaveCount(i + 1);
  }
  await expect(page.locator('#scaleSay')).toContainText("That's the major scale");

  await page.locator('#lessonDone').click();
  await expect(page).toHaveURL(/#learn\/scale-hand$/);
  await page.getByRole('link', { name: 'All lessons' }).click();
  await expect(page).toHaveURL(/#learn\/major-scale$/);
  await expect(page.locator('#scaleBasicsStart')).toContainText('Done');
});

test('scale: in lesson 1, each ringed note played builds box 1 a note further, crossing strings past the pinky', async ({ page }) => {
  await page.goto('/#learn/scale-hand');
  await expect(page.locator('#lessonListening')).toHaveText('Listening');
  await expect(page.locator('#handStep')).toHaveText('Note 1 of 17');
  await expect(page.locator('#handSay')).toHaveText('Start on G, the root: low E string, fret 3, under your middle finger.');

  // Built from the root up, then the F♯ below it.
  const build = [...BOX_1.slice(1), BOX_1[0]];
  for (const [i, [string, fret]] of build.entries()) {
    await pluck(page, string, fret);
    if (i < build.length - 1) await expect(page.locator('#handStep')).toHaveText(`Note ${i + 2} of 17`);
    if (i === 1) await expect(page.locator('#handSay')).toContainText('B would be fret 7 on the low E string: past your pinky.');
  }
  await expect(page.locator('#handBuilt .check')).toBeVisible();

  // Part 3: box 2 is where the index finger is on fret 5.
  await page.locator('#handJump button', { hasText: 'Box 2' }).click();
  await expect(page.locator('#handFret')).toHaveText('Index on fret 5');
  await expect(page.locator('#handSaid')).toContainText('Box 2: 17 notes');
  await page.getByRole('button', { name: 'Hand down a fret' }).click();
  await expect(page.locator('#handSaid')).toContainText('Not one of the five boxes');
});

test('scale: box 1 played up and back down with no wrong notes is a clean run, and a wrong note spoils the next', async ({ page }) => {
  await page.goto('/#learn/scale-box-1');
  await expect(page.locator('#lessonListening')).toHaveText('Listening');
  await expect(page.locator('#boxClean1')).toContainText('0 of 3');
  await expect(page.locator('#boxSay')).toHaveText('Next: F♯, low E string, fret 2 (the 7th note).');

  const run = [...BOX_1, ...BOX_1.slice(0, -1).reverse()];
  for (const [i, [string, fret]] of run.entries()) {
    await pluck(page, string, fret);
    if (i < run.length - 1) await expect(page.locator('#boxRun span.done')).toHaveCount(i + 1);
  }
  await expect(page.locator('#boxClean1')).toContainText('1 of 3');
  await expect(page.locator('#boxSay')).toContainText('A clean run. Keep going: up again.');

  // The run ended on its lowest note, which starts the next: a wrong note now is counted.
  await pluck(page, 0, 4);
  await expect(page.locator('#boxSay')).toHaveText("That's A♭: not in G major. One fret high; you want G.");
  await page.getByRole('link', { name: 'All lessons' }).click();
  await expect(page.locator('#box1Meta')).toHaveText('1 of 3 clean runs');
  await expect(page.locator('#box1Card')).toContainText('In progress');
});
