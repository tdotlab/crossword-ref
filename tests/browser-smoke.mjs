import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { renderHTML } from '../bin/crossword-ref.mjs';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  process.stderr.write('Browser smoke needs Playwright available to Node. Install Playwright and Chromium, then rerun npm run smoke:browser.\n');
  process.exit(2);
}

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = path.join(projectRoot, 'artifacts', 'terrible-startup-ideas.html');
const puzzlePath = path.join(projectRoot, 'examples', 'terrible-startup-ideas.json');
const puzzle = JSON.parse(await fs.readFile(puzzlePath, 'utf8'));
await fs.access(htmlPath);

const executableCandidates = [
  process.env.CHROMIUM_PATH,
  chromium.executablePath(),
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome'
].filter((value, index, all) => value && all.indexOf(value) === index);

let browser;
const launchFailures = [];
for (const executablePath of executableCandidates) {
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath,
      args: ['--no-sandbox', '--disable-dev-shm-usage']
    });
    break;
  } catch (error) {
    launchFailures.push(executablePath + ': ' + error.message.split('\n')[0]);
  }
}

if (!browser) {
  process.stderr.write('BROWSER_BLOCKED: No working headless Chromium binary was found. Install the Playwright Chromium browser or set CHROMIUM_PATH. Tried: ' + launchFailures.join(' | ') + '\n');
  process.exit(2);
}

let injectedDir;
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const networkRequests = [];
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    if (/^https?:/i.test(request.url())) networkRequests.push(request.url());
  });

  await page.goto(pathToFileURL(htmlPath).href);
  assert.equal(await page.title(), 'Terrible Startup Ideas — Crossword Ref');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'page should fit a narrow viewport without horizontal overflow');
  const gridBox = await page.locator('#grid').boundingBox();
  assert.ok(gridBox && gridBox.width <= 390, 'grid should fit the mobile viewport');

  await page.locator('[data-cell="1,1"]').click();
  await page.keyboard.type('Z');
  await page.locator('#check-button').click();
  assert.equal(await page.locator('[data-cell="1,1"]').getAttribute('aria-invalid'), 'true');
  assert.match(await page.locator('#status').textContent(), /1 letter does not match/);

  const row = (number) => page.locator('[data-cell^="' + number + ',"]').evaluateAll((cells) => cells.map((cell) => cell.value || '.').join(''));
  await page.locator('.clue-button').first().click();
  await page.keyboard.type('LLAST');
  assert.equal(await row(1), 'LLAST');
  assert.doesNotMatch(await page.locator('#status').textContent(), /does not match/, 'an edit should clear the old verdict');
  await page.locator('.clue-button').first().click();
  await page.keyboard.type('LEAST');
  assert.equal(await row(1), 'LEAST', 'typing should replace letters that are already there');
  await page.locator('[data-cell="1,5"]').click();
  await page.keyboard.press('7');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  assert.equal(await row(1), 'LEA..');
  // Phone keyboards change the text without a usable key press.
  const phoneInput = (cell, value) => page.locator('[data-cell="' + cell + '"]').evaluate((input, text) => {
    input.focus();
    input.value = text;
    input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  }, value);
  for (const [typed, expected] of [['LX', 'X'], ['ZX', 'Z'], ['ZZ', 'Z'], ['Z5', 'Z'], ['', '.']]) {
    await phoneInput('1,1', typed);
    assert.equal(await row(1), expected + 'EA..', 'phone text ' + JSON.stringify(typed));
  }
  const zoomBlocked = await page.locator('[data-cell="1,1"]').evaluate((input) =>
    !input.dispatchEvent(new KeyboardEvent('keydown', { key: '-', ctrlKey: true, bubbles: true, cancelable: true })));
  assert.equal(zoomBlocked, false, 'browser shortcuts should keep working');

  await page.reload();
  for (const entry of puzzle.across) {
    for (let offset = 0; offset < entry.answer.length; offset += 1) {
      const row = entry.row;
      const col = entry.col + offset;
      const input = page.locator('[data-cell="' + row + ',' + col + '"]');
      await input.click();
      await page.keyboard.type(entry.answer[offset]);
    }
  }
  assert.equal(await page.locator('#grid').getAttribute('data-complete'), 'true');
  assert.match(await page.locator('#status').textContent(), /Solved\. All 25 cells are correct/);
  assert.deepEqual(networkRequests, []);

  const injected = structuredClone(puzzle);
  injected.theme = '<img src=x onerror=alert(1)>';
  injected.across[0].clue = '<svg onload=alert(1)>';
  injectedDir = await fs.mkdtemp(path.join(os.tmpdir(), 'crossword-ref-html-'));
  const injectedPath = path.join(injectedDir, 'plain-text.html');
  await fs.writeFile(injectedPath, await renderHTML(injected), 'utf8');
  await page.goto(pathToFileURL(injectedPath).href);
  assert.equal(await page.locator('#puzzle-theme').textContent(), injected.theme);
  assert.equal(await page.locator('img, svg').count(), 0, 'theme and clue markup must remain text');
  assert.deepEqual(networkRequests, []);

  process.stdout.write('Browser smoke passed: wrong-letter feedback, typing over letters, phone input, solved state, plain-text rendering, no HTTP(S) requests, 390px viewport.\n');
} finally {
  await browser.close();
  if (injectedDir) await fs.rm(injectedDir, { recursive: true, force: true });
}
