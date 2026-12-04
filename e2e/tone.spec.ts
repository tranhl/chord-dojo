import { test, expect } from './fixtures.ts';

const DRIVE = { drive: 10, cabHz: 4500 }; // high gain (see src/common/audio/testing/synth.ts)

test('a distorted guitar on the clean tone is noticed, and one click switches the tone', async ({ page, app }) => {
  await page.addInitScript(() =>
    localStorage.setItem('chord-dojo:settings:v1', JSON.stringify({ countIn: false, pool: ['C', 'G', 'Em', 'A'] })),
  );
  await app.open('practice');
  await app.start();
  const alert = page.locator('#toneAlert');
  for (let i = 0; i < 6 && !(await alert.isVisible()); i++) {
    const chord = await app.waitForChord();
    await app.strum(chord.frets, { seed: 30 + i, ...DRIVE });
    await page.waitForTimeout(1_200);
  }
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('sounds distorted');

  await page.locator('#toneAlertAction').click();
  await expect(alert).toBeHidden();
  const chord = await app.waitForChord();
  await app.strum(chord.frets, { seed: 40, ...DRIVE });
  await expect.poll(async () => (await app.chord())?.id, { timeout: 5_000 }).not.toBe(chord.id);

  await page.locator('#settingsBtn').click();
  await expect(page.locator('#toneSeg [aria-pressed="true"]')).toHaveText('Distorted');
  await expect(page.locator('#toneHint')).toContainText('turn the gain down');
  await expect(page.locator('#buzzOff')).toBeVisible(); // distortion would read as buzz
  await expect(page.locator('#buzzControls')).toBeHidden();
});

test('very heavy distortion on the distorted tone gets a warning that can be dismissed', async ({ page, app }) => {
  await page.addInitScript(() =>
    localStorage.setItem('chord-dojo:settings:v1', JSON.stringify({ countIn: false, tone: 'distorted', pool: ['C', 'G', 'Em', 'A'] })),
  );
  await app.open('practice');
  await app.start();
  const alert = page.locator('#toneAlert');
  for (let i = 0; i < 6 && !(await alert.isVisible()); i++) {
    const chord = await app.waitForChord();
    await app.strum(chord.frets, { seed: 50 + i, drive: 40, cabHz: 4000 });
    await page.waitForTimeout(1_200);
  }
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('Heavy distortion');
  await page.locator('#toneAlertClose').click();
  await expect(alert).toBeHidden();
});
