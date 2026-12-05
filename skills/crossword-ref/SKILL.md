---
name: crossword-ref
description: Draft fair, playful 5×5 mini crosswords from a theme, validate their fill with Crossword Ref, and export one offline playable HTML file.
---

# Crossword Ref

Use this skill when a user asks for a small mini crossword. The puzzle needs two kinds of judgment: choose a fun, fair fill and clues; then prove the letters fit. You own the first. The CLI owns the second.

## Requirements

- v0 supports only the fully open 5×5 grid: five Across answers and five Down answers, each exactly five letters. Every cell belongs to both directions.
- Use uppercase A–Z. No rebuses, spaces in answers, or multi-letter cells.
- Keep Across and Down entries as separate lists. Do not copy one list into the other without checking every crossing.
- A passing validator proves the geometry, not that the words are real or the clues are good.
- If the theme does not fit, keep a couple of strong theme entries or clues and use natural fill for the rest. Do not strain all ten clues to mention the theme.
- Before handoff, check each clue against its answer: does it mean the answer, is it fair for the requested difficulty, and does it give away more than intended? Reject obscure or awkward fill unless the clue makes it fair.

## Input format

Use a UTF-8 JSON file. Coordinates are 1-based start cells. Do not supply clue numbers; the CLI derives them from the grid.

    {
      "title": "Puzzle title",
      "theme": "Theme in plain text",
      "difficulty": "easy",
      "size": 5,
      "grid": [".....", ".....", ".....", ".....", "....."],
      "across": [
        { "row": 1, "col": 1, "answer": "LEAST", "clue": "Smallest in amount or degree." },
        { "row": 2, "col": 1, "answer": "EARTH", "clue": "Third planet from the Sun." }
      ],
      "down": [
        { "row": 1, "col": 1, "answer": "LEAST", "clue": "Smallest in amount or degree." },
        { "row": 1, "col": 2, "answer": "EARTH", "clue": "Planet the pitch deck says this reusable-bottle app will save." }
      ]
    }

This is a schema illustration, not a complete puzzle: include all five starts in each direction. For a complete working draft, see examples/terrible-startup-ideas.json in the project checkout. The full field rules and error codes are in FORMAT.md.

## Workflow

1. Infer the theme, audience, and difficulty from the request. If difficulty is omitted, use medium. Keep the title short and the theme line plain.
2. Draft five Across answers and five Down answers for the supported grid. Use a compact word bank or a known seed fill when it helps. Choose ordinary words first; pick only a few theme answers or themed clues when that produces better fill.
3. Write clues independently for each entry. Check that each clue points to the answer's actual meaning, is fair at the requested level, and does not accidentally reveal a crossing answer. Avoid strained puns that require guessing the constructor's intent.
4. Save the draft as JSON. Run validation:

       node bin/crossword-ref.mjs validate path/to/puzzle.json
       node bin/crossword-ref.mjs validate path/to/puzzle.json --json

   Read the reported code and location. For E_CROSSING, use the named cell and both entries to fix the fill. Fix every error and validate again.
5. Do the editorial pass the CLI cannot do. Read each clue beside its answer. Check definitions, ambiguity, answer giveaways, tone, spelling, and difficulty. Ask whether a few themed moments make a better puzzle than forcing the theme into every slot.
6. Only after validation and the editorial pass, export:

       node bin/crossword-ref.mjs export path/to/puzzle.json --out path/to/puzzle.html

   A failed export means the input is still invalid. Do not hand off an older HTML file as if it came from the current draft.
7. Give the user the single HTML file and state the theme and difficulty. The file opens locally and plays offline.

## CLI behavior

- validate checks JSON shape, dimensions, the supported mask, required and extra entries, answer lengths, A–Z characters, blank clues, duplicate answers within a direction, and crossing letters.
- export runs the same validation first. It never writes HTML for invalid input.
- Add --json for machine-readable diagnostics. Invalid input exits nonzero.
- The exported file embeds all styles, clues, player code, and solution data. It starts with an empty grid; the solution is not shown during play.
- Normal commands need Node.js 20 or newer and no package install:

      node bin/crossword-ref.mjs validate puzzle.json
      node bin/crossword-ref.mjs export puzzle.json --out puzzle.html

## Scope

The current seed is a word square, so the five answer words also occur in the opposite direction. The validator permits that cross-direction overlap and catches duplicates within either list. A future fill should avoid accidental repeats where possible, but don't treat the repeated seed as a template for every theme. If the requested theme cannot fit this fixed layout naturally, use a few theme clues or tell the user the grid's limits before forcing bad fill.
