(function () {
  'use strict';

  const puzzle = JSON.parse(document.getElementById('puzzle-data').textContent);
  const size = puzzle.size;
  const gridElement = document.getElementById('grid');
  const statusElement = document.getElementById('status');
  const activeClueElement = document.getElementById('active-clue');
  const directionButton = document.getElementById('direction-toggle');
  const inputByCell = new Map();
  const letterByInput = new Map();
  const entryByStart = {
    across: new Map(puzzle.across.map((entry) => [entry.row + ',' + entry.col, entry])),
    down: new Map(puzzle.down.map((entry) => [entry.row + ',' + entry.col, entry]))
  };
  const numbers = new Map();
  const slots = { across: [], down: [] };
  const solution = new Map();

  document.getElementById('puzzle-title').textContent = puzzle.title;
  document.getElementById('puzzle-theme').textContent = puzzle.theme;
  document.getElementById('puzzle-difficulty').textContent = (puzzle.difficulty || 'medium').toUpperCase();
  document.title = puzzle.title + ' — Crossword Ref';

  let nextNumber = 1;
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      const startsAcross = col === 0 || puzzle.grid[row][col - 1] === '#';
      const startsDown = row === 0 || puzzle.grid[row - 1][col] === '#';
      if (!startsAcross && !startsDown) continue;

      const number = nextNumber;
      nextNumber += 1;
      numbers.set(row + 1 + ',' + (col + 1), number);

      if (startsAcross) {
        let length = 0;
        while (col + length < size && puzzle.grid[row][col + length] !== '#') length += 1;
        slots.across.push({ direction: 'across', number, row: row + 1, col: col + 1, length });
      }
      if (startsDown) {
        let length = 0;
        while (row + length < size && puzzle.grid[row + length][col] !== '#') length += 1;
        slots.down.push({ direction: 'down', number, row: row + 1, col: col + 1, length });
      }
    }
  }

  for (const direction of ['across', 'down']) {
    for (const slot of slots[direction]) {
      const entry = entryByStart[direction].get(slot.row + ',' + slot.col);
      if (!entry) continue;
      for (let offset = 0; offset < slot.length; offset += 1) {
        const row = slot.row + (direction === 'down' ? offset : 0);
        const col = slot.col + (direction === 'across' ? offset : 0);
        solution.set(row + ',' + col, entry.answer[offset]);
      }
    }
  }

  let selectedDirection = 'across';
  let selectedCell = { row: 1, col: 1 };
  let activeSlot = slots.across[0];

  function key(row, col) {
    return row + ',' + col;
  }

  function slotForCell(direction, row, col) {
    return slots[direction].find((slot) => {
      if (direction === 'across') return slot.row === row && col >= slot.col && col < slot.col + slot.length;
      return slot.col === col && row >= slot.row && row < slot.row + slot.length;
    });
  }

  function inputAt(row, col) {
    return inputByCell.get(key(row, col));
  }

  function setStatus(message, kind) {
    statusElement.textContent = message;
    statusElement.classList.remove('error', 'success');
    if (kind) statusElement.classList.add(kind);
  }

  function entryName(slot) {
    return (slot.direction === 'across' ? 'Across ' : 'Down ') + slot.number;
  }

  function updateHighlights() {
    for (const [cellKey, input] of inputByCell) {
      const parent = input.parentElement;
      parent.classList.remove('active-cell', 'in-entry');
      if (cellKey === key(selectedCell.row, selectedCell.col)) parent.classList.add('active-cell');
      if (activeSlot) {
        const inSlot = activeSlot.direction === 'across'
          ? Number(cellKey.split(',')[0]) === activeSlot.row && Number(cellKey.split(',')[1]) >= activeSlot.col && Number(cellKey.split(',')[1]) < activeSlot.col + activeSlot.length
          : Number(cellKey.split(',')[1]) === activeSlot.col && Number(cellKey.split(',')[0]) >= activeSlot.row && Number(cellKey.split(',')[0]) < activeSlot.row + activeSlot.length;
        if (inSlot) parent.classList.add('in-entry');
      }
    }

    for (const direction of ['across', 'down']) {
      for (const button of document.querySelectorAll('.clue-button[data-direction="' + direction + '"]')) {
        button.classList.toggle('active', activeSlot && direction === activeSlot.direction && Number(button.dataset.number) === activeSlot.number);
      }
    }

    directionButton.textContent = 'Direction: ' + selectedDirection[0].toUpperCase() + selectedDirection.slice(1);
    directionButton.setAttribute('aria-pressed', selectedDirection === 'down' ? 'true' : 'false');
    if (activeSlot) {
      const entry = entryByStart[activeSlot.direction].get(key(activeSlot.row, activeSlot.col));
      activeClueElement.textContent = entryName(activeSlot) + ' — ' + entry.clue;
    }
  }

  function setSelectedCell(row, col, focus) {
    const boundedRow = Math.max(1, Math.min(size, row));
    const boundedCol = Math.max(1, Math.min(size, col));
    selectedCell = { row: boundedRow, col: boundedCol };
    activeSlot = slotForCell(selectedDirection, boundedRow, boundedCol) || slotForCell(selectedDirection === 'across' ? 'down' : 'across', boundedRow, boundedCol);
    if (activeSlot) selectedDirection = activeSlot.direction;
    updateHighlights();
    if (focus) inputAt(boundedRow, boundedCol).focus();
  }

  function chooseSlot(slot, focus) {
    if (!slot) return;
    activeSlot = slot;
    selectedDirection = slot.direction;
    selectedCell = { row: slot.row, col: slot.col };
    updateHighlights();
    if (focus) inputAt(slot.row, slot.col).focus();
  }

  function createClueList(direction, listId) {
    const list = document.getElementById(listId);
    for (const slot of slots[direction]) {
      const entry = entryByStart[direction].get(key(slot.row, slot.col));
      const item = document.createElement('li');
      item.className = 'clue-item';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'clue-button';
      button.dataset.direction = direction;
      button.dataset.number = String(slot.number);
      const number = document.createElement('span');
      number.className = 'clue-number';
      number.textContent = String(slot.number);
      const clue = document.createElement('span');
      clue.className = 'clue-text';
      clue.textContent = entry.clue;
      button.append(number, clue);
      button.addEventListener('click', () => chooseSlot(slot, true));
      item.append(button);
      list.append(item);
    }
  }

  for (let row = 1; row <= size; row += 1) {
    const rowElement = document.createElement('div');
    rowElement.className = 'grid-row';
    rowElement.setAttribute('role', 'row');
    for (let col = 1; col <= size; col += 1) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.setAttribute('role', 'gridcell');

      const number = numbers.get(key(row, col));
      if (number !== undefined) {
        const numberElement = document.createElement('span');
        numberElement.className = 'cell-number';
        numberElement.setAttribute('aria-hidden', 'true');
        numberElement.textContent = String(number);
        cell.append(numberElement);
      }

      const input = document.createElement('input');
      input.className = 'cell-input';
      input.type = 'text';
      input.autocomplete = 'off';
      input.autocapitalize = 'characters';
      input.spellcheck = false;
      input.inputMode = 'text';
      input.dataset.cell = key(row, col);
      input.setAttribute('aria-label', 'Row ' + row + ', column ' + col);
      input.addEventListener('focus', () => {
        selectedCell = { row, col };
        activeSlot = slotForCell(selectedDirection, row, col) || slotForCell(selectedDirection === 'across' ? 'down' : 'across', row, col);
        if (activeSlot) selectedDirection = activeSlot.direction;
        updateHighlights();
      });
      input.addEventListener('input', () => {
        const previous = letterByInput.get(input) || '';
        const letters = input.value.toUpperCase().replace(/[^A-Z]/g, '');
        if (input.value.length > 1 && letters === previous) {
          input.value = previous;
          return;
        }
        // The cell already holding a letter now holds two; keep the one just typed.
        const typed = (letters.length > 1 ? letters.replace(previous, '') : letters).slice(0, 1);
        setLetter(input, typed);
        if (!typed) return;
        if (activeSlot) {
          const nextRow = row + (activeSlot.direction === 'down' ? 1 : 0);
          const nextCol = col + (activeSlot.direction === 'across' ? 1 : 0);
          const within = activeSlot.direction === 'across'
            ? nextCol < activeSlot.col + activeSlot.length
            : nextRow < activeSlot.row + activeSlot.length;
          if (within) setSelectedCell(nextRow, nextCol, true);
        }
      });
      input.addEventListener('keydown', handleKeyDown);
      cell.append(input);
      rowElement.append(cell);
      inputByCell.set(key(row, col), input);
    }
    gridElement.append(rowElement);
  }

  createClueList('across', 'across-clues');
  createClueList('down', 'down-clues');
  updateHighlights();

  function isSolved() {
    for (const [cellKey, letter] of solution) {
      const input = inputByCell.get(cellKey);
      if (!input || input.value !== letter) return false;
    }
    return inputByCell.size === solution.size;
  }

  function setLetter(input, letter) {
    input.value = letter;
    letterByInput.set(input, letter);
    input.classList.remove('wrong', 'correct');
    input.removeAttribute('aria-invalid');
    updateStatusForProgress();
  }

  function updateStatusForProgress() {
    if (isSolved()) {
      gridElement.dataset.complete = 'true';
      setStatus('Solved. All ' + solution.size + ' cells are correct.', 'success');
    } else if (gridElement.dataset.complete) {
      delete gridElement.dataset.complete;
      setStatus('Keep going. The puzzle is not complete yet.', null);
    } else if (statusElement.classList.contains('error')) {
      setStatus('Changed since the last check.', null);
    }
  }

  function moveTo(row, col, direction) {
    if (row < 1 || row > size || col < 1 || col > size) return;
    selectedDirection = direction;
    setSelectedCell(row, col, true);
  }

  function handleKeyDown(event) {
    // Leave browser shortcuts such as zoom and back alone.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const input = event.currentTarget;
    const row = Number(input.dataset.cell.split(',')[0]);
    const col = Number(input.dataset.cell.split(',')[1]);

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      moveTo(row, col - 1, 'across');
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      moveTo(row, col + 1, 'across');
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveTo(row - 1, col, 'down');
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveTo(row + 1, col, 'down');
    } else if (event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      selectedDirection = selectedDirection === 'across' ? 'down' : 'across';
      activeSlot = slotForCell(selectedDirection, row, col);
      updateHighlights();
    } else if (event.key === 'Backspace') {
      event.preventDefault();
      if (input.value) {
        setLetter(input, '');
      } else if (activeSlot) {
        const previousRow = row - (activeSlot.direction === 'down' ? 1 : 0);
        const previousCol = col - (activeSlot.direction === 'across' ? 1 : 0);
        const at = inputAt(previousRow, previousCol);
        if (at) {
          setSelectedCell(previousRow, previousCol, true);
          setLetter(at, '');
        }
      }
    } else if (event.key.length === 1 && !/^[a-zA-Z]$/.test(event.key)) {
      event.preventDefault();
    }
  }

  directionButton.addEventListener('click', () => {
    selectedDirection = selectedDirection === 'across' ? 'down' : 'across';
    activeSlot = slotForCell(selectedDirection, selectedCell.row, selectedCell.col);
    updateHighlights();
    inputAt(selectedCell.row, selectedCell.col).focus();
  });

  document.getElementById('check-button').addEventListener('click', () => {
    let wrong = 0;
    let blank = 0;
    for (const [cellKey, input] of inputByCell) {
      const answer = solution.get(cellKey);
      input.classList.remove('wrong', 'correct');
      if (!input.value) {
        blank += 1;
        input.removeAttribute('aria-invalid');
      } else if (input.value !== answer) {
        wrong += 1;
        input.classList.add('wrong');
        input.setAttribute('aria-invalid', 'true');
      } else {
        input.classList.add('correct');
        input.setAttribute('aria-invalid', 'false');
      }
    }

    if (wrong === 0 && blank === 0) {
      gridElement.dataset.complete = 'true';
      setStatus('Solved. All ' + solution.size + ' cells are correct.', 'success');
    } else if (wrong > 0) {
      setStatus(wrong + ' ' + (wrong === 1 ? 'letter does' : 'letters do') + ' not match yet.' + (blank ? ' ' + blank + ' cells are still blank.' : ''), 'error');
    } else {
      setStatus('No wrong letters so far. ' + blank + ' cells are still blank.', null);
    }
  });
})();
