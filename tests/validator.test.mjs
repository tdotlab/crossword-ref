import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { deriveSlots, validatePuzzle } from '../src/validator.mjs';
import { renderHTML } from '../bin/crossword-ref.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixtureDir = path.join(projectRoot, 'fixtures');
const validPath = path.join(projectRoot, 'examples', 'terrible-startup-ideas.json');
const cliPath = path.join(projectRoot, 'bin', 'crossword-ref.mjs');
const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'crossword-ref-tests-'));

async function readJson(file) {
  return JSON.parse(await fs.readFile(file, 'utf8'));
}

function runCli(args) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd: projectRoot,
    encoding: 'utf8'
  });
}

after(async () => {
  await fs.rm(tempRoot, { recursive: true, force: true });
});

test('valid themed seed validates and clue numbers come from the layout', async () => {
  const puzzle = await readJson(validPath);
  const result = validatePuzzle(puzzle);
  const derived = deriveSlots(puzzle.grid);

  assert.equal(result.valid, true, JSON.stringify(result.errors));
  assert.deepEqual(derived.slots.across.map((slot) => slot.number), [1, 6, 7, 8, 9]);
  assert.deepEqual(derived.slots.down.map((slot) => slot.number), [1, 2, 3, 4, 5]);
});

test('crossing fixture names the cell and both conflicting entries', async () => {
  const puzzle = await readJson(path.join(fixtureDir, 'crossing-disagreement.json'));
  const result = validatePuzzle(puzzle);
  const error = result.errors.find((item) => item.code === 'E_CROSSING');

  assert.ok(error, JSON.stringify(result.errors));
  assert.equal(error.location, 'R5C5');
  assert.match(error.message, /Across 9/);
  assert.match(error.message, /Down 5/);
  assert.equal(error.details.cell.label, 'R5C5');
});

test('missing-clue fixture reports E_CLUE_BLANK at the affected entry', async () => {
  const puzzle = await readJson(path.join(fixtureDir, 'missing-clue.json'));
  const result = validatePuzzle(puzzle);
  const error = result.errors.find((item) => item.code === 'E_CLUE_BLANK');

  assert.ok(error, JSON.stringify(result.errors));
  assert.match(error.location, /down 3/i);
});

test('duplicate fixture reports E_DUPLICATE_ANSWER even when crossings also fail', async () => {
  const puzzle = await readJson(path.join(fixtureDir, 'duplicate-answer.json'));
  const result = validatePuzzle(puzzle);

  assert.ok(result.errors.some((item) => item.code === 'E_DUPLICATE_ANSWER'), JSON.stringify(result.errors));
  assert.ok(result.errors.some((item) => item.code === 'E_CROSSING'), 'fixture should also exercise continued diagnostics after the duplicate');
});

test('validator reports missing and extra entries, length, characters, and blank clues', async () => {
  const base = await readJson(validPath);
  const missing = structuredClone(base);
  missing.across.pop();
  assert.ok(validatePuzzle(missing).errors.some((item) => item.code === 'E_ENTRY_MISSING'));

  const extra = structuredClone(base);
  extra.down.push({ row: 5, col: 5, answer: 'AAAAA', clue: 'An extra entry.' });
  assert.ok(validatePuzzle(extra).errors.some((item) => item.code === 'E_ENTRY_EXTRA'));

  const wrongLength = structuredClone(base);
  wrongLength.across[0].answer = 'HEAR';
  assert.ok(validatePuzzle(wrongLength).errors.some((item) => item.code === 'E_ANSWER_LENGTH'));

  const wrongCharacters = structuredClone(base);
  wrongCharacters.down[0].answer = 'HEA#T';
  assert.ok(validatePuzzle(wrongCharacters).errors.some((item) => item.code === 'E_ANSWER_CHARACTERS'));

  const blankClue = structuredClone(base);
  blankClue.across[0].clue = '  ';
  assert.ok(validatePuzzle(blankClue).errors.some((item) => item.code === 'E_CLUE_BLANK'));
});

test('validator rejects wrong dimensions and unsupported masks', async () => {
  const base = await readJson(validPath);

  const wrongSize = structuredClone(base);
  wrongSize.grid.pop();
  assert.ok(validatePuzzle(wrongSize).errors.some((item) => item.code === 'E_GRID_DIMENSIONS'));

  const unsupported = structuredClone(base);
  unsupported.grid[0] = '....#';
  assert.ok(validatePuzzle(unsupported).errors.some((item) => item.code === 'E_LAYOUT_UNSUPPORTED'));
});

test('malformed JSON has a machine-readable diagnostic and nonzero exit', async () => {
  const file = path.join(tempRoot, 'malformed.json');
  await fs.writeFile(file, '{ nope', 'utf8');
  const result = runCli(['validate', file, '--json']);

  assert.notEqual(result.status, 0);
  const payload = JSON.parse(result.stdout);
  assert.ok(payload.errors.some((item) => item.code === 'E_INPUT_JSON'));
});

test('CLI validates, exports deterministically, and refuses invalid input before writing HTML', async () => {
  const validation = runCli(['validate', validPath, '--json']);
  assert.equal(validation.status, 0, validation.stderr);
  assert.equal(JSON.parse(validation.stdout).valid, true);

  const first = path.join(tempRoot, 'first.html');
  const second = path.join(tempRoot, 'second.html');
  const exportOne = runCli(['export', validPath, '--out', first, '--json']);
  const exportTwo = runCli(['export', validPath, '--out', second, '--json']);
  assert.equal(exportOne.status, 0, exportOne.stderr);
  assert.equal(exportTwo.status, 0, exportTwo.stderr);
  assert.equal(await fs.readFile(first, 'utf8'), await fs.readFile(second, 'utf8'));

  const invalidOutput = path.join(tempRoot, 'must-not-exist.html');
  const invalid = runCli(['export', path.join(fixtureDir, 'crossing-disagreement.json'), '--out', invalidOutput, '--json']);
  assert.notEqual(invalid.status, 0);
  assert.ok(JSON.parse(invalid.stdout).errors.some((item) => item.code === 'E_CROSSING'));
  await assert.rejects(fs.access(invalidOutput));
});

test('theme and clue markup is serialized as data, not executable HTML', async () => {
  const puzzle = await readJson(validPath);
  puzzle.theme = '<img src=x onerror=alert(1)>';
  puzzle.across[0].clue = '<svg onload=alert(1)>';
  const result = validatePuzzle(puzzle);
  assert.equal(result.valid, true);

  const html = await renderHTML(puzzle);
  assert.ok(html.includes('\\u003cimg'));
  assert.ok(html.includes('\\u003csvg'));
  assert.equal(html.includes('<img src=x'), false);
  assert.equal(html.includes('<svg onload='), false);
});

test('HTML has no remote asset references or fetch hooks', async () => {
  const puzzle = await readJson(validPath);
  const html = await renderHTML(puzzle);

  assert.doesNotMatch(html, /<script[^>]+src=/i);
  assert.doesNotMatch(html, /<link[^>]+href=/i);
  assert.doesNotMatch(html, /https?:\/\//i);
  assert.doesNotMatch(html, /\bfetch\s*\(/i);
  assert.doesNotMatch(html, /XMLHttpRequest/i);
});

test('CLI started through a link, as npm link does, still checks the puzzle', { skip: process.platform === 'win32' }, async () => {
  const link = path.join(tempRoot, 'crossword-ref');
  await fs.symlink(cliPath, link);
  const run = (file) => spawnSync(process.execPath, [link, 'validate', file], { cwd: projectRoot, encoding: 'utf8' });

  assert.match(run(validPath).stdout, /Valid puzzle/);
  const invalid = run(path.join(fixtureDir, 'crossing-disagreement.json'));
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /E_CROSSING/);
});

test('export refuses to replace the puzzle file it reads', async () => {
  const file = path.join(tempRoot, 'draft.json');
  await fs.copyFile(validPath, file);
  const before = await fs.readFile(file, 'utf8');
  for (const out of [file, path.join(tempRoot, '.', 'x', '..', 'draft.json')]) {
    const result = runCli(['export', file, '--out', out, '--json']);
    assert.equal(result.status, 2);
    assert.equal(JSON.parse(result.stdout).errors[0].code, 'E_USAGE');
  }
  assert.equal(await fs.readFile(file, 'utf8'), before);
});

test('a second puzzle file or an unknown option is refused, not skipped', () => {
  for (const args of [
    ['validate', validPath, path.join(fixtureDir, 'missing-clue.json')],
    ['validate', validPath, '--jsno'],
    ['export', validPath, 'extra.json', '--out', path.join(tempRoot, 'no.html')]
  ]) {
    const result = runCli(args);
    assert.equal(result.status, 2, args.join(' '));
    assert.match(result.stderr, /Unexpected argument/);
  }
});

test('a file that starts with a byte order mark is read', async () => {
  const file = path.join(tempRoot, 'bom.json');
  await fs.writeFile(file, '\uFEFF' + await fs.readFile(validPath, 'utf8'));
  assert.equal(runCli(['validate', file]).status, 0);
});

test('an entry with its own clue number is refused, as FORMAT.md says', async () => {
  const puzzle = await readJson(validPath);
  puzzle.across[1].number = 2;
  const { errors } = validatePuzzle(puzzle);
  assert.deepEqual(errors.map((item) => item.code), ['E_ENTRY_NUMBER']);
  assert.match(errors[0].location, /across 6/);
});

test('the bundled HTML is what the exporter makes today', async () => {
  const bundled = await fs.readFile(path.join(projectRoot, 'artifacts', 'terrible-startup-ideas.html'), 'utf8');
  assert.equal(bundled.replace(/\r\n/g, '\n'), await renderHTML(await readJson(validPath)));
});
