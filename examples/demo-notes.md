# Demo run

Request: “Make me a 5×5 mini crossword about terrible startup ideas. Easy difficulty.”

Skill decisions: v0 has one all-open, fillable 5×5 pattern. I used the bundled word square LEAST / EARTH / ARMOR / STONE / THREE. The Across clues use startup contexts for LEAST, EARTH, ARMOR, and THREE, with STONE as a straight definition; the Down clues are direct definitions. I checked that each clue names the answer cleanly and kept the tone at easy difficulty. Across and Down are stored separately and checked at every cell. This is intentionally a word-square mini rather than a themed phrase fill; the format has no blocks or multi-letter cells.

Run the demo with:

    npm run demo

The workflow validates the authored draft and then writes artifacts/terrible-startup-ideas.html. The browser smoke test plays the exported file rather than treating its existence as proof.
