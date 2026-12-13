# Making a new game

Everything needed to add a game to The Collection. **Do not read the other games to start
one**: this page and the template are the contract. Open another game only to borrow a
specific effect it has.

## 1. Scaffold

```bash
npm run new-game -- <id> "<Title>" "<tagline for the menu>" "<accent colour>"
# npm run new-game -- formes "Formes" "Guidez les formes qui tombent pour remplir des lignes." "#2ec4b6"
```

Everything the player sees is in **French** (title, tagline, buttons, messages, help, aria-labels;
see AGENTS.md, "Language"). The template is already in French: keep it that way.

This creates a working placeholder game ("tap the lit square") and registers it:

| File | What to do with it |
|---|---|
| `site/games/<id>/logic.js` | Replace with the rules: pure functions, no DOM. |
| `site/games/<id>/<id>.js` | Page controller: drawing, input, saving. Keep its skeleton. |
| `site/games/<id>/<id>.css` | The board and the game's own look. |
| `site/games/<id>/index.html` | The page: header, actions, play area, hint. |
| `site/games/<id>/icon.svg` | The menu icon (120×120, square, full bleed). Draw a real one. |
| `tests/<id>.test.mjs` | Unit tests of `logic.js`. |
| `site/js/games.js`, `site/sw.js` | Already updated (catalogue entry with its `color`, a `#rrggbb` that tints the game's menu cards; `ASSETS`). |

Add any new file of the game to `ASSETS` in `site/sw.js` (`tests/assets.test.mjs` checks).
Search for `TEMPLATE` to find what to replace. `npm test` passes straight after scaffolding.

## 2. Rules (`logic.js`)

- State is one plain, JSON-safe object: it is saved as is and resumed after the app is killed.
  No class instances, `Map`s, or functions in it. Grids are arrays of arrays (or a flat array).
- Every change is a function `state -> new state` (do not mutate). Randomness is a parameter
  (`rng = Math.random`) so tests can fix it.
- Export `isValidState(s)`: the page resumes a saved game only when it is valid, otherwise it
  starts a new one. Make it strict enough to reject a save from a buggy or older shape.
- Real-time games: keep time in the state too (e.g. `dropMs` accumulated by `tick(state, dt)`),
  so the logic stays testable without a clock.

## 3. Page (`<id>.js`)

The skeleton, top to bottom: the store, `persist()`, drawing, actions, input, start.

```js
import { gameStore } from '../../js/store.js';         // saves
import { startShell, trackSession } from '../../js/shell.js'; // update bar, help, play stats
import { gestures, keys, holdRepeat } from '../../js/input.js';
import { loop } from '../../js/loop.js';                 // real-time games only
```

**Saving** (full rules: AGENTS.md, "Saves"). `gameStore('<id>', { version, defaults, migrations })`
owns `tc:game:<id>`; `load()` gives the data, `save(data)` writes it. Call `persist()` after every
move. Once released, a save's shape is a promise: changing it means `version + 1` and a
`migrations[old]` function.

**Shell.** At the end of the file: `trackSession('<id>')` then
`startShell({ help: { title, html }, beforeReload: persist })`. `help.html` is the "How to play"
sheet ("Comment jouer à …"), in French: the goal, the controls (touch, and keys on a
computer), scoring, the end.
`tests/games.test.mjs` checks every game has it.

**Input** (`js/input.js`):

- `gestures(el, { step, onTap, onStep, onSwipe, axisLock })` on the play area (`#play`):
  - `onTap({ x, y, target })`: a short touch that did not move.
  - `onStep(dx, dy)`: the finger crossed another `step()` px (use a cell's size), so a piece follows the finger one cell at a time.
  - `onSwipe(dir)`: a quick flick on release.
  - `axisLock` (on by default): a drag moves along one axis only.
- `keys({ ArrowLeft: fn, ' ': fn })`: desktop keys; repeat while held.
- `holdRepeat(button, fn)`: an on-screen button that repeats while pressed.

**Loop** (`js/loop.js`), for anything that moves by itself:
`loop((dt) => { state = L.tick(state, dt); draw(); }, { onHide })`. It stops when the app is
hidden and calls `onHide`: set the game to paused, `persist()`, show a "Paused" overlay with a
Resume button. Never resume by itself. When the page opens on a saved real-time game, start
paused.

**Drawing.** For a grid of a few dozen cells, use DOM elements. For many cells, or redrawn
every frame, use a `<canvas>` sized by CSS. Multiply its pixel size by `devicePixelRatio` and
redraw on `resize`.

## 4. Layout and look

`css/game.css` (shared, already linked) lays the page out as one column:

```
.bar       back link + help button | title | .scores (.score-box: .label + .value)
.actions   small buttons (New game, Pause...) right aligned
.play      the play area: takes the height left, centres the board; gestures go here
  .board   your board (position: relative) holding an .overlay (title, text, buttons)
.controls  optional row of big touch buttons (min 56 px high)
.hint      one muted line
```

Phone, tablet and monitor share the same rules. `game.css` defines `--ui` (1px on a phone,
up to 1.5px on a big screen) and scales its own text, buttons and gaps with it. In `<id>.css`:

- write your own UI lengths as `calc(14 * var(--ui))`, not `14px`;
- size the board from `--avail` (width available) and the height left: set `--chrome` to the
  height of everything but the board, in `calc(N * var(--ui))`;
- set `--boardw` to the board's width (with its side panel). The chrome rows (`--col`) take
  that width, so the page reads as one column that matches the board.

For a board taller than wide, e.g. 10×20:

```css
body { --chrome: calc(var(--safe-top) + var(--safe-bottom) + 250 * var(--ui));
       --cell: min(calc(var(--avail) / 10), calc((100dvh - var(--chrome)) / 20));
       --boardw: calc(var(--cell) * 10); }
.board { width: calc(var(--cell) * 10); height: calc(var(--cell) * 20); }
```

Prefer the phone layout scaled up, as a centred column: do not stretch a game across the
whole width when it does not need it. If the board plus its tray or controls really gains from
the room on a landscape tablet or monitor, rearrange them in a `@media (min-aspect-ratio: 5/4) and (min-width: 700px) and (min-height: 600px)`
block (Décuple puts its tray beside the board; Calendula a left panel, where every piece is
in view and a drag towards the board takes one). Mark the main play
element with `data-board`. No CSS `zoom`, no length divided by a length (Safari).

Base colours (`css/base.css`): `--bg #12141c`, `--surface #1d2030`, `--surface-2 #272b3e`,
`--line`, `--text`, `--muted`, `--accent #7b8cff`, `--radius 16px`. Classes: `.btn`,
`.btn-primary`, `.btn-small`, `.sheet` (a `<dialog>`).

The `--chrome` value is a guess: the e2e smoke test (`tests/e2e/games.spec.js`) fails if the page
scrolls, if `[data-board]` is not on screen, or, on an iPad (portrait, landscape) and a 1920×1080
monitor, if the board fills less than 60% of the width or height or the title (< 40px) and hint
(< 16px) stay phone-sized. Also check an iPhone SE (375×667) by hand in the dev tools: French
labels are long, so look for buttons that wrap ("Nouvelle partie") and overlay titles that
take two lines.

**Originality**: a classic genre and its mechanics are fine. Give the game an original name,
look and icon. Do not copy another game's name, art, colours or music.

## 5. Check and release

```bash
npm test                     # rules + catalogue + assets
npm run test:e2e             # every game loads, has help, fits the screen, no errors
npm run serve                # http://localhost:8080 on the computer, http://<LAN ip>:8080 on the phone
```

Add a game-specific e2e test (`tests/e2e/<id>.spec.js`) when the controls are the tricky
part. Seed a known state through `localStorage` (`tc:game:<id>` = `{ v, data }`) from
another page of the site (the menu, `./`), then open the game. Do not seed on the game page
and reload: a real-time game saves its own state when the page hides, overwriting the seed.
Import `test` and `expect` from `./fixture.js`, not `@playwright/test`: it skips the launch
splash, which would otherwise eat the first click on the menu.

Release = push to `main`, after bumping `VERSION` in `site/sw.js` (AGENTS.md, "Releasing").
