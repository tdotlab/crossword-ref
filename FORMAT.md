# Puzzle format

Input is UTF-8 JSON. A puzzle has metadata, a 5×5 grid mask, and two independent entry arrays. Each entry identifies only its starting row and column; clue numbers are derived from the layout in standard row-major crossword order.

Example shape:

    {
      "title": "Terrible Startup Ideas",
      "theme": "Five pitches that belong in the notebook, not the app store",
      "difficulty": "easy",
      "size": 5,
      "grid": [".....", ".....", ".....", ".....", "....."],
      "across": [
        { "row": 1, "col": 1, "answer": "LEAST", "clue": "Smallest amount of support in the founder's free tier." }
      ],
      "down": [
        { "row": 1, "col": 1, "answer": "LEAST", "clue": "Smallest in amount or degree." }
      ]
    }

The example is abbreviated. A complete valid input has five Across entries starting at row 1 through row 5, column 1, and five Down entries starting at row 1, columns 1 through 5. See examples/terrible-startup-ideas.json for the full draft.

## Fields

- title: non-blank plain text.
- theme: non-blank plain text.
- difficulty: optional easy, medium, or hard.
- size: exactly 5.
- grid: exactly five strings of five characters. A dot is an open cell; a hash is a block. v0 supports only five rows of five dots.
- across and down: separate arrays of entries.
- row and col: 1-based coordinates of the first cell of an answer.
- answer: uppercase A–Z only; no spaces, rebuses, or multi-letter cells.
- clue: non-blank plain text.

For the supported mask, every cell must have one Across and one Down letter. The clue number at each start cell is computed from the layout; entry objects do not accept a number field. The sample's Across numbers are 1, 6, 7, 8, and 9; its Down numbers are 1, 2, 3, 4, and 5.

The Across and Down arrays remain independent even though they describe one fill. The validator reports every crossing disagreement with the cell and the two entries. Duplicate detection is per direction: an answer may coincide across the two directions, but repeating it twice in Across or twice in Down is an error.

## Main diagnostics

- E_INPUT_JSON / E_INPUT_READ: input cannot be read or parsed.
- E_GRID_DIMENSIONS / E_GRID_CHARACTERS: grid size or mask characters are malformed.
- E_LAYOUT_UNSUPPORTED: the grid is not the supported fully open pattern.
- E_ENTRY_MISSING / E_ENTRY_EXTRA: a required start is absent or an entry has no slot.
- E_ENTRY_NUMBER: an entry carries its own clue number.
- E_ANSWER_LENGTH / E_ANSWER_CHARACTERS: answer length or alphabet is wrong.
- E_CLUE_BLANK: clue text is missing or whitespace.
- E_DUPLICATE_ANSWER: an answer repeats in the same direction.
- E_CROSSING: Across and Down disagree at a cell.

The validator intentionally does not decide whether a string is a real word or whether a clue is fair. Those are review steps in the skill.
