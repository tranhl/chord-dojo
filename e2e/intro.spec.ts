import { test, expect } from './fixtures.ts';

// A first visit: nothing saved yet (fixtures.ts saves settings for every other test, which
// counts as having used the app before). Cleared once per tab, so a reload is a later visit.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('first-visit')) return;
    sessionStorage.setItem('first-visit', 'done');
    localStorage.clear();
  });
});

test('first visit: the intro explains the app, and asks for the microphone only when told to', async ({ page }) => {
  await page.goto('/');
  const intro = page.locator('#intro');
  await expect(intro.getByRole('heading', { name: 'Welcome to Chord Dojo' })).toBeVisible();
  expect(await page.evaluate(() => window.fakeMic.requests), 'no microphone prompt as the page loads').toBe(0);

  await intro.getByRole('button', { name: 'Get started' }).click();
  await expect(intro.getByRole('heading', { name: 'How it works' })).toBeVisible();
  await intro.getByRole('button', { name: 'Back' }).click();
  await expect(intro.getByRole('heading', { name: 'Welcome to Chord Dojo' })).toBeVisible();
  await intro.getByRole('button', { name: 'Get started' }).click();
  await intro.getByRole('button', { name: 'Next' }).click();

  await expect(intro.getByRole('heading', { name: 'Let it hear you' })).toBeVisible();
  expect(await page.evaluate(() => window.fakeMic.requests)).toBe(0);
  await intro.getByRole('button', { name: 'Turn on the microphone' }).click();
  await expect(intro.getByText('The microphone is on.')).toBeVisible();
  expect(await page.evaluate(() => window.fakeMic.requests)).toBe(1);
  await page.waitForTimeout(500); // let the audio clock settle, as a player would
  await page.evaluate(() => window.fakeMic.strum([-1, 3, 2, 0, 1, 0]));
  await expect(intro.getByText('Heard you.')).toBeVisible();
  await expect(page.locator('#introMeter'), 'the level meter moves').toHaveAttribute('style', /width/);
  // The noise gate can be set here, and it's the one in Settings.
  await expect(intro.getByRole('button', { name: 'Calibrate' })).toBeVisible();
  await page.locator('#introGate').fill('-40');
  await expect(page.locator('#introGateValue')).toHaveText('-40 dB');
  await intro.getByRole('button', { name: 'Next' }).click();

  await expect(intro.getByRole('heading', { name: 'What are you playing?' })).toBeVisible();
  await intro.getByRole('button', { name: /Electric with distortion/ }).click();
  await expect(intro.getByRole('button', { name: /Electric with distortion/ })).toHaveAttribute('aria-pressed', 'true');
  await intro.getByRole('button', { name: 'Next' }).click();

  await expect(intro.getByRole('heading', { name: "You're all set" })).toBeVisible();
  await intro.getByRole('button', { name: 'Tune first' }).click();
  await expect(intro).toBeHidden();
  await expect(page).toHaveURL(/#tuner$/);
  await expect(page.locator('#tunerBadge')).toHaveText('Listening');

  // The choice stuck, and the intro doesn't come back.
  await page.locator('#settingsBtn').click();
  await expect(page.locator('#toneSeg [aria-pressed="true"]')).toHaveText('Distorted');
  await expect(page.locator('#micGateValue')).toHaveText('-40 dB');
  await page.reload();
  await expect(page.locator('#micBadge')).toHaveText('Listening');
  await expect(intro).toBeHidden();
});

test('first visit: skipping the intro leaves the microphone off until Start', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#intro')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#intro')).toBeHidden();
  expect(await page.evaluate(() => window.fakeMic.requests)).toBe(0);
  await expect(page.locator('#micBadge')).toHaveText('Off');

  await page.locator('#startBtn').click();
  await expect(page.locator('#micBadge')).toHaveText('Listening');
  await expect(page.locator('#startBtn')).toContainText('Stop');

  // Settings can show it again.
  await page.locator('#startBtn').click();
  await page.locator('#settingsBtn').click();
  await page.locator('#replayIntro').click();
  await expect(page.locator('#intro').getByRole('heading', { name: 'Welcome to Chord Dojo' })).toBeVisible();
});

test('a later visit the browser would ask about waits for Start instead of prompting', async ({ page }) => {
  await page.addInitScript(() => {
    window.fakeMicPermission = 'prompt';
    localStorage.setItem('chord-dojo:settings:v1', JSON.stringify({ introDone: true }));
  });
  await page.goto('/');
  await expect(page.locator('#intro')).toBeHidden();
  await expect(page.locator('#micBadge')).toHaveText('Off');
  expect(await page.evaluate(() => window.fakeMic.requests)).toBe(0);
  await page.locator('#startBtn').click();
  await expect(page.locator('#micBadge')).toHaveText('Listening');
});

test('the microphone is let go while the player is in another window or tab, and comes back with them', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('chord-dojo:settings:v1', JSON.stringify({ introDone: true }));
  });
  await page.goto('/');
  await expect(page.locator('#micBadge')).toHaveText('Listening');
  expect(await page.evaluate(() => window.fakeMic.live)).toBe(true);
  const live = () => page.evaluate(() => window.fakeMic.live);

  // Another window takes focus: the page stays visible, but the window is blurred.
  const setFocused = (focused: boolean) =>
    page.evaluate((value) => {
      document.hasFocus = () => value;
      window.dispatchEvent(new Event(value ? 'focus' : 'blur'));
    }, focused);
  await page.locator('#startBtn').click();
  await expect(page.locator('#startBtn')).toContainText('Stop');
  await setFocused(false);
  await expect(page.locator('#micBadge')).toHaveText('Off');
  await expect(page.locator('#startBtn')).toContainText('Start'); // the run stopped too
  expect(await live(), 'the stream is stopped').toBe(false);
  await setFocused(true);
  await expect(page.locator('#micBadge')).toHaveText('Listening');
  expect(await live()).toBe(true);

  // Another tab hides the page.
  const setHidden = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (value ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await setHidden(true);
  await expect(page.locator('#micBadge')).toHaveText('Off');
  expect(await live()).toBe(false);
  await setHidden(false);
  await expect(page.locator('#micBadge')).toHaveText('Listening');
  expect(await live()).toBe(true);
  expect(await page.evaluate(() => window.fakeMic.requests)).toBe(3);
});
