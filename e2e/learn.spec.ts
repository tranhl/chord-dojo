import type { Page } from '@playwright/test';
import { test, expect } from './fixtures.ts';

const OPEN_E = [0, 2, 2, 1, 0, 0];
const eShape = (fret: number) => OPEN_E.map((d) => d + fret);
const strum = (page: Page, frets: number[]) => page.evaluate((f) => window.fakeMic.strum(f), frets);

test('learn: lesson 0 hears the open E, follows the shape up the neck, and is done at the end of part 3', async ({ page }) => {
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
  await expect(page.locator('#slideCaption')).toHaveText('A, barre on fret 5');
  await expect(page.getByRole('img', { name: /^A major, the E shape .* fret 5\. Play this/ })).toBeVisible();
  await expect(page.locator('#lessonHeard')).toHaveText('Heard A · E shape, fret 5');
  await page.getByRole('button', { name: 'Fret 3: G' }).click();
  await expect(page.locator('#slideChord')).toHaveText('G');
  await expect(page.locator('#slideWhere')).toContainText('on fret 3');
  await expect(page.locator('#slideCaption')).toHaveText('G, barre on fret 3');

  // Part 3 asks for nothing more: its sum follows the shape, and its button ends the lesson.
  await page.getByRole('button', { name: /^Part 3/ }).click();
  await expect(page.getByRole('button', { name: 'Part 3, you are here' })).toBeVisible();
  await expect(page.locator('#rootChord')).toHaveText('G');
  await expect(page.locator('#rootWhere')).toHaveText('Low E string, fret 3: G');
  await expect(page.getByRole('img', { name: /^A major: the E shape at fret 5/ })).toBeVisible();
  await page.waitForTimeout(600);
  await strum(page, eShape(5));
  await expect(page.locator('#rootChord')).toHaveText('A');
  await expect(page.locator('#rootWhere')).toHaveText('Low E string, fret 5: A');

  // Done: the path says so, and keeps saying so.
  await page.locator('#lessonDone').click();
  await expect(page).toHaveURL(/#learn$/);
  await expect(page.locator('#startHereDone')).toBeVisible();
  await expect(page.locator('#startHereOpen')).toHaveText('Revisit');
  await page.reload();
  await expect(page.locator('#startHereDone')).toBeVisible();
});

test('learn: the tuner opens over a lesson and closes back to it, where the player was, and the lesson leads back to the path', async ({ page }) => {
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

  // The crumb leads back to the path, and so does the link at the top of the lesson.
  await page.locator('#lessonCrumb').click();
  await expect(page).toHaveURL(/#learn$/);
  await expect(page.locator('#startHere')).toBeVisible();
  await page.locator('#startHereOpen').click();
  await page.getByRole('link', { name: 'All lessons' }).click();
  await expect(page).toHaveURL(/#learn$/);
  await expect(page.locator('#startHere')).toBeVisible();
});

// The A string's natural notes, by fret.
const A_FRETS: Record<string, number> = { A: 0, B: 2, C: 3, D: 5, E: 7, F: 8, G: 10 };
const pluckA = (page: Page, fret: number) => strum(page, [-1, fret, -1, -1, -1, -1]);

test('learn: lesson 1 asks for a note on a string, says where a wrong one is, and counts the right one', async ({ page }) => {
  await page.goto('/#learn');
  await expect(page.locator('#twoStringsOpen')).toHaveText('Start');
  await page.locator('#twoStringsOpen').click();
  await expect(page).toHaveURL(/#learn\/two-strings$/);
  await expect(page.locator('#lessonCrumb')).toContainText('Notes on two strings');
  await expect(page.locator('#lessonListening')).toHaveText('Listening');
  await expect(page.locator('#drillSolid')).toContainText('0 of 24 notes solid');

  // The A string's naturals, with time to spare.
  await page.locator('#drillStrings button[data-value="A"]').click();
  for (let i = 0; i < 8; i++) await page.getByRole('button', { name: 'More time' }).click();
  await expect(page.locator('#drillTime')).toHaveText('8.0 s');

  await page.locator('#drillStart').click();
  await expect(page.locator('#drillWhere')).toHaveText('on the A string');
  await expect(page.locator('#drillCount')).toHaveText('1 / 20');
  await expect(page.getByRole('button', { name: 'More time' }), 'options wait for the run to end').toBeDisabled();
  const name = (await page.locator('#drillNote').textContent()) ?? '';
  const fret = A_FRETS[name];

  // A fret too high: the lesson says so, and the note stays up.
  await pluckA(page, fret + 1);
  await expect(page.locator('#drillFeedback')).toContainText(`that's fret ${fret + 1}. Go one fret lower.`);
  await expect(page.locator('#drillCount')).toHaveText('1 / 20');

  await page.waitForTimeout(900);
  await pluckA(page, fret);
  await expect(page.locator('#drillLast')).toContainText(`${name} ·`);
  await expect(page.locator('#drillCount')).toHaveText('2 / 20');
  await expect(page.locator('#drillFeedback')).toBeHidden();

  // Stopped, the run says how it went (the note left unfound doesn't count), and the path
  // shows the lesson under way.
  await page.locator('#drillStart').click();
  await expect(page.locator('#drillSummary')).toHaveText('1 of 1');
  await page.getByRole('link', { name: 'All lessons' }).click();
  await expect(page.locator('#twoStringsCard')).toContainText('In progress');
  await expect(page.locator('#twoStringsOpen')).toHaveText('Continue');
});

test('learn: in lesson 1 a note not found in time shows where it was, then the next comes up', async ({ page }) => {
  await page.goto('/#learn/two-strings');
  await expect(page.locator('#lessonListening')).toHaveText('Listening');
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Less time' }).click();
  await expect(page.locator('#drillTime')).toHaveText('2.0 s');
  await page.getByRole('heading', { name: 'Notes on two strings' }).click(); // off the buttons, which Space would press
  await page.keyboard.press('Space');
  const name = (await page.locator('#drillNote').textContent()) ?? '';
  await expect(page.locator('#drillLast')).toContainText(`${name}: time's up`, { timeout: 4000 });
  await expect(page.locator('#drillFeedback')).toContainText(`${name} on the`);
  await expect(page.locator('.fb-mark.answer').first()).toHaveText(name);
  await expect(page.locator('#drillCount')).toHaveText('2 / 20', { timeout: 4000 });
  await page.keyboard.press('Space');
  await expect(page.locator('#drillSummary')).toHaveText('0 of 1');
});

// The barre shapes, from the barre's fret, as in src/common/chords/barre.ts.
const SHAPES = {
  'E-major': [0, 2, 2, 1, 0, 0],
  'E-minor': [0, 2, 2, 0, 0, 0],
  'A-major': [-1, 0, 2, 2, 2, 0],
  'A-minor': [-1, 0, 2, 2, 1, 0],
};
const barre = (shape: keyof typeof SHAPES, fret: number) => SHAPES[shape].map((d) => (d < 0 ? -1 : d + fret));

test('learn: lesson 2 asks for each shape in turn, hears it anywhere on the neck, and keeps what was played', async ({ page }) => {
  await page.goto('/#learn');
  await page.locator('#twoShapesOpen').click();
  await expect(page).toHaveURL(/#learn\/two-shapes$/);
  await expect(page.locator('#lessonCrumb')).toContainText('The two shapes');
  await expect(page.locator('#lessonListening')).toHaveText('Listening');
  await expect(page.locator('#shape-E-major')).toHaveClass(/asked/);
  await expect(page.locator('#shapesPlayed')).toHaveText('0 of 8 played');

  // The E shape's major, at fret 5: the row's charts follow it there, and the next shape is asked for.
  await strum(page, barre('E-major', 5));
  await expect(page.locator('#shape-E-major')).toHaveClass(/played/);
  await expect(page.locator('#lessonHeard')).toHaveText('Heard A · E shape, fret 5');
  await expect(page.locator('#shapeFretE')).toHaveText('fret 5');
  await expect(page.locator('#shape-E-minor')).toHaveAccessibleName('Am, the E shape at fret 5');
  await expect(page.locator('#shape-E-minor')).toHaveClass(/asked/);

  // Another shape can be picked, and played.
  await page.locator('#shape-A-minor').click();
  await expect(page.locator('#shape-A-minor')).toHaveClass(/asked/);
  await page.waitForTimeout(600);
  await strum(page, barre('A-minor', 3));
  await expect(page.locator('#shape-A-minor')).toHaveClass(/played/);
  await expect(page.locator('#lessonHeard')).toHaveText('Heard Cm · A shape, fret 3');

  // The E shape at fret 8 sounds as the A shape at fret 3 does: asked for the A shape, it counts.
  await page.locator('#shape-A-major').click();
  await page.waitForTimeout(600);
  await strum(page, barre('E-major', 8));
  await expect(page.locator('#shape-A-major')).toHaveClass(/played/);
  await expect(page.locator('#lessonHeard')).toHaveText('Heard C · A shape, fret 3');
  await expect(page.locator('#shapesPlayed')).toHaveText('3 of 8 played');

  // Kept: after a reload, and on the path.
  await page.reload();
  await expect(page.locator('#shapesPlayed')).toHaveText('3 of 8 played');
  await expect(page.locator('#shape-E-minor'), 'the first not yet played is asked for').toHaveClass(/asked/);
  await page.getByRole('link', { name: 'All lessons' }).click();
  await expect(page.locator('#twoShapesCard')).toContainText('In progress');
  await expect(page.locator('#twoShapesMeta')).toHaveText('3 of 8 shapes played');
  await expect(page.locator('#twoShapesOpen')).toHaveText('Continue');
});

test('learn: lesson 2 is done once all eight are played', async ({ page }) => {
  await page.addInitScript(() => {
    const played = ['E-major', 'E-minor', 'E-dom7', 'E-min7', 'A-major', 'A-dom7', 'A-min7'];
    localStorage.setItem('chord-dojo:learn:two-shapes:v1', JSON.stringify({ played }));
    const when = '2026-12-01T10:00:00.000Z';
    localStorage.setItem('chord-dojo:learn:v1', JSON.stringify({ done: { 'barre-basics': when, 'two-strings': when } }));
  });
  await page.goto('/#learn/two-shapes');
  await expect(page.locator('#lessonListening')).toHaveText('Listening');
  await expect(page.locator('#shape-A-minor')).toHaveClass(/asked/);
  await strum(page, barre('A-minor', 5));
  await expect(page.locator('#shapesPlayed')).toHaveText('8 of 8 played');
  await page.locator('#shapesNext').click();
  await expect(page).toHaveURL(/#learn\/find-it$/);
  await page.getByRole('link', { name: 'All lessons' }).click();
  await expect(page.locator('#twoShapesCard')).toContainText('Done');
  await expect(page.locator('#findItCard'), 'the next lesson stands out').toHaveClass(/featured/);
});

/** The chord up in Find it, and where it is: [E shape frets, A shape frets]. */
async function findTarget(page: Page) {
  const name = (await page.locator('#findChord').textContent()) ?? '';
  const places = await page.evaluate(async (name) => {
    const { placesOf, poolOf } = await import('/src/learn/lessons/find-it/find-it.ts');
    const target = poolOf({ qualities: ['major', 'minor', 'dom7', 'min7'], roots: 'all' }).find((t) => t.name === name);
    return target ? placesOf(target).map((chord) => chord.frets) : [];
  }, name);
  return { name, places };
}

test('learn: lesson 3 names a chord, gives hints one at a time, and counts it found in either shape', async ({ page }) => {
  await page.goto('/#learn');
  await page.locator('#findItOpen').click();
  await expect(page).toHaveURL(/#learn\/find-it$/);
  await expect(page.locator('#lessonCrumb')).toContainText('Find it');
  await expect(page.locator('#lessonListening')).toHaveText('Listening');

  // Minor chords only.
  await page.locator('#findQualities [data-quality="major"]').click();
  await expect(page.locator('#findQualities [aria-pressed="true"]')).toHaveText(['Minor']);
  await page.locator('#findQualities [data-quality="minor"]').click();
  await expect(page.locator('#findQualities [aria-pressed="true"]'), 'one quality stays').toHaveText(['Minor']);

  await page.getByRole('heading', { name: 'Find it' }).click(); // off the buttons, which Space would press
  await page.keyboard.press('Space');
  await expect(page.locator('#findCount')).toHaveText('1 / 10');
  const { name, places } = await findTarget(page);
  expect(name).toMatch(/m$/);

  // H: where the root is, then the charts.
  await expect(page.locator('#findHint')).toHaveText(/Where's the root\?/);
  await page.keyboard.press('h');
  await expect(page.locator('.fb-mark.answer')).toHaveCount(2);
  await expect(page.locator('#findCharts')).toBeHidden();
  await page.keyboard.press('h');
  await expect(page.locator('#findCharts .chord-diagram')).toHaveCount(2);
  await expect(page.locator('#findHint')).toBeHidden();

  // The major chord on the same root isn't it; the A shape is.
  await strum(page, places[0].map((f, s) => (s === 3 ? f + 1 : f)));
  await expect(page.locator('#lessonHeard')).toContainText('E shape');
  await expect(page.locator('#findCount')).toHaveText('1 / 10');
  await page.waitForTimeout(600);
  await strum(page, places[1]);
  await expect(page.locator('#findLast')).toContainText(`${name} ·`);
  await expect(page.locator('#findCount')).toHaveText('2 / 10');

  // Stopped, the run says how it went; only a run played to its end can be the best.
  await page.keyboard.press('Space');
  await expect(page.locator('#findSummary')).toHaveText('1 of 1');
  await expect(page.locator('.drill-where')).toHaveText(/^found, \d+\.\d s on average, 2 hints$/);
  await expect(page.locator('#findBest')).toBeHidden();
});

test('learn: a clean run of lesson 3, every chord found without a hint, finishes it', async ({ page }) => {
  await page.goto('/#learn/find-it');
  await expect(page.locator('#lessonListening')).toHaveText('Listening');
  await page.locator('#findStart').click();
  for (let i = 1; i <= 10; i++) {
    await expect(page.locator('#findCount')).toHaveText(`${i} / 10`);
    const { name, places } = await findTarget(page);
    await page.waitForTimeout(600);
    await strum(page, places[i % 2]);
    await expect(page.locator('#findLast')).toContainText(`${name} ·`);
  }
  await expect(page.locator('#findSummary')).toHaveText('10 of 10');
  await expect(page.locator('#findBest')).toHaveText(/^Best run 10 of 10 · \d+\.\d s$/);
  await page.getByRole('link', { name: 'All lessons' }).click();
  await expect(page.locator('#findItCard')).toContainText('Done');
  await expect(page.locator('#findItMeta')).toHaveText('Best run: 10 of 10');
});
