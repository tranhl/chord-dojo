import { test, expect } from './fixtures.js';

const OPEN_E = [0, 2, 2, 1, 0, 0];
const eShape = (fret) => OPEN_E.map((d) => d + fret);
const strum = (page, frets) => page.evaluate((f) => window.fakeMic.strum(f), frets);

test('learn: lesson 0 hears the open E, follows the shape up the neck, and is done once part 3 is played', async ({ page }) => {
  await page.goto('/');
  await page.locator('#viewBtn').click();
  await page.locator('#tabLearn').click();
  await expect(page).toHaveURL(/#learn$/);
  await expect(page.locator('#startHereOpen')).toHaveText('Start');

  await page.locator('#startHereOpen').click();
  await expect(page).toHaveURL(/#learn\/barre-basics$/);
  await expect(page.locator('#lessonCrumb')).toContainText('How they work');
  await expect(page.locator('#lessonListening')).toHaveText('Listening');
  await expect(page.locator('#lessonHeard')).toHaveText('Play something.');

  // Part 1: the open E. A barre played first is for part 2, and the lesson says so.
  await strum(page, eShape(1));
  await expect(page.locator('#part1Barre')).toBeVisible();
  await expect(page.locator('#part1Heard')).toBeHidden();
  await page.waitForTimeout(600);
  await strum(page, OPEN_E);
  await expect(page.locator('#part1Heard')).toBeVisible();
  await expect(page.locator('#lessonHeard')).toHaveText('Heard E · open E');
  await expect(page.getByRole('button', { name: /^Part 1/ })).toHaveClass(/played/);

  // Part 2: the chart follows the shape, and the frets can be picked by hand.
  await page.waitForTimeout(600);
  await strum(page, eShape(5));
  await expect(page.locator('#slideChord')).toHaveText('A');
  await expect(page.locator('#lessonHeard')).toHaveText('Heard A · E shape, fret 5');
  await page.getByRole('button', { name: 'Fret 3: G' }).click();
  await expect(page.locator('#slideChord')).toHaveText('G');
  await expect(page.locator('#slideWhere')).toContainText('on fret 3');

  // Part 3 listens only once it is on screen: the open E, then the shape at fret 3.
  await expect(page.locator('#part3Prompt')).toContainText('the open E, then');
  await page.getByRole('button', { name: /^Part 3/ }).click();
  await expect(page.getByRole('button', { name: 'Part 3, you are here' })).toBeVisible();
  await page.waitForTimeout(600);
  await strum(page, eShape(3)); // the G first: not yet
  await expect(page.locator('#lessonHeard')).toHaveText('Heard G · E shape, fret 3');
  await expect(page.locator('#part3Heard')).toBeHidden();
  await page.waitForTimeout(600);
  await strum(page, OPEN_E);
  await expect(page.locator('#part3Open')).toBeVisible();
  await page.waitForTimeout(600);
  await strum(page, eShape(3));
  await expect(page.locator('#part3Heard')).toBeVisible();

  // Done: the path says so, and keeps saying so.
  await page.locator('#lessonDone').click();
  await expect(page).toHaveURL(/#learn$/);
  await expect(page.locator('#startHereDone')).toBeVisible();
  await expect(page.locator('#startHereOpen')).toHaveText('Revisit');
  await page.reload();
  await expect(page.locator('#startHereDone')).toBeVisible();
});

test('learn: the tuner opens over a lesson and closes back to it, where the player was', async ({ page }) => {
  await page.goto('/#learn/barre-basics');
  await expect(page.locator('#lessonListening')).toHaveText('Listening');
  await strum(page, OPEN_E);
  await expect(page.locator('#part1Heard')).toBeVisible();

  await page.locator('#tunerBtn').click();
  await expect(page.locator('#tunerView')).toBeVisible();
  await expect(page.locator('#viewBtn')).toHaveText('Learn');
  await page.locator('#tunerBtn').click();
  await expect(page).toHaveURL(/#learn\/barre-basics$/);
  await expect(page.locator('#part1Heard'), 'the lesson carries on').toBeVisible();

  // The crumb leads back to the path.
  await page.locator('#lessonCrumb').click();
  await expect(page).toHaveURL(/#learn$/);
  await expect(page.locator('#startHere')).toBeVisible();
});
