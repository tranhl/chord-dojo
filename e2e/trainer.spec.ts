import { test, expect } from './fixtures.ts';

/** The chord's frets with its highest sounding string moved up a fret: a wrong note on top. */
const topStringOff = (frets: number[]) => {
  const top = frets.findLastIndex((f) => f >= 0);
  return frets.map((f, s) => (s === top ? f + 1 : f));
};

test('the app loads with the microphone on', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Helio');
  await expect(page.locator('#micBadge')).toHaveText('Listening');
  await expect(page.locator('#startBtn')).toContainText('Start');
});

test('practice: a wrong note is called out, and the chord waits until it is played right', async ({ page, app }) => {
  // Chords where the top string a fret up is a stray note, not another chord (as D's would be
  // Dsus4, and Am's Fmaj7).
  await page.addInitScript(() => localStorage.setItem('helio:settings:v1', JSON.stringify({ pool: ['C', 'A', 'E'] })));
  await app.open('practice');
  await app.start();
  const chord = await app.waitForChord();

  await app.strum(topStringOff(chord.frets), { strumMs: 35 });
  const shown = new Set<string>();
  for (let i = 0; i < 30; i++) {
    shown.add((await app.live().textContent()) ?? '');
    await page.waitForTimeout(50);
  }
  const what = `${chord.name} with its top string a fret up showed: ${[...shown].join(' / ')}`;
  expect([...shown].some((text) => /Almost: .*stray .* ringing/.test(text)), what).toBe(true);
  expect([...shown].some((text) => text.includes('✓')), what).toBe(false);
  expect((await app.chord())?.id, 'still on the same chord').toBe(chord.id);

  await app.strum(chord.frets, { seed: 9 });
  await expect.poll(async () => (await app.chord())?.id, { timeout: 5_000 }).not.toBe(chord.id);
});

test('practice: a string left out is called out', async ({ page, app }) => {
  await app.open('practice');
  await app.start();
  const chord = await app.waitForChord();
  // The bass string can always be checked: no lower string makes its note as a harmonic.
  const bass = chord.frets.findIndex((f) => f >= 0);
  await app.strum(chord.frets, { muted: [bass] });
  await expect(app.live()).toContainText(/Almost: the .* string isn't sounding/, { timeout: 5_000 });
  await page.waitForTimeout(1_000);
  expect((await app.chord())?.id, 'still on the same chord').toBe(chord.id);
});

test('challenge: chords played in time are scored right, with change times', async ({ page, app }) => {
  await app.open('challenge');
  await app.start();
  for (let i = 0; i < 3; i++) {
    const chord = await app.waitForChord();
    await app.strum(chord.frets, { seed: 20 + i });
    await expect.poll(async () => (await app.chord())?.id, { timeout: 3_000 }).not.toBe(chord.id);
  }
  await app.start(); // stop
  const results = page.locator('#stage div.results');
  await expect(results).toContainText('3 of 3 right');
  await expect(results).toContainText('average change');
  await expect(results).not.toContainText('misses count');
});

test('challenge: chords that time out count as the whole limit in the average', async ({ page, app }) => {
  await app.open('challenge');
  for (let i = 0; i < 4; i++) await page.locator('#timeDown').click(); // 3 s → 1 s
  await expect(page.locator('#timeField')).toContainText('1.0 s');
  await app.start();
  await app.waitForChord();
  await page.waitForTimeout(2_800); // two chords run out of time
  await app.start(); // stop
  const results = page.locator('#stage div.results');
  await expect(results).toContainText('0 of 2 right');
  await expect(results).toContainText('1.0 s');
  await expect(results).toContainText('misses count as 1.0 s');
});

test('Space starts and stops a run, but not while Settings is open', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#micBadge')).toHaveText('Listening');
  const start = page.locator('#startBtn');

  await page.keyboard.press('Space');
  await expect(start).toContainText('Stop');
  await page.keyboard.press('Space');
  await expect(start).toContainText('Start');

  await page.locator('#settingsBtn').click();
  await expect(page.locator('#settingsDialog')).toBeVisible();
  await expect(page.locator('#settingsDialog h3')).toHaveText(['Microphone', 'Sound cues', 'Chord detection', 'Buzz detection']);
  await expect(page.locator('#detectSection #chromaBars'), 'what the mic hears, while it listens').toBeVisible();
  // Buzz detection is always on with a clean tone; there is nothing to switch.
  await expect(page.locator('#buzzControls')).toBeVisible();
  await expect(page.locator('#buzzOff')).toBeHidden();
  await page.keyboard.press('Space');
  await expect(start).toContainText('Start');
  await page.keyboard.press('Escape');
  await expect(page.locator('#settingsDialog')).toBeHidden();
});

test('T opens the tuner from any view and closes it back, but not while Settings is open', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#micBadge')).toHaveText('Listening');
  const tunerBtn = page.locator('#tunerBtn');

  await page.keyboard.press('Space');
  await page.keyboard.press('t');
  await expect(page.locator('#tunerView')).toBeVisible();
  await expect(tunerBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/#tuner$/);
  await page.keyboard.press('t');
  await expect(page.locator('#tunerView')).toBeHidden();
  await expect(page.locator('#startBtn'), 'the run stopped when the tuner opened').toContainText('Start');

  // From a lesson, and back to it.
  await page.goto('/#learn/scale-basics');
  await page.keyboard.press('T');
  await expect(page.locator('#tunerView')).toBeVisible();
  await page.keyboard.press('T');
  await expect(page).toHaveURL(/#learn\/scale-basics$/);

  await page.locator('#settingsBtn').click();
  await expect(page.locator('#settingsDialog')).toBeVisible();
  await page.keyboard.press('t');
  await expect(tunerBtn).toHaveAttribute('aria-pressed', 'false');
});

test('history saved under the old app name carries over', async ({ page }) => {
  const run = {
    started: Date.now() - 60_000,
    seconds: 30,
    mode: 'challenge',
    limit: 3,
    order: 'random',
    hard: false,
    planned: 2,
    complete: true,
    chords: ['C', 'G'],
    results: ['correct', 'correct'],
    times: [1.2, 1.4],
  };
  await page.addInitScript((saved) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('chord-dojo:runs:v1', JSON.stringify([saved]));
      sessionStorage.setItem('seeded', '1');
    }
  }, run);
  await page.goto('/');
  await expect(page.locator('#historyBody')).toBeVisible();
  const keys = await page.evaluate(() => Object.keys(localStorage).sort());
  expect(keys).toContain('helio:runs:v1');
  expect(keys).not.toContain('chord-dojo:runs:v1');
});

test('a run counts in for 3 seconds before the first chord', async ({ page, app }) => {
  await app.open('challenge');
  await app.start();
  await expect(page.locator('#stage')).toHaveClass(/counting/);
  await expect(page.locator('#status')).toHaveText('Get ready… 3');
  await expect(page.locator('#stage')).not.toHaveClass(/counting/, { timeout: 5_000 });
  expect(await app.chord(), 'the first chord is up').not.toBeNull();
});

test('challenges are shuffled or in the order picked, chosen beside the mode', async ({ page, app }) => {
  await page.addInitScript(() => localStorage.setItem('helio:settings:v1', JSON.stringify({ pool: ['G', 'C', 'Em'] })));
  await app.open('challenge');
  const chords = page.locator('#stage .ready-chords li');
  await expect(page.locator('#orderSeg [aria-pressed="true"]')).toHaveText('Shuffle');
  await expect(chords).toHaveText(['C', 'G', 'Em']);

  await page.locator('#orderSeg button', { hasText: 'In order' }).click();
  await expect(chords, 'listed in the order they come up').toHaveText(['G', 'C', 'Em']);

  await page.locator('#modeSeg button', { hasText: 'Practice' }).click();
  await expect(page.locator('#orderField'), 'Practice picks by spaced repetition').toBeHidden();
});

test('the side panels fold away to their heads, and stay folded after a reload', async ({ page, app }) => {
  await app.open();
  const chords = page.locator('details[data-panel="chords"]');
  await chords.locator('summary').click();
  await expect(page.locator('#chordGroups')).toBeHidden();
  await expect(page.locator('#poolCount'), 'the count stays in sight').toHaveText('8 selected');
  await expect(page.locator('#barreShapes'), 'the other panel stays open').toBeVisible();
  // The fold is saved as the browser reports it (a toggle event, a moment after the click).
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('helio:settings:v1') ?? '{}').collapsed);
  await expect.poll(saved).toEqual(['chords']);

  await page.reload();
  await expect(page.locator('#chordGroups')).toBeHidden();
  await chords.locator('summary').click();
  await expect(page.locator('#chordGroups')).toBeVisible();
});
