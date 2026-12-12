// Doubles: page controller. Input (swipes, arrow keys), rendering and saving.

import * as G from './logic.js';
import { gameStore } from '../../js/store.js';
import { startShell, trackSession } from '../../js/shell.js';

const GAME_ID = 'doubles';

// Saved as tc:game:doubles. Bump `version` and add a migration if this shape changes.
const store = gameStore(GAME_ID, {
  version: 1,
  defaults: () => ({ game: null, prev: null, best: 0, bestTile: 0, gamesStarted: 0, wins: 0 }),
  migrations: {},
});

const $ = (id) => document.getElementById(id);
const tilesEl = $('tiles');
const els = new Map(); // tile id -> element
let pending = []; // ghost elements waiting to be removed

let save = store.load();
let state = G.isValidState(save.game) ? save.game : startGame();

function startGame() {
  save.gamesStarted += 1;
  save.prev = null;
  return G.newGame();
}

function persist() {
  save.game = state;
  save.best = Math.max(save.best, state.score);
  save.bestTile = Math.max(save.bestTile, G.maxTile(state.tiles));
  store.save(save);
}

// ---- Rendering ---------------------------------------------------------------

function place(el, t) {
  el.style.setProperty('--r', t.r);
  el.style.setProperty('--c', t.c);
}

function makeTile(t, cls) {
  const el = document.createElement('div');
  el.className = 'tile' + (cls ? ` ${cls}` : '') + (t.v > G.GOAL ? ' super' : '');
  el.dataset.v = t.v;
  el.dataset.len = String(t.v).length;
  el.setAttribute('role', 'gridcell');
  el.innerHTML = `<div class="tile-inner">${t.v}</div>`;
  place(el, t);
  tilesEl.append(el);
  els.set(t.id, el);
}

function flushGhosts() {
  for (const el of pending) el.remove();
  pending = [];
}

/** Draw the board from scratch, without animation. */
function renderAll() {
  flushGhosts();
  tilesEl.replaceChildren();
  els.clear();
  for (const t of state.tiles) makeTile(t);
  renderChrome();
}

/** Animate one move: slide tiles, merge ghosts into new tiles, pop in the spawn. */
function renderMove(res) {
  flushGhosts();
  const ghostIds = new Set(res.ghosts.map((g) => g.id));
  for (const g of res.ghosts) {
    const el = els.get(g.id);
    if (!el) continue;
    el.classList.add('ghost');
    place(el, g);
    els.delete(g.id);
    pending.push(el);
  }
  const merged = new Set(res.merged);
  for (const t of state.tiles) {
    const el = els.get(t.id);
    if (el) place(el, t);
    else makeTile(t, merged.has(t.id) ? 'pop' : t.id === res.spawned ? 'spawn' : '');
  }
  for (const [id, el] of els) {
    if (!state.tiles.some((t) => t.id === id) && !ghostIds.has(id)) {
      el.remove();
      els.delete(id);
    }
  }
  const batch = pending;
  setTimeout(() => {
    for (const el of batch) el.remove();
    pending = pending.filter((el) => !batch.includes(el));
  }, 130);
  if (res.gained) showGain(res.gained);
  renderChrome();
}

function showGain(n) {
  const add = document.createElement('span');
  add.className = 'score-add';
  add.textContent = `+${n}`;
  add.addEventListener('animationend', () => add.remove());
  $('score-box').append(add);
}

function renderChrome() {
  $('score').textContent = state.score;
  $('best').textContent = Math.max(save.best, state.score);
  $('undo').disabled = !save.prev;
  renderOverlay();
}

function renderOverlay() {
  const ov = $('overlay');
  const actions = $('overlay-actions');
  if (state.won && !state.keepPlaying) {
    $('overlay-title').textContent = 'You made 2048!';
    $('overlay-text').textContent = `Score ${state.score}. Keep going for a higher one?`;
    actions.innerHTML = `<button class="btn btn-primary" data-act="keep">Keep going</button>
      <button class="btn" data-act="new">New game</button>`;
    ov.hidden = false;
  } else if (state.over) {
    $('overlay-title').textContent = 'No more moves';
    $('overlay-text').textContent = `Score ${state.score} · best tile ${G.maxTile(state.tiles)}`;
    actions.innerHTML = `<button class="btn btn-primary" data-act="new">New game</button>
      ${save.prev ? '<button class="btn" data-act="undo">Undo</button>' : ''}`;
    ov.hidden = false;
  } else {
    ov.hidden = true;
  }
}

// ---- Actions -----------------------------------------------------------------

function move(dir) {
  const res = G.play(state, dir);
  if (!res.moved) return;
  save.prev = state;
  state = res.state;
  if (res.wonNow) save.wins += 1;
  persist();
  renderMove(res);
}

function undo() {
  if (!save.prev) return;
  state = save.prev;
  save.prev = null;
  persist();
  renderAll();
}

function newGame(ask = true) {
  if (ask && state.moves > 0 && !G.isPaused(state) && !confirm('Start a new game? This one will be lost.'))
    return;
  state = startGame();
  persist();
  renderAll();
}

function keepPlaying() {
  state = { ...state, keepPlaying: true };
  persist();
  renderOverlay();
}

// ---- Input -------------------------------------------------------------------

const KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right',
  W: 'up', S: 'down', A: 'left', D: 'right',
};

addEventListener('keydown', (e) => {
  const dir = KEYS[e.key];
  if (!dir || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  move(dir);
});

// Swipes anywhere on the play area (not just on the board: easier one-handed).
let start = null;
const playEl = $('play');
playEl.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) return;
  start = { x: e.clientX, y: e.clientY, id: e.pointerId };
});
const endSwipe = (e) => {
  if (!start || e.pointerId !== start.id) return;
  const dx = e.clientX - start.x;
  const dy = e.clientY - start.y;
  start = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
};
playEl.addEventListener('pointerup', endSwipe);
playEl.addEventListener('pointercancel', () => (start = null));
// iOS: stop the rubber-band scroll and pull-to-refresh gestures on the page.
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

$('undo').addEventListener('click', undo);
$('new').addEventListener('click', () => newGame());
$('overlay-actions').addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  if (act === 'new') newGame(false);
  if (act === 'keep') keepPlaying();
  if (act === 'undo') undo();
});

// ---- Start -------------------------------------------------------------------

document.querySelector('.cells').innerHTML = '<span></span>'.repeat(G.SIZE * G.SIZE);
persist();
renderAll();
trackSession(GAME_ID);
startShell({ beforeReload: persist });
