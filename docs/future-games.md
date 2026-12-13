# Future games and app to-dos

Games JF wants to add to La Collection, then improvements to the app itself ("App to-dos",
below the game ideas). One section per idea. Move an idea to **Done** once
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

## App to-dos

Work on the app itself (menu, shell, kit), not a single game. Same statuses as above.

### Every screen size — `done`
- **Goal:** every game and the menu work well on a large tablet (iPad Pro, Android tablet;
  portrait and landscape) and a 1920×1080 monitor, not only on an iPhone. Rule in AGENTS.md,
  "Screens".
- **Today:** pages sit in a phone column capped at 520 px (`--col` in `css/game.css`); on an
  iPad or a monitor the board uses about half the screen.
- **Plan:** (1) e2e smoke test on iPad Pro portrait + landscape and desktop 1920×1080: no
  scroll, board ≥ ~70 % of the short side; (2) `game.css`: column follows the board size
  (width and height bound), bar and buttons scale; same in the template and `docs/new-game.md`;
  (3) per-game CSS (Formes, Trios, Décuple, Calendula), then Doubles and Wordy (own layouts;
  Wordy's keyboard); (4) menu: more icon columns on wide screens. Two coder briefs: 1–2, then 3–4.

### Splash screen — `done` (v0.10.0)
- **What:** shown when the app opens. Big text filling the whole screen, one syllable per line:

  ```
  LA
  COL
  LEC
  TIO
  N.
  6-en-1
  ```

  The last line is smaller than the title; the number is the number of games
  (`GAMES.length`), so it updates by itself ("7-en-1" when a seventh game ships).
- **Background:** a grid; every game's icon is a square that rolls from cell to cell across it.
- **Timing:** it never locks the player: a tap, click or key anywhere goes to the menu at once,
  from the first frame. Without a tap it stays (a "Touchez pour commencer" hint fades in).
- **Screens:** designed on a phone first, must also fill a tablet and a monitor.
- **When:** only when the app launches, never when coming back to the menu from a game
  ("‹ Jeux"). E.g. a `tc:splash-seen` flag in `sessionStorage` (cleared when iOS kills the app),
  not in localStorage.
- **Motion:** same animation for everyone (no `prefers-reduced-motion` variant, JF's call).

### Menu: new games showcase, sort by date — `idea`
- **What:** a "Nouveautés" showcase at the top of the menu for recently added games, and a way
  to list / search the games by the date they were added.
- **Needs:** an `added` date (`YYYY-MM-DD`) on each entry of `site/js/games.js`. Backfill from
  git: Doubles 2026-12-12, Wordy 2026-12-12, Formes 2026-12-12, Trios 2026-12-12,
  Décuple 2026-12-12, Calendula 2026-12-13, Pagode 2026-12-13.
- **Open questions:** how long a game counts as "new" (e.g. 30 days, or the last 3 added)?
  Search = a text filter on titles plus a sort (newest, most played, A–Z)?

### Menu: pin favourite games — `done` (v0.13.0)
- **Decisions:** a star button (44 px) on every card of "Tous les jeux", beside the link to the
  game. With at least one favourite, the top section becomes "Favoris" and shows all of them
  (in the order they were added) in place of the 3 most played; with none it is as before.
  Saved in the app-level record `tc:prefs` = `{ v: 1, data: { favorites: [ids] } }` (`prefs` in
  `store.js`); unknown ids are ignored. Still open: a "Nouveautés" showcase would sit above it.

## Done

- Doubles — `doubles` (first game)
- Wordy — `wordy` (v0.3.0)
- Formes — `shapes` (v0.4.0)
- Trios — `trios` (v0.4.0)
- Décuple — `tenfold` (v0.5.0)
- Calendula — `calendula` (v0.6.0)
- Pagode — `pagoda` (v0.8.0): mahjong solitaire, daily + free play, two tile sets (Collection, Classiques)
- Vieux-Québec — `quebec` (v0.9.0): tile-laying (Carcassonne base rules, our own look), solo or vs the computer, farms included
  - v0.11.6–v0.12.0: upright habitants without rings, tap a tile or habitant to see how it scores,
    two-tile variant (option at the start: each player keeps a second tile and picks which to lay)
- Dés brillants — `dice` (v0.11.0): dice-and-sheet solo game (That's Pretty Clever rules incl. the solo variant, our own gem sheet "Joyaux")
- Menu: favourites (`v0.13.0`): star on each card, "Favoris" replaces the top row, `tc:prefs`
- Menu: colours per game (`v0.13.0`): each game has a `color` in `games.js`; tinted icons and cards, colour bars under the title, faint grid behind
