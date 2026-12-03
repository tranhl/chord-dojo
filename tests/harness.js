/** A tiny in-browser test runner: no build step, no dependencies. */

const tests = [];
let notes = [];

export function test(name, fn) {
  tests.push({ name, fn });
}

export function assert(condition, message = 'Assertion failed') {
  if (!condition) throw new Error(message);
}

export function assertEqual(actual, expected, message = '') {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${message ? `${message}: ` : ''}expected ${e}, got ${a}`);
}

/** Attach an informational line to the current test's output. */
export function note(text) {
  notes.push(text);
}

const escape = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

export async function runAll(output) {
  const results = [];
  for (const { name, fn } of tests) {
    notes = [];
    const started = performance.now();
    try {
      await fn();
      results.push({ name, ok: true, notes, ms: performance.now() - started });
    } catch (err) {
      results.push({ name, ok: false, error: err.message, notes, ms: performance.now() - started });
    }
  }
  const failed = results.filter((r) => !r.ok);
  output.innerHTML =
    `<p class="${failed.length ? 'fail' : 'pass'}"><strong>${results.length - failed.length}/${results.length} passed</strong></p>` +
    results
      .map(
        (r) =>
          `<div class="test"><span class="${r.ok ? 'pass' : 'fail'}">${r.ok ? '✓' : '✗'}</span> ${escape(r.name)} <span class="ms">${r.ms.toFixed(0)} ms</span>` +
          (r.error ? `<pre class="fail">${escape(r.error)}</pre>` : '') +
          r.notes.map((n) => `<pre class="note">${escape(n)}</pre>`).join('') +
          '</div>',
      )
      .join('');
  window.testResults = { passed: results.length - failed.length, failed: failed.length, results };
  return window.testResults;
}
