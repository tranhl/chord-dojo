import { test, expect } from './fixtures.js';

/**
 * Synthesizes every strum of the run the saved settings plan, with `shapes[bar]` the frets
 * for each bar. Done before the run starts: on a slow machine synthesizing all of them
 * takes longer than the count-in.
 */
async function prepareRun(page, shapes) {
  await page.evaluate(async (frets) => {
    const { planRun, currentPattern, currentProgression } = await import('/src/lib/rhythm.js');
    const settings = JSON.parse(localStorage.getItem('chord-dojo:settings:v1'));
    const plan = planRun({
      progression: currentProgression(settings),
      pattern: currentPattern(settings),
      bpm: settings.bpm,
      repeats: settings.repeats,
    });
    // Each strum rings until the next one (or the bar's end), then is damped.
    const ids = [];
    for (const [i, strum] of plan.strums.entries()) {
      const next = plan.strums[i + 1];
      const until = (next && next.bar === strum.bar ? next.at : plan.bars[strum.bar].end) - strum.at;
      ids.push(await window.fakeMic.prepare(frets[strum.bar], { until, seed: 40 + i }));
    }
    window.preparedRun = { plan, ids };
  }, shapes);
}

/** Plays the prepared run into the fake microphone, every strum on time. */
async function playRun(page) {
  await expect(page.locator('#rhythmStage')).toHaveAttribute('data-downbeat', /\d/);
  await page.evaluate(() => {
    const { plan, ids } = window.preparedRun;
    const downbeat = Number(document.getElementById('rhythmStage').dataset.downbeat);
    const now = performance.now();
    plan.strums.forEach((strum, i) => window.fakeMic.play(ids[i], (downbeat - now) / 1000 + strum.at));
  });
}

/** Opens the Rhythm tab with the microphone on, once the audio clock runs steadily. */
async function openRhythm(page) {
  await page.goto('/#rhythm');
  await expect(page.locator('#viewBtn')).toHaveText('Rhythm');
  await expect(page.locator('#micBadge')).toHaveText('Listening');
  // An audio clock that has only just started runs in fits, which would throw the test's
  // own timing (not the app's) off.
  await page.waitForTimeout(1_000);
}

const seed = (settings) =>
  localStorage.setItem('chord-dojo:settings:v1', JSON.stringify({ countIn: false, volume: 0, ...settings }));

test('rhythm: a progression strummed in time scores every strum and every bar', async ({ page }) => {
  await page.addInitScript(seed, { progression: 'pop', pattern: 'quarters', bpm: 120, repeats: 1 });
  await openRhythm(page);
  const shapes = await page.evaluate(async () => {
    const { CHORD_MAP } = await import('/src/lib/chords.js');
    return ['G', 'D', 'Em', 'C'].map((id) => CHORD_MAP.get(id).frets);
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
    const { CHORD_MAP } = await import('/src/lib/chords.js');
    return [...['G', 'D', 'Em'].map((id) => CHORD_MAP.get(id).frets), [-1, 3, 2, 0, 1, 1]]; // C with an F on top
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
    const { CHORD_MAP } = await import('/src/lib/chords.js');
    return ['G', 'C'].map((id) => CHORD_MAP.get(id).frets);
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
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('chord-dojo:settings:v1')));
  expect(saved).toMatchObject({ progression: 'custom', customProgression: ['G', 'C'], pattern: 'custom' });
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

test('rhythm: switching views stops a run; the view menu works by mouse and keyboard', async ({ page }) => {
  await page.goto('/#rhythm');
  await expect(page.locator('#micBadge')).toHaveText('Listening');
  await page.keyboard.press('Space');
  await expect(page.locator('#rhythmStart')).toContainText('Stop');
  await expect(page.locator('#rhythmProgression')).toBeDisabled();

  const button = page.locator('#viewBtn');
  const menu = page.locator('#viewMenu');
  await expect(button).toHaveText('Rhythm');
  await button.click();
  await expect(menu).toBeVisible();
  await expect(page.locator('#tabRhythm')).toBeFocused();
  await page.locator('#tabTuner').click();
  await expect(menu).toBeHidden();
  await expect(button).toHaveText('Tuner');
  await expect(page).toHaveURL(/#tuner$/);
  await expect(page.locator('#tunerView')).toBeVisible();

  // Keyboard: open with ↓, move with the arrows (wrapping), pick with Enter, close with Escape.
  await button.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#tabTuner')).toBeFocused();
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
