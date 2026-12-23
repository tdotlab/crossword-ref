// A Node script, so the demo also runs on Windows without a Unix shell.
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { main } from '../bin/crossword-ref.mjs';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

process.stdout.write('Theme request: ' + await fs.readFile('examples/theme-request.txt', 'utf8'));
const puzzle = 'examples/terrible-startup-ideas.json';
process.exitCode = await main(['validate', puzzle])
  || await main(['export', puzzle, '--out', 'artifacts/terrible-startup-ideas.html']);
