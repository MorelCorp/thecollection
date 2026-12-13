# The Collection

Instructions for coding agents (Claude, Codex, Gemini, Copilot...): this file is the source of
truth. `CLAUDE.md` only imports it; edit this file, not that one.

A library of small HTML games, installed on an iPhone as one PWA (Add to Home Screen).
Plain HTML/CSS/ES modules in `site/`: **no build step, no runtime dependencies**. `site/` is
the whole app. Live at https://morelcorp.ca/thecollection/ (GitHub Pages project site of the
public repo `MorelCorp/thecollection`): every push to `main` runs the unit tests and publishes
`site/` (`.github/workflows/pages.yml`). A push to main is a release: bump `VERSION` first.

## Layout

```
site/
  index.html, css/menu.css, js/menu.js   menu: 3 most played as big icons, then all games
  css/splash.css, js/splash.js   launch splash on the menu (once per app launch, tap skips)
  js/games.js        the catalogue (id, title, tagline, path, icon, color) — add every game here
  js/store.js        all persistence (localStorage, versioned records, migrations, backup)
  js/shell.js        shared by every page: service worker + update bar, play/time tracking
  js/help.js         the help sheet behind each game's .help-btn
  css/base.css       shared look (colours, buttons, safe areas)
  css/game.css, js/input.js, js/loop.js   game kit (see docs/new-game.md)
  sw.js              service worker: VERSION + ASSETS precache list
  manifest.webmanifest, icons/   (icons from scripts/make-icons.py)
  games/<id>/        one folder per game: index.html, <id>.js, <id>.css, icon.svg, logic.js
templates/game/      what `npm run new-game` copies (+ templates/game.test.mjs)
docs/new-game.md     how to make a game: read this, not the other games
docs/future-games.md backlog: games to add later, then app to-dos
tests/               node:test unit tests (*.test.mjs) + Playwright e2e (e2e/; specs import
                     test/expect from e2e/fixture.js, which skips the splash)
scripts/             serve.mjs (dev server), new-game.mjs (scaffold), make-icons.py,
                     make-wordy-words.py, make-wordy-words-fr.py (ran once each, see below)
```

## Language: everything players see is in French

The app is French (Québec conventions): titles, buttons, messages, help sheets, aria-labels,
dates (`toLocaleDateString('fr-CA', …)`), the menu's taglines, `<html lang="fr">`. Write new
text in French; keep code, comments, identifiers and these docs in English. Typography: a
no-break space before `:` (`'Score\u00a0: 12'`), no space before `!` or `?`, `’` for apostrophes.
French words are longer than English ones: check every new label on an iPhone SE (375 px)
for wrapping and overflow (buttons, score boxes, overlays, the update bar). App name: "La
Collection" (the repo and URL stay `thecollection`). Game titles: Doubles, Wordy, Formes,
Trios, Décuple, Calendula, Pagode,
Vieux-Québec, Dés brillants. A game's `id` never changes with its title (it keys the saves).

**Wordy's words are frozen.** Wordy plays in French (default) or English (FR/EN button), each
with its own word list, progress and stats. `site/games/wordy/words-fr.js` (1500 answers, from
Lexique 3.83, written without accents) and `words.js` (5000 English answers) list the answers
in day order (`ANSWERS[0]` = 2026-01-01, everyone gets the same word on the same local date).
Never reorder, insert, delete or regenerate either list: that changes the word of days already
played. Fix a bad answer by replacing that one word in place. `tests/wordy.test.mjs` pins a few
days of each.

**Pagode's layouts and faces are frozen.** `site/games/pagoda/layouts.js` positions and the
kind numbers in `faces.js` (0–35, same meaning in both tile sets, "Collection" and
"Classiques") are part of the saves and of the daily deal (seeded by the date). Never edit,
reorder or remove a released layout or renumber kinds: add a new layout instead.

**Vieux-Québec's tile letters are frozen.** The tile types `A`–`X` in
`site/games/quebec/logic.js` (and the order of each type's `features`) are in the saves (stack,
placed tiles, habitants). Never rename, reorder or remove them: add a new letter instead.

**No social features.** No "Partager" button, share text, leaderboard or account in any game:
the social side happens in person ("t’as essayé le Wordy aujourd’hui?"). (Sharing a backup
file from the menu is not social and stays.)

## Saves: rules that keep player data safe

- Storage is localStorage, prefix `tc:`. `tc:meta` = general info on all games (plays, time,
  last played, written by `shell.js`). `tc:game:<id>` = one record per game, owned by that game.
  `tc:prefs` = app-level preferences (favourite games), owned by the menu.
  Never write keys outside `tc:`; never share a record between games.
- Records are `{ v, data, savedAt }`. **Changing the shape of a game's saved data = bump its
  `version` in `gameStore(...)` and add `migrations[oldVersion]`** (pure function old → new).
  Never rename or drop a key without a migration. Add a test in `tests/store.test.mjs` style.
- `store.js` backs up unreadable or unmigratable records to `tc:backup:*` and never overwrites a
  record from a newer version. Keep those guarantees.
- The service worker must never touch localStorage; it only replaces `tc-shell-*` caches.
- Save after every meaningful change (every move), not on unload: iOS kills PWAs without warning.

## Releasing a change

> **Every time JF asks to push** (or before any push to `main`), remind JF of the update
> step before pushing: say whether the push changes anything under `site/`, and if it does,
> whether `VERSION` in `site/sw.js` has been bumped. If it has not, propose the new version
> and wait for JF's OK. A push that changes nothing under `site/` needs no bump: say so.
> Reason: a push to `main` deploys straight to the phones, and without a new `VERSION` the
> installed app keeps serving the old cached files and never shows its Update bar.

1. Bump `VERSION` in `site/sw.js` (semver-ish). Without it, installed phones keep the old files.
2. Every file under `site/` must be in `ASSETS` (and each game's folder URL `games/<id>/`);
   `tests/assets.test.mjs` fails otherwise.
3. Installed apps show "A new version is ready" and switch when the player taps Update.

## Adding a game

`npm run new-game -- <id> "<Title>" "<tagline>" "<colour>"`, then follow
**[docs/new-game.md](docs/new-game.md)**: the whole contract (files, saving, shell, input, loop,
layout, tests). **Do not read the other games to start a new one**; the doc and `templates/game/`
are enough. Shared kit: `css/game.css` (page layout), `js/input.js` (gestures, keys),
`js/loop.js` (frame loop that pauses when hidden). Every game has a back link to `../../`, a
`.help-btn` and `startShell({ help })` (`tests/games.test.mjs`), and passes the generic e2e smoke
test (`tests/e2e/games.spec.js`). Rules live in a DOM-free `logic.js` with unit tests. Give each
game an original name and look. Doubles and Wordy predate the kit and do not use `game.css`.

## Future games and to-dos

`docs/future-games.md` is the backlog: games JF wants to add, then "App to-dos" (menu, splash,
kit...). When JF mentions a new game idea or an app improvement, add it there in the format the
file shows. When it ships, move it to "Done".

## Supervised coding (Opus plans and reviews, Sonnet codes)

Claude sessions here default to `opusplan` (`.claude/settings.json`): Opus in plan mode,
Sonnet otherwise. So plan in plan mode, then let the Sonnet session or the `game-coder`
agent write the code. To save tokens, the planning/reviewing side does not write large
amounts of code itself:

1. **Plan** (Opus): turn the request or a `ready` idea from `docs/future-games.md` into a brief:
   goal, rules, `id`/title/colour, save shape, controls, files to touch, done criteria. Settle
   open questions with JF first.
2. **Delegate**: hand the brief to the `game-coder` agent (`.claude/agents/game-coder.md`,
   runs on Sonnet), in the foreground. Big work goes in several briefs (e.g. `logic.js` + tests
   first, then the page), so each review stays small.
3. **Review** (Opus): read the report and `git diff`, run `npm test` / `npm run test:e2e`.
   Small fixes: do them directly. Bigger ones: send a follow-up brief to the coder.
4. **Release** (Opus): bump `VERSION`, commit, and push only after JF's OK (see "Releasing").

Do the work yourself, without delegating, when it is a few lines or mostly judgement (save
migrations, word lists, release steps).

## Screens: iPhone first, but every size works

Design for a 375–430 pt wide portrait iPhone first: `viewport-fit=cover` + `env(safe-area-inset-*)`,
touch targets ≥ 44 px, sizes from `vw`/`dvh` with `min()`/`clamp()`, `touch-action: none` on
swipe areas, no page scroll during play. Check both iPhone SE and Pro Max sizes.

Every game must also work well on a large tablet (iPad Pro, Android tablet; portrait and
landscape) and on a computer monitor (1920×1080, mouse and keyboard). "Work well" means the
board grows with the screen (text and buttons scale up with it), nothing scrolls, and on a
computer every action works with the mouse (and keys where the game has them). It does not
mean filling the whole width: when the phone layout, scaled up, reads well (Wordy, Doubles),
keep it as a centred column. Rearrange into a wide layout (side panel) only when the game
gains from it (a map, a big score sheet), and then keep its gestures working in that layout.

## Commands

```bash
npm install && npx playwright install webkit chromium   # once
npm run serve        # http://localhost:8080 (no service worker) / http://127.0.0.1:8080 (with)
npm test             # unit tests
npm run test:e2e     # Playwright on emulated iPhone 15, WebKit + Chromium
```

On `localhost` the service worker is not registered so edits show at once; use `127.0.0.1`
to test offline and updates.
