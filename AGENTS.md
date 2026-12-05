# Crossword Ref instructions

Keep the CLI deterministic and dependency-free. The validator owns grid mechanics; the skill owns clue quality and theme fit.

## Map

- [README.md](README.md): setup, commands, and project overview.
- [FORMAT.md](FORMAT.md): JSON puzzle format and validation rules.
- [skills/crossword-ref/SKILL.md](skills/crossword-ref/SKILL.md): portable agent workflow.
- [src/validator.mjs](src/validator.mjs): schema and grid validation.
- [bin/crossword-ref.mjs](bin/crossword-ref.mjs): CLI and HTML export.
- [tests](tests): automated checks.
