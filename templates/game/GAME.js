// __TITLE__: page controller. Input, drawing and saving; the rules are in logic.js.
// Kit reference: docs/new-game.md.

import * as L from './logic.js';
import { gameStore } from '../../js/store.js';
import { startShell, trackSession } from '../../js/shell.js';
import { gestures, keys } from '../../js/input.js';

const GAME_ID = '__ID__';

// Saved as tc:game:__ID__. Bump `version` and add a migration if this shape changes
// (AGENTS.md, "Saves"). Released saves must keep loading forever.
const store = gameStore(GAME_ID, {
  version: 1,
  defaults: () => ({ game: null, best: 0, gamesPlayed: 0 }),
  migrations: {},
});

const $ = (id) => document.getElementById(id);

let save = store.load();
let state = L.isValidState(save.game) ? save.game : startGame();

function startGame() {
  save.gamesPlayed += 1;
  return L.newGame();
}

/** Save now. Call after every change: iOS can kill the app at any moment. */
function persist() {
  save.game = state;
  save.best = Math.max(save.best, state.score);
  store.save(save);
}

// ---- Drawing -----------------------------------------------------------------

const board = $('board');
const cells = Array.from({ length: L.SIZE * L.SIZE }, () => {
  const el = document.createElement('div');
  el.className = 'cell';
  el.setAttribute('role', 'gridcell');
  board.prepend(el);
  return el;
}).reverse();

function render() {
  cells.forEach((el, i) => el.classList.toggle('lit', i === state.lit));
  $('score').textContent = state.score;
  $('best').textContent = Math.max(save.best, state.score);
  renderOverlay();
}

function renderOverlay() {
  const ov = $('overlay');
  if (!state.over) return (ov.hidden = true);
  $('overlay-title').textContent = 'Partie terminée';
  $('overlay-text').textContent = `Score : ${state.score} · record : ${save.best}`;
  $('overlay-actions').innerHTML = '<button class="btn btn-primary" data-act="new">Nouvelle partie</button>';
  ov.hidden = false;
}

function showGain(n) {
  const add = document.createElement('span');
  add.className = 'score-add';
  add.textContent = `+${n}`;
  add.addEventListener('animationend', () => add.remove());
  $('score-box').append(add);
}

// ---- Actions -----------------------------------------------------------------

function tapCell(i) {
  const before = state.score;
  state = L.tap(state, i);
  persist();
  if (state.score > before) showGain(state.score - before);
  render();
}

function newGame(ask = true) {
  if (ask && state.moves > 0 && !state.over && !confirm('Commencer une nouvelle partie? Celle-ci sera perdue.')) return;
  state = startGame();
  persist();
  render();
}

// ---- Input -------------------------------------------------------------------

gestures($('play'), {
  onTap({ target }) {
    const i = cells.indexOf(target);
    if (i >= 0) tapCell(i);
  },
});
keys({ n: () => newGame() });

$('new').addEventListener('click', () => newGame());
$('overlay-actions').addEventListener('click', (e) => {
  if (e.target.closest('button')?.dataset.act === 'new') newGame(false);
});

// ---- Start -------------------------------------------------------------------

persist();
render();
trackSession(GAME_ID);
startShell({
  help: {
    title: 'Comment jouer à __TITLE__',
    html: `<p>TEMPLATE : le but du jeu en une phrase.</p>
      <ul>
        <li>Comment jouer (au toucher, et au clavier sur un ordinateur).</li>
        <li>Comment marquer des points.</li>
        <li>Comment la partie se termine.</li>
      </ul>
      <p>La partie est enregistrée après chaque coup.</p>`,
  },
  beforeReload: persist,
});
