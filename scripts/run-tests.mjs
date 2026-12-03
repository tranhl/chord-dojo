// Runs the in-browser test suite (tests.html) in headless Chromium and exits non-zero if
// any test fails. Used by CI; locally, opening /tests.html does the same.
//
// Needs Playwright: npm install --no-save playwright && npx playwright install chromium
// Usage: node scripts/run-tests.mjs [port]
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.argv[2] ?? 8765);
const url = `http://localhost:${port}/tests.html`;
const TIMEOUT_MS = 10 * 60 * 1000;

const server = spawn('python3', ['serve.py', String(port)], { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] });
let browser;

try {
  await waitForServer(url);
  browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') console.error(`console: ${message.text()}`);
  });

  const started = Date.now();
  // The suite runs while the page loads, so don't wait for the load event: wait for the results.
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.testResults, null, { timeout: TIMEOUT_MS, polling: 1000 });
  const { passed, failed, results } = await page.evaluate(() => window.testResults);

  for (const result of results) {
    console.log(`${result.ok ? '✓' : '✗'} ${result.name} (${Math.round(result.ms)} ms)`);
    for (const note of result.notes ?? []) console.log(`    ${note}`);
    if (!result.ok) console.log(String(result.error).replace(/^/gm, '    '));
  }
  console.log(`\n${passed} passed, ${failed} failed in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  process.exitCode = failed === 0 && passed > 0 ? 0 : 1;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}

async function waitForServer(target) {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(target)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`server did not start at ${target}`);
}
