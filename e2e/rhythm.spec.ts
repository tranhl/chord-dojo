import type { Page } from '@playwright/test';
import type { Settings } from '../src/settings/settings.types.ts';
import type { Slot } from '../src/rhythm/rhythm.types.ts';
import { test, expect } from './fixtures.ts';

/**
 * Synthesizes every strum of the run the saved settings plan, with `shapes[bar]` the frets
 * for each bar. Done before the run starts: on a slow machine synthesizing all of them
 * takes longer than the count-in.
 */
async function prepareRun(page: Page, shapes: number[][]) {
  await page.evaluate(async (frets) => {
    const { planRun, currentPattern, currentProgression } = await import('/src/rhythm/rhythm.ts');
    const settings: Settings = JSON.parse(localStorage.getItem('chord-dojo:settings:v1') ?? '{}');
    const plan = planRun({
      progression: currentProgression(settings),
      pattern: currentPattern(settings),
      bpm: settings.bpm,
      repeats: settings.repeats,
    });
    // Each strum rings until the next one (or the bar's end), then is damped.
    const ids: number[] = [];
    for (const [i, strum] of plan.strums.entries()) {
      const next = plan.strums[i + 1];
      const until = (next && next.bar === strum.bar ? next.at : plan.bars[strum.bar].end) - strum.at;
      ids.push(await window.fakeMic.prepare(frets[strum.bar], { until, seed: 40 + i }));
    }
    window.preparedRun = { plan, ids };
  }, shapes);
}

/** Plays the prepared run into the fake microphone, every strum on time. */
async function playRun(page: Page) {
  await expect(page.locator('#rhythmStage')).toHaveAttribute('data-downbeat', /\d/);
  await page.evaluate(() => {
    const { plan, ids } = window.preparedRun;
    const downbeat = Number(document.getElementById('rhythmStage')?.dataset.downbeat);
    const now = performance.now();
    plan.strums.forEach((strum, i) => window.fakeMic.play(ids[i], (downbeat - now) / 1000 + strum.at));
  });
}

/** Opens the Rhythm tab with the microphone on, once the audio clock runs steadily. */
async function openRhythm(page: Page) {
  await page.goto('/#rhythm');
  await expect(page.locator('#viewBtn')).toHaveText('Rhythm');
  await expect(page.locator('#micBadge')).toHaveText('Listening');
  // An audio clock that has only just started runs in fits, which would throw the test's
  // own timing (not the app's) off.
  await page.waitForTimeout(1_000);
}

const seed = (settings: Partial<Settings>) =>
  localStorage.setItem('chord-dojo:settings:v1', JSON.stringify({ countIn: false, volume: 0, ...settings }));

test('rhythm: a progression strummed in time scores every strum and every bar', async ({ page }) => {
  await page.addInitScript(seed, { progression: 'pop', pattern: 'quarters', bpm: 120, repeats: 1 });
  await openRhythm(page);
  const shapes = await page.evaluate(async () => {
    const { chordOf } = await import('/src/common/chords/chords.ts');
    return ['G', 'D', 'Em', 'C'].map((id) => chordOf(id).frets);
  });
  await prepareRun(page, shapes);
  await page.locator('#rhythmStart').click();
  await playRun(page);

  const results = page.locator('#rhythmResults');
  await expect(results).toBeVisible({ timeout: 15_000 });
  await expect(results).toContainText('Run complete');
  await expect(results).toContainText('16 of 16 heard');
  await expect(results).toContainText('4/4');
  await expect(results.locator('.bar-results .dot.missed')).toHaveCount(0);
  console.info(`rhythm e2e: ${await results.locator('.results-hero').innerText()}`.replace(/\n/g, ' '));
});

test('rhythm: a bar with a wrong note is called out', async ({ page }) => {
  await page.addInitScript(seed, { progression: 'pop', pattern: 'whole', bpm: 120, repeats: 1 });
  await openRhythm(page);
  const shapes = await page.evaluate(async () => {
    const { chordOf } = await import('/src/common/chords/chords.ts');
    return [...['G', 'D', 'Em'].map((id) => chordOf(id).frets), [-1, 3, 2, 0, 1, 1]]; // C with an F on top
  });
  await prepareRun(page, shapes);
  await page.locator('#rhythmStart').click();
  await playRun(page);

  const results = page.locator('#rhythmResults');
  await expect(results).toBeVisible({ timeout: 15_000 });
  await expect(results).toContainText('3/4');
  await expect(results.locator('.bar-results li.issue')).toHaveCount(1);
  await expect(results.locator('.bar-results li.issue')).toContainText('C');
  await expect(results.locator('.bar-results li.issue')).toContainText('Stray F');
});

test('rhythm: a progression and strumming pattern of your own', async ({ page }) => {
  await page.addInitScript(seed, { progression: 'pop', pattern: 'whole', bpm: 120, repeats: 1 });
  await openRhythm(page);
  const bars = page.locator('#barEdit li');
  const slots = page.locator('#strumEdit button');
  await expect(bars).toHaveCount(4);

  // Bars: G – C, from G – D – Em – C.
  await page.getByRole('button', { name: 'Remove bar 4' }).click();
  await page.getByRole('button', { name: 'Remove bar 3' }).click();
  await page.getByLabel('Bar 2', { exact: true }).selectOption('C');
  await expect(bars).toHaveCount(2);
  await expect(page.locator('#rhythmProgression')).toHaveValue('custom');
  await expect(page.getByRole('button', { name: 'Remove bar 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add a bar' })).toBeEnabled();

  // Strums: down on 1 (the preset's), and a slot tapped through rest → down → up → rest → down.
  await expect(slots.nth(4)).toHaveAccessibleName('3: rest');
  await slots.nth(4).click();
  await expect(slots.nth(4)).toHaveAccessibleName('3: down');
  await slots.nth(4).click();
  await expect(slots.nth(4)).toHaveAccessibleName('3: up');
  await slots.nth(4).click();
  await slots.nth(4).click();
  await expect(slots.nth(4)).toHaveAccessibleName('3: down');
  await expect(page.locator('#rhythmPattern')).toHaveValue('custom');
  await expect(page.locator('#rhythmLane .strum')).toHaveCount(2);
  await expect(page.locator('#rhythmWhere')).toHaveText('G – C, 1× through');

  // A preset, then Custom again, brings yours back.
  await page.locator('#rhythmPattern').selectOption('eighths');
  await expect(page.locator('#rhythmLane .strum')).toHaveCount(8);
  await page.locator('#rhythmPattern').selectOption('custom');
  await expect(page.locator('#rhythmLane .strum')).toHaveCount(2);

  const shapes = await page.evaluate(async () => {
    const { chordOf } = await import('/src/common/chords/chords.ts');
    return ['G', 'C'].map((id) => chordOf(id).frets);
  });
  await prepareRun(page, shapes);
  await page.locator('#rhythmStart').click();
  await expect(slots.first()).toBeDisabled();
  await expect(page.getByLabel('Bar 1', { exact: true })).toBeDisabled();
  await playRun(page);

  const results = page.locator('#rhythmResults');
  await expect(results).toBeVisible({ timeout: 15_000 });
  await expect(results).toContainText('Custom (D···D···)');
  await expect(results).toContainText('4 of 4 heard');
  await expect(results).toContainText('2/2');

  // It's kept for next time.
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('chord-dojo:settings:v1') ?? '{}'));
  expect(saved).toMatchObject({ progression: 'custom', customProgression: ['G', 'C'], pattern: 'custom' });
});

test('rhythm: a strumming pattern in sixteenths', async ({ page }) => {
  await page.addInitScript(seed, { progression: 'custom', customProgression: ['G', 'C'], pattern: 'whole', bpm: 100, repeats: 1 });
  await openRhythm(page);
  const slots = page.locator('#strumEdit button');
  const lane = page.locator('#rhythmLane li');
  const grid = page.locator('#gridSeg');
  await expect(grid.getByRole('button', { name: 'Eighths' })).toHaveAttribute('aria-pressed', 'true');
  await expect(slots).toHaveCount(8);

  // Sixteenths: the preset's strum stays on 1, and the tempo comes down to what sixteenths
  // can be played at.
  await grid.getByRole('button', { name: 'Sixteenths' }).click();
  await expect(grid.getByRole('button', { name: 'Sixteenths' })).toHaveAttribute('aria-pressed', 'true');
  await expect(slots).toHaveCount(16);
  await expect(lane).toHaveCount(16);
  await expect(page.locator('#strumEdit .count')).toHaveText([...'1e&a2e&a3e&a4e&a']);
  await expect(page.locator('#rhythmPattern')).toHaveValue('custom');
  await expect(page.locator('#bpmValue')).toHaveText('70 bpm');
  await expect(page.locator('#strumHint')).toContainText('up to 70 bpm');
  await page.locator('#bpmUp').click();
  await expect(page.locator('#bpmValue')).toHaveText('70 bpm');

  // Strums on the e and a: up on the a of 1, down on the e of 2, down on 3, up on the a of
  // 3, down on the e of 4.
  for (const [slot, taps] of [[3, 2], [5, 1], [8, 1], [11, 2], [13, 1]]) {
    for (let n = 0; n < taps; n++) await slots.nth(slot).click();
  }
  await expect(slots.nth(0)).toHaveAccessibleName('1: down');
  await expect(slots.nth(3)).toHaveAccessibleName('1 a: up');
  await expect(slots.nth(5)).toHaveAccessibleName('2 e: down');
  await expect(slots.nth(6)).toHaveAccessibleName('2 and: rest');
  await expect(page.locator('#rhythmLane .strum')).toHaveCount(6);

  const shapes = await page.evaluate(async () => {
    const { chordOf } = await import('/src/common/chords/chords.ts');
    return ['G', 'C'].map((id) => chordOf(id).frets);
  });
  await prepareRun(page, shapes);
  await page.locator('#rhythmStart').click();
  await expect(grid.getByRole('button', { name: 'Eighths' })).toBeDisabled();
  await playRun(page);

  const results = page.locator('#rhythmResults');
  await expect(results).toBeVisible({ timeout: 15_000 });
  await expect(results).toContainText('Custom (D··U·D··D··U·D··) · 70 bpm');
  await expect(results).toContainText('12 of 12 heard');
  await expect(results).toContainText('2/2');
  await expect(results.locator('.bar-results li').first().locator('.dot')).toHaveCount(6);
  await expect(results.locator('.bar-results .dot.missed')).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('chord-dojo:settings:v1') ?? '{}'));
  expect(saved).toMatchObject({ pattern: 'custom', bpm: 70, customPattern: [...'D··U·D··D··U·D··'].map((c) => (c === '·' ? null : c)) });

  // Back to eighths: the strums on the e and a go, those on 1 and 3 stay.
  await grid.getByRole('button', { name: 'Eighths' }).click();
  await expect(lane).toHaveCount(8);
  await expect(page.locator('#rhythmLane .strum')).toHaveCount(2);
  await expect(page.locator('#strumHint')).not.toContainText('Sixteenths');
});

test('rhythm: a pattern of your own saved in eighths loads as it was', async ({ page }) => {
  const customPattern: Slot[] = ['D', null, null, 'U', 'D', null, null, 'U'];
  await page.addInitScript(seed, { progression: 'pop', pattern: 'custom', customPattern, bpm: 120 });
  await page.goto('/#rhythm');
  await expect(page.locator('#rhythmPattern')).toHaveValue('custom');
  await expect(page.locator('#gridSeg [aria-pressed="true"]')).toHaveText('Eighths');
  await expect(page.locator('#bpmValue')).toHaveText('120 bpm');
  await expect(page.locator('#rhythmLane li')).toHaveCount(8);
  await expect(page.locator('#rhythmLane .strum')).toHaveCount(4);
  await expect(page.locator('#strumEdit .count')).toHaveText([...'1&2&3&4&']);
  await expect(page.locator('#strumEdit button').nth(3)).toHaveAccessibleName('2 and: up');
});

test('rhythm: sixteenths fit a phone, in two rows of eight', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addInitScript(seed, { pattern: 'custom', customPattern: Array(16).fill('D'), bpm: 60 });
  await page.goto('/#rhythm');
  await expect(page.locator('#rhythmLane li')).toHaveCount(16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'page width').toBeLessThanOrEqual(375);
  for (const slots of ['#rhythmLane li', '#strumEdit button']) {
    const tops = await page.locator(slots).evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(new Set(tops.slice(0, 8)).size, `${slots}: beats 1 and 2 in a row`).toBe(1);
    expect(new Set(tops.slice(8)).size, `${slots}: beats 3 and 4 in a row`).toBe(1);
    expect(tops[8], `${slots}: beats 3 and 4 below`).toBeGreaterThan(tops[0]);
  }
});

test('rhythm: a pattern of only rests asks for a strum instead of starting', async ({ page }) => {
  await page.addInitScript(seed, { progression: 'pop', pattern: 'whole' });
  await openRhythm(page);
  await page.locator('#strumEdit button').first().click(); // down → up
  await page.locator('#strumEdit button').first().click(); // up → rest
  await page.locator('#rhythmStart').click();
  await expect(page.locator('#rhythmStatus')).toContainText('all rests');
  await expect(page.locator('#rhythmStart')).toContainText('Start');
});

test('rhythm: switching views stops a run; the tuner button opens and closes the tuner; the view menu works by mouse and keyboard', async ({ page }) => {
  await page.goto('/#rhythm');
  await expect(page.locator('#micBadge')).toHaveText('Listening');
  await page.keyboard.press('Space');
  await expect(page.locator('#rhythmStart')).toContainText('Stop');
  await expect(page.locator('#rhythmProgression')).toBeDisabled();

  const button = page.locator('#viewBtn');
  const menu = page.locator('#viewMenu');
  await expect(button).toHaveText('Rhythm');

  // The tuner has its own button beside Settings: it stops the run, and closes back to the view it came from.
  const tunerBtn = page.locator('#tunerBtn');
  await tunerBtn.click();
  await expect(tunerBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/#tuner$/);
  await expect(page.locator('#tunerView')).toBeVisible();
  await expect(button).toHaveText('Rhythm');
  await tunerBtn.click();
  await expect(tunerBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(page).toHaveURL(/#rhythm$/);
  await expect(page.locator('#rhythmStart')).toContainText('Start');
  await expect(page.locator('#rhythmProgression')).toBeEnabled();

  // The menu holds the views; picking one closes the tuner.
  await tunerBtn.click();
  await button.click();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitemradio')).toHaveCount(3);
  await expect(page.locator('#tabRhythm')).toBeFocused();
  await page.locator('#tabRhythm').click();
  await expect(menu).toBeHidden();
  await expect(page.locator('#tunerView')).toBeHidden();
  await expect(tunerBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(page).toHaveURL(/#rhythm$/);

  // Keyboard: open with ↓, move with the arrows (wrapping), pick with Enter, close with Escape.
  await button.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#tabRhythm')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#tabLearn')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#tabTrainer')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
  await expect(button).toHaveText('Chords');
  await expect(page.locator('#tabTrainer')).toHaveAttribute('aria-checked', 'true');

  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(button).toHaveText('Chords');

  // A click outside closes it without changing the view.
  await button.click();
  await page.locator('#trainerView').click({ position: { x: 5, y: 5 } });
  await expect(menu).toBeHidden();

  await button.click();
  await page.locator('#tabRhythm').click();
  await expect(page.locator('#rhythmStart')).toContainText('Start');
  await expect(page.locator('#rhythmProgression')).toBeEnabled();
});
