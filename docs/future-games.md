# Future games

Games JF wants to add to La Collection. One section per idea. Move an idea to **Done** once
it ships (with its version). The `id` is final once chosen: it keys the saves.

Status: `idea` (just a thought) → `ready` (rules clear enough to brief a coder) → `building` → `done`.

## How to write an idea

```md
### <Working title> — `<id>` · idea
- **Pitch:** one sentence: what the player does.
- **Genre / feel:** e.g. daily puzzle, endless arcade, solitaire, word game.
- **Core rules:** the 3–6 rules that make the game. Win / lose / score.
- **Controls (iPhone):** tap, drag, swipe… one hand, portrait.
- **Save:** what must survive the app being killed (board, score, daily streak…).
- **Daily?** Same puzzle for everyone each day (like Wordy, Calendula)? yes/no.
- **Open questions:** what still needs deciding before it is `ready`.
```

A `ready` idea is the brief: the supervising session hands it to the `game-coder` agent
(see AGENTS.md, "Supervised coding").

## Ideas

<!-- Suggestions to get the list started: delete, rename or keep freely. -->

### Lanternes — `lanterns` · idea
- **Pitch:** tap a lantern to toggle it and its four neighbours; light the whole grid.
- **Genre / feel:** short logic puzzle, numbered levels plus one daily grid.
- **Core rules:** 5×5 grid; a tap flips the cell and its orthogonal neighbours; win when all are lit; score = taps (par shown).
- **Controls (iPhone):** tap.
- **Save:** current level, grid, taps, best per level.
- **Daily?** yes, plus a level ladder.
- **Open questions:** bigger grids later? Undo?

### Sudoku-style — `nine` · idea
- **Pitch:** fill a 9×9 grid so each row, column and box holds 1–9 once.
- **Genre / feel:** calm daily puzzle, three difficulties.
- **Core rules:** generated puzzles with a unique solution; pencil marks; mistakes counter optional.
- **Controls (iPhone):** tap a cell, tap a number pad; long-press for notes.
- **Save:** grid, notes, timer, difficulty, daily completion.
- **Daily?** yes (seeded generator, like Wordy's day index).
- **Open questions:** French name; generator speed on the phone.

### Solitaire — `patience` · idea
- **Pitch:** classic patience card game: build the four foundations from ace to king.
- **Genre / feel:** relaxing card game, endless deals.
- **Core rules:** standard Klondike rules, draw 1 or draw 3.
- **Controls (iPhone):** tap a card to auto-move it; drag for manual moves.
- **Save:** whole deal + move history (for undo), stats (wins, streak).
- **Daily?** optional daily deal.
- **Open questions:** French name; card art (drawn in CSS/SVG, original).

## Done

- Doubles — `doubles` (first game)
- Wordy — `wordy` (v0.3.0)
- Formes — `shapes` (v0.4.0)
- Trios — `trios` (v0.4.0)
- Décuple — `tenfold` (v0.5.0)
- Calendula — `calendula` (v0.6.0)
