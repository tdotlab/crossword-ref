# Crossword Ref

Crossword Ref gives a tool-using agent a small, repeatable path from a theme request to a playable offline mini crossword. The reusable skill handles theme fit and clue fairness; the CLI checks the grid and refuses invalid exports.

v0 accepts one known-fillable 5×5 pattern: a fully open grid with five 5-letter Across answers and five 5-letter Down answers. The bundled seed is a word square. Across and Down are still authored and checked independently, so a crossing typo is reported at its cell.

## Setup

Requires Node.js 20 or newer. The CLI has no runtime dependencies; no install step is needed.

From this folder:

    node bin/crossword-ref.mjs validate examples/terrible-startup-ideas.json
    node bin/crossword-ref.mjs export examples/terrible-startup-ideas.json --out artifacts/terrible-startup-ideas.html

Or run the theme-request demo:

    npm run demo

That reads the request in examples/theme-request.txt, validates its drafted puzzle, and writes the playable file to artifacts/terrible-startup-ideas.html.

To put the CLI on PATH from this checkout, run npm link. Otherwise call the Node script directly as shown above.

## Commands

    crossword-ref validate <puzzle.json> [--json]
    crossword-ref export <puzzle.json> --out <puzzle.html> [--json]

The JSON mode prints a stable object with valid and errors fields. Each diagnostic has a code, message, and actionable location; crossing errors also identify the cell and both entries. Invalid input returns a nonzero exit code. Export validates before creating directories or writing the destination, and refuses to write over the puzzle file itself. Each run takes one puzzle; extra arguments are an error.

The HTML export is one file: grid, clue text, styles, and player code are embedded. It has no remote assets, network requests, server, telemetry, or runtime dependency. The answer data is present in the file so the check button can work, but the normal view starts blank and never displays the solution.

## Checks

    npm test

For a real browser playthrough on a headless Linux machine, install the optional browser test tool and its browser once:

    npm install --no-save --package-lock=false playwright
    npx playwright install chromium
    npm run demo
    npm run smoke:browser

The browser smoke types a wrong letter and checks the red feedback, types over letters that are already there, sends text the way phone keyboards do, enters the full solution, checks the solved message, checks a 390px viewport, and watches for HTTP(S) requests. Playwright is only used by this optional smoke script; the CLI and exported HTML do not depend on it.

## Project map

- FORMAT.md documents the JSON input and v0 layout.
- skills/crossword-ref/SKILL.md is the portable agent skill.
- bin/crossword-ref.mjs is the CLI and deterministic HTML exporter.
- src/validator.mjs derives clue numbering and checks structure and crossings.
- src/player.js and src/player.css are embedded into exports.
- fixtures contains invalid diagnostic examples.
- examples/terrible-startup-ideas.json is the valid example; artifacts contains its generated HTML.
- data/seed-fill-words.txt lists the bundled seed vocabulary.

The validator checks letters and geometry, not dictionary validity, clue meaning, fairness, or fun. The skill handles those editorial checks. Duplicate answers are diagnosed within each direction; the seed repeats the same five words across the two axes by design.
