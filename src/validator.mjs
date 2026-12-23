export const SUPPORTED_SIZE = 5;
export const SUPPORTED_GRID = Object.freeze(['.....', '.....', '.....', '.....', '.....']);

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const coordKey = (row, col) => row + ',' + col;
const coordLabel = (row, col) => 'R' + row + 'C' + col;

function diagnostic(code, message, location, details) {
  const result = { code, message };
  if (location !== undefined) result.location = location;
  if (details !== undefined) result.details = details;
  return result;
}

export function deriveSlots(grid) {
  const slots = { across: [], down: [] };
  const numbers = new Map();
  let nextNumber = 1;

  for (let row = 0; row < grid.length; row += 1) {
    for (let col = 0; col < grid[row].length; col += 1) {
      if (grid[row][col] === '#') continue;

      const startsAcross = col === 0 || grid[row][col - 1] === '#';
      const startsDown = row === 0 || grid[row - 1][col] === '#';
      if (!startsAcross && !startsDown) continue;

      const number = nextNumber;
      nextNumber += 1;
      numbers.set(coordKey(row + 1, col + 1), number);

      if (startsAcross) {
        let length = 0;
        while (col + length < grid[row].length && grid[row][col + length] !== '#') length += 1;
        slots.across.push({ direction: 'across', number, row: row + 1, col: col + 1, length });
      }

      if (startsDown) {
        let length = 0;
        while (row + length < grid.length && grid[row + length][col] !== '#') length += 1;
        slots.down.push({ direction: 'down', number, row: row + 1, col: col + 1, length });
      }
    }
  }

  return { slots, numbers };
}

function validateGrid(puzzle, errors) {
  if (!Array.isArray(puzzle.grid)) {
    errors.push(diagnostic('E_GRID_SHAPE', 'grid must be an array of five row strings.', 'grid'));
    return null;
  }

  if (puzzle.size !== SUPPORTED_SIZE || puzzle.grid.length !== SUPPORTED_SIZE || puzzle.grid.some((row) => typeof row !== 'string' || row.length !== SUPPORTED_SIZE)) {
    errors.push(diagnostic('E_GRID_DIMENSIONS', 'v0 requires size 5 and exactly five grid rows of five characters each.', 'grid', {
      expected: 'size 5; five rows; five characters per row',
      actualSize: puzzle.size,
      actualRows: puzzle.grid.length,
      rowLengths: puzzle.grid.map((row) => typeof row === 'string' ? row.length : null)
    }));
    return null;
  }

  if (puzzle.grid.some((row) => /[^.#]/.test(row))) {
    errors.push(diagnostic('E_GRID_CHARACTERS', 'grid rows may contain only . for open cells and # for blocks.', 'grid'));
    return null;
  }

  if (puzzle.grid.some((row, index) => row !== SUPPORTED_GRID[index])) {
    errors.push(diagnostic('E_LAYOUT_UNSUPPORTED', 'v0 supports one fillable layout: a fully open 5×5 grid with five 5-letter Across and five 5-letter Down entries.', 'grid', {
      supportedGrid: SUPPORTED_GRID
    }));
    return null;
  }

  return deriveSlots(puzzle.grid);
}

function entryLocation(direction, slot) {
  if (!slot) return direction;
  return direction + ' ' + slot.number + ' (' + coordLabel(slot.row, slot.col) + ')';
}

function validateDirection(direction, entries, slots, errors) {
  if (!Array.isArray(entries)) {
    const code = entries === undefined ? 'E_ENTRIES_MISSING' : 'E_ENTRIES_SHAPE';
    const message = entries === undefined
      ? direction + ' entries are required.'
      : direction + ' entries must be an array.';
    errors.push(diagnostic(code, message, direction));
    return { byStart: new Map(), accepted: [] };
  }

  const slotByStart = new Map(slots.map((slot) => [coordKey(slot.row, slot.col), slot]));
  const byStart = new Map();
  const accepted = [];
  const seenAnswers = new Map();

  for (const [index, entry] of entries.entries()) {
    if (!isObject(entry)) {
      errors.push(diagnostic('E_ENTRY_SHAPE', direction + ' entry ' + (index + 1) + ' must be an object.', direction + '[' + index + ']'));
      continue;
    }

    const hasCoords = Number.isInteger(entry.row) && Number.isInteger(entry.col);
    const key = hasCoords ? coordKey(entry.row, entry.col) : '';
    const slot = slotByStart.get(key);

    if (!hasCoords || !slot) {
      errors.push(diagnostic('E_ENTRY_EXTRA', direction + ' entry ' + (index + 1) + ' starts at ' + (hasCoords ? coordLabel(entry.row, entry.col) : 'an invalid coordinate') + ', where no ' + direction + ' answer begins.', direction + '[' + index + ']', {
        row: entry.row ?? null,
        col: entry.col ?? null
      }));
    } else if (byStart.has(key)) {
      errors.push(diagnostic('E_ENTRY_EXTRA', 'More than one ' + direction + ' entry starts at ' + coordLabel(entry.row, entry.col) + '.', entryLocation(direction, slot)));
    } else {
      byStart.set(key, { entry, slot, index });
      accepted.push({ entry, slot, index });
    }

    const location = entryLocation(direction, slot);
    if (entry.number !== undefined) {
      errors.push(diagnostic('E_ENTRY_NUMBER', 'Remove number from this ' + direction + ' entry; clue numbers come from the layout.', location));
    }
    if (typeof entry.answer !== 'string' || entry.answer.length === 0) {
      errors.push(diagnostic('E_ANSWER_MISSING', direction + ' answer must be a non-empty string.', location));
    } else {
      if (!/^[A-Z]+$/.test(entry.answer)) {
        errors.push(diagnostic('E_ANSWER_CHARACTERS', 'Answer must use uppercase A–Z only; got ' + JSON.stringify(entry.answer) + '.', location));
      }
      if (slot && entry.answer.length !== slot.length) {
        errors.push(diagnostic('E_ANSWER_LENGTH', direction + ' ' + slot.number + ' needs ' + slot.length + ' letters but has ' + entry.answer.length + '.', location, {
          expected: slot.length,
          actual: entry.answer.length
        }));
      }
      if (/^[A-Z]+$/.test(entry.answer)) {
        const first = seenAnswers.get(entry.answer);
        if (first) {
          errors.push(diagnostic('E_DUPLICATE_ANSWER', 'Duplicate ' + direction + ' answer ' + entry.answer + '; it already appears at ' + first.location + '.', location, {
            answer: entry.answer,
            first: first.location
          }));
        } else {
          seenAnswers.set(entry.answer, { location });
        }
      }
    }

    if (typeof entry.clue !== 'string' || entry.clue.trim().length === 0) {
      errors.push(diagnostic('E_CLUE_BLANK', direction + ' clue text must not be blank.', location));
    }
  }

  for (const slot of slots) {
    if (!byStart.has(coordKey(slot.row, slot.col))) {
      errors.push(diagnostic('E_ENTRY_MISSING', 'Missing ' + direction + ' ' + slot.number + ' starting at ' + coordLabel(slot.row, slot.col) + '.', entryLocation(direction, slot), {
        row: slot.row,
        col: slot.col,
        number: slot.number
      }));
    }
  }

  return { byStart, accepted };
}

function validateCrossings(across, down, errors) {
  const acrossCells = new Map();
  const downCells = new Map();

  for (const item of across.accepted) {
    const { entry, slot } = item;
    if (typeof entry.answer !== 'string' || !/^[A-Z]+$/.test(entry.answer) || entry.answer.length !== slot.length) continue;
    for (let offset = 0; offset < slot.length; offset += 1) {
      acrossCells.set(coordKey(slot.row, slot.col + offset), { letter: entry.answer[offset], slot });
    }
  }

  for (const item of down.accepted) {
    const { entry, slot } = item;
    if (typeof entry.answer !== 'string' || !/^[A-Z]+$/.test(entry.answer) || entry.answer.length !== slot.length) continue;
    for (let offset = 0; offset < slot.length; offset += 1) {
      downCells.set(coordKey(slot.row + offset, slot.col), { letter: entry.answer[offset], slot });
    }
  }

  for (const [key, acrossCell] of acrossCells) {
    const downCell = downCells.get(key);
    if (!downCell || acrossCell.letter === downCell.letter) continue;

    const [row, col] = key.split(',').map(Number);
    const cell = coordLabel(row, col);
    const acrossName = 'Across ' + acrossCell.slot.number + ' (' + coordLabel(acrossCell.slot.row, acrossCell.slot.col) + ')';
    const downName = 'Down ' + downCell.slot.number + ' (' + coordLabel(downCell.slot.row, downCell.slot.col) + ')';
    errors.push(diagnostic('E_CROSSING', 'Crossing mismatch at ' + cell + ': ' + acrossName + ' has ' + acrossCell.letter + ', while ' + downName + ' has ' + downCell.letter + '.', cell, {
      cell: { row, col, label: cell },
      across: { number: acrossCell.slot.number, start: coordLabel(acrossCell.slot.row, acrossCell.slot.col), letter: acrossCell.letter },
      down: { number: downCell.slot.number, start: coordLabel(downCell.slot.row, downCell.slot.col), letter: downCell.letter }
    }));
  }
}

export function validatePuzzle(puzzle) {
  const errors = [];

  if (!isObject(puzzle)) {
    return { valid: false, errors: [diagnostic('E_SCHEMA', 'Puzzle input must be a JSON object.', '$')] };
  }

  if (typeof puzzle.title !== 'string' || puzzle.title.trim().length === 0) {
    errors.push(diagnostic('E_TITLE_BLANK', 'title must be a non-blank string.', 'title'));
  }
  if (typeof puzzle.theme !== 'string' || puzzle.theme.trim().length === 0) {
    errors.push(diagnostic('E_THEME_BLANK', 'theme must be a non-blank string.', 'theme'));
  }
  if (puzzle.difficulty !== undefined && !['easy', 'medium', 'hard'].includes(puzzle.difficulty)) {
    errors.push(diagnostic('E_DIFFICULTY', 'difficulty must be easy, medium, or hard when provided.', 'difficulty'));
  }

  const gridInfo = validateGrid(puzzle, errors);
  if (!gridInfo) return { valid: false, errors };

  const across = validateDirection('across', puzzle.across, gridInfo.slots.across, errors);
  const down = validateDirection('down', puzzle.down, gridInfo.slots.down, errors);
  validateCrossings(across, down, errors);

  return { valid: errors.length === 0, errors };
}

export function buildSolution(puzzle) {
  const solution = Array.from({ length: SUPPORTED_SIZE }, () => Array(SUPPORTED_SIZE).fill(''));

  for (const entry of puzzle.across) {
    for (let offset = 0; offset < entry.answer.length; offset += 1) {
      solution[entry.row - 1][entry.col - 1 + offset] = entry.answer[offset];
    }
  }

  return solution;
}
