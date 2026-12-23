#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validatePuzzle } from '../src/validator.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

function usage() {
  return [
    'Crossword Ref — validate mini crossword drafts and export offline HTML.',
    '',
    'Usage:',
    '  crossword-ref validate <puzzle.json> [--json]',
    '  crossword-ref export <puzzle.json> --out <puzzle.html> [--json]',
    '',
    'Run with Node directly:',
    '  node bin/crossword-ref.mjs validate examples/terrible-startup-ideas.json',
    '  node bin/crossword-ref.mjs export examples/terrible-startup-ideas.json --out artifacts/puzzle.html'
  ].join('\n');
}

function cliError(code, message, location) {
  const error = { code, message };
  if (location !== undefined) error.location = location;
  return error;
}

function emitErrors(errors, jsonMode) {
  if (jsonMode) {
    process.stdout.write(JSON.stringify({ valid: false, errors }, null, 2) + '\n');
    return;
  }
  for (const error of errors) {
    const location = error.location === undefined ? '' : ' [' + (typeof error.location === 'string' ? error.location : JSON.stringify(error.location)) + ']';
    process.stderr.write(error.code + location + ': ' + error.message + '\n');
  }
}

function htmlSafeJson(value) {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (character) => {
    const replacements = { '<': '\\u003c', '>': '\\u003e', '&': '\\u0026', '\u2028': '\\u2028', '\u2029': '\\u2029' };
    return replacements[character];
  });
}

async function readSource(name) {
  // Git may check files out with Windows line endings; the export must not depend on that.
  return (await fs.readFile(path.join(here, '..', 'src', name), 'utf8')).replace(/\r\n/g, '\n');
}

export async function renderHTML(puzzle) {
  const css = await readSource('player.css');
  const player = await readSource('player.js');
  const html = [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; connect-src \'none\'; img-src data:">',
    '<title>Crossword Ref</title>',
    '<style>',
    css.trimEnd(),
    '</style>',
    '</head>',
    '<body>',
    '<main class="shell">',
    '  <header class="masthead">',
    '    <p class="eyebrow">CROSSWORD REF <span aria-hidden="true">/</span> MINI <span id="puzzle-difficulty" class="difficulty-tag"></span></p>',
    '    <h1 id="puzzle-title"></h1>',
    '    <p id="puzzle-theme" class="theme"></p>',
    '  </header>',
    '  <section class="play-layout" aria-label="Crossword puzzle">',
    '    <div class="board-column">',
    '      <div id="grid" class="grid" role="grid" aria-label="Crossword grid"></div>',
    '      <div class="controls">',
    '        <button id="direction-toggle" class="secondary-button" type="button" aria-pressed="false">Direction: Across</button>',
    '        <button id="check-button" class="primary-button" type="button">Check puzzle</button>',
    '      </div>',
    '      <p id="active-clue" class="active-clue" aria-live="polite"></p>',
    '      <p id="status" class="status" role="status" aria-live="polite">Choose a cell or a clue to begin.</p>',
    '      <p class="key-hint">Type a letter to move. Arrow keys move around; Space switches direction.</p>',
    '    </div>',
    '    <div class="clue-columns">',
    '      <section aria-labelledby="across-heading">',
    '        <h2 id="across-heading">Across</h2>',
    '        <ol id="across-clues" class="clue-list"></ol>',
    '      </section>',
    '      <section aria-labelledby="down-heading">',
    '        <h2 id="down-heading">Down</h2>',
    '        <ol id="down-clues" class="clue-list"></ol>',
    '      </section>',
    '    </div>',
    '  </section>',
    '  <footer>Made with Crossword Ref. Works offline; your entries stay in this browser tab.</footer>',
    '</main>',
    '<script id="puzzle-data" type="application/json">' + htmlSafeJson(puzzle) + '</script>',
    '<script>',
    player.trimEnd(),
    '</script>',
    '</body>',
    '</html>',
    ''
  ];
  return html.join('\n');
}

async function readPuzzle(inputPath) {
  let raw;
  try {
    raw = await fs.readFile(inputPath, 'utf8');
  } catch (error) {
    return {
      puzzle: null,
      errors: [cliError('E_INPUT_READ', 'Could not read input file: ' + error.message, inputPath)]
    };
  }

  try {
    // Windows editors and PowerShell often start a file with a byte order mark.
    return { puzzle: JSON.parse(raw.replace(/^\uFEFF/, '')), errors: [] };
  } catch (error) {
    return {
      puzzle: null,
      errors: [cliError('E_INPUT_JSON', 'Input is not valid JSON: ' + error.message, inputPath)]
    };
  }
}

async function isSameFile(first, second) {
  try {
    return await fs.realpath(first) === await fs.realpath(second);
  } catch {
    return false; // The output does not exist yet.
  }
}

async function writeAtomically(outputPath, contents) {
  const absolute = path.resolve(outputPath);
  await fs.mkdir(path.dirname(absolute), { recursive: true });
  const temporary = absolute + '.tmp-' + process.pid;
  try {
    await fs.writeFile(temporary, contents, 'utf8');
    await fs.rename(temporary, absolute);
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
  return absolute;
}

export async function main(argv = process.argv.slice(2)) {
  const jsonMode = argv.includes('--json');
  const args = argv.filter((arg) => arg !== '--json');
  const command = args[0];

  if (command === '--help' || command === '-h' || command === undefined) {
    process.stdout.write(usage() + '\n');
    return command ? 0 : 2;
  }

  if (command !== 'validate' && command !== 'export') {
    emitErrors([cliError('E_USAGE', 'Unknown command: ' + command + '\n' + usage())], jsonMode);
    return 2;
  }

  const inputPath = args[1];
  if (!inputPath || inputPath.startsWith('--')) {
    emitErrors([cliError('E_USAGE', 'Provide a puzzle JSON file.\n' + usage())], jsonMode);
    return 2;
  }

  let outputPath;
  const rest = args.slice(2);
  if (command === 'export') {
    const outputIndex = rest.indexOf('--out');
    if (outputIndex >= 0) [, outputPath] = rest.splice(outputIndex, 2);
    if (!outputPath || outputPath.startsWith('--')) {
      emitErrors([cliError('E_USAGE', 'Export requires --out <puzzle.html>.\n' + usage())], jsonMode);
      return 2;
    }
  }
  if (rest.length > 0) {
    // A second file would otherwise look checked although it was never opened.
    emitErrors([cliError('E_USAGE', 'Unexpected argument: ' + rest[0] + '. Give one puzzle file at a time.\n' + usage())], jsonMode);
    return 2;
  }
  if (outputPath && await isSameFile(inputPath, outputPath)) {
    emitErrors([cliError('E_USAGE', '--out is the puzzle file itself; exporting would replace it.', outputPath)], jsonMode);
    return 2;
  }

  const loaded = await readPuzzle(inputPath);
  if (loaded.errors.length > 0) {
    emitErrors(loaded.errors, jsonMode);
    return 1;
  }

  const validation = validatePuzzle(loaded.puzzle);
  if (!validation.valid) {
    emitErrors(validation.errors, jsonMode);
    return 1;
  }

  if (command === 'validate') {
    if (jsonMode) {
      process.stdout.write(JSON.stringify({ valid: true, errors: [] }, null, 2) + '\n');
    } else {
      process.stdout.write('Valid puzzle: 10 entries cover all 25 cells.\n');
    }
    return 0;
  }

  try {
    const html = await renderHTML(loaded.puzzle);
    const absoluteOutput = await writeAtomically(outputPath, html);
    if (jsonMode) {
      process.stdout.write(JSON.stringify({ valid: true, output: absoluteOutput, bytes: Buffer.byteLength(html), errors: [] }, null, 2) + '\n');
    } else {
      process.stdout.write('Exported playable puzzle to ' + absoluteOutput + '\n');
    }
    return 0;
  } catch (error) {
    emitErrors([cliError('E_EXPORT_WRITE', 'Could not write HTML export: ' + error.message, outputPath)], jsonMode);
    return 1;
  }
}

function isRunDirectly() {
  // `npm link` starts this file through a symlink, while import.meta.url names the real file.
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
}

if (isRunDirectly()) {
  main().then((code) => {
    process.exitCode = code;
  }).catch((error) => {
    process.stderr.write('E_INTERNAL: ' + error.message + '\n');
    process.exitCode = 1;
  });
}
