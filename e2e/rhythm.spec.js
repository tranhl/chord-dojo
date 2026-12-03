import { test, expect } from './fixtures.js';

/**
 * Synthesizes every strum of the run the saved settings plan, with `shapes[bar]` the frets
 * for each bar. Done before the run starts: on a slow machine synthesizing all of them
 * takes longer than the count-in.
 */
async function prepareRun(page, shapes) {
  await page.evaluate(async (frets) => {
    const { planRun, PATTERNS, PROGRESSIONS } = await import('/js/rhythm.js');
    const settings = JSON.parse(localStorage.getItem('chord-dojo:settings:v1'));
    const plan = planRun({
      progression: PROGRESSIONS.find((p) => p.id === settings.progression),
      pattern: PATTERNS.find((p) => p.id === settings.pattern),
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
  await expect(page.locator('#tabRhythm')).toHaveAttribute('aria-selected', 'true');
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
    const { CHORD_MAP } = await import('/js/chords.js');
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
    const { CHORD_MAP } = await import('/js/chords.js');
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

test('rhythm: switching tabs stops a run, and the tabs cycle with the arrow keys', async ({ page }) => {
  await page.goto('/#rhythm');
  await expect(page.locator('#micBadge')).toHaveText('Listening');
  await page.keyboard.press('Space');
  await expect(page.locator('#rhythmStart')).toContainText('Stop');
  await expect(page.locator('#rhythmProgression')).toBeDisabled();

  await page.locator('#tabRhythm').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#tabTuner')).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/#tuner$/);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#tabTrainer')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#tabTrainer')).toHaveText('Chords');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#tabRhythm')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#rhythmStart')).toContainText('Start');
  await expect(page.locator('#rhythmProgression')).toBeEnabled();
});
