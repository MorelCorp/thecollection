// Tenfold: page controller. Input, drawing and saving; the rules are in logic.js.
// Kit reference: docs/new-game.md.
//
// Pieces are dragged from the tray with raw pointer events (the kit's gestures() steps one
// cell at a time; here the piece follows the finger freely and snaps on release).
// Keys on a computer: 1-3 pick a piece, arrows move it, Enter or Space drops it.

import * as L from './logic.js';
import { gameStore } from '../../js/store.js';
import { startShell, trackSession } from '../../js/shell.js';
import { keys } from '../../js/input.js';

const GAME_ID = 'tenfold';
const N = L.SIZE;

// Saved as tc:game:tenfold. Bump `version` and add a migration if this shape changes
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
const cells = Array.from({ length: N * N }, () => {
  const el = document.createElement('div');
  el.className = 'cell';
  el.setAttribute('role', 'gridcell');
  board.prepend(el);
  return el;
}).reverse();

const slots = Array.from({ length: L.TRAY }, (_, k) => {
  const el = document.createElement('div');
  el.className = 'slot';
  el.dataset.slot = k;
  $('tray').append(el);
  return el;
});

/** A piece drawn as a small grid of squares. */
function pieceEl(id) {
  const { cells: sq, colour } = L.PIECES[id];
  const { rows, cols } = L.pieceSize(id);
  const el = document.createElement('div');
  el.className = 'piece';
  el.style.gridTemplateColumns = `repeat(${cols}, var(--pc))`;
  el.style.gridTemplateRows = `repeat(${rows}, var(--pc))`;
  for (const [r, c] of sq) {
    const s = document.createElement('div');
    s.className = `pcell c${colour}`;
    s.style.gridArea = `${r + 1} / ${c + 1}`;
    el.append(s);
  }
  return el;
}

let shownTray = null; // the tray as last drawn, to redraw only what changed

function render() {
  state.grid.forEach((v, i) => (cells[i].className = v ? `cell filled c${v}` : 'cell'));
  const dealt = shownTray && state.tray.every((t, k) => t != null && shownTray[k] == null);
  slots.forEach((el, k) => {
    const id = state.tray[k];
    if (!shownTray || shownTray[k] !== id) el.replaceChildren(...(id == null ? [] : [pieceEl(id)]));
    el.classList.toggle('nofit', id != null && !L.fitsAnywhere(state.grid, id));
    el.classList.toggle('picked', pick?.slot === k);
    el.classList.remove('lifted');
    if (dealt) {
      el.classList.remove('deal');
      void el.offsetWidth; // restart the animation
      el.classList.add('deal');
    }
  });
  shownTray = state.tray.slice();
  $('score').textContent = state.score;
  $('best').textContent = Math.max(save.best, state.score);
  renderOverlay();
}

function renderOverlay() {
  const ov = $('overlay');
  if (!state.over) return (ov.hidden = true);
  const record = state.score > 0 && state.score >= save.best;
  $('overlay-title').textContent = 'Plus de place';
  $('overlay-text').textContent = record ? `Nouveau record : ${state.score}!` : `Score : ${state.score} · record : ${save.best}`;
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

/** Show where tray piece `slot` would land at (r, c), and the lines it would clear. */
function showGhost(slot, r, c, showBad = false) {
  clearGhost();
  const p = L.preview(state, slot, r, c);
  if (!p.ok && !showBad) return p;
  const gc = `var(--k${L.PIECES[state.tray[slot]].colour})`;
  for (const i of p.cells) {
    cells[i].classList.add(p.ok ? 'g' : 'bad');
    cells[i].style.setProperty('--gc', gc);
  }
  for (const i of lineCells(p)) {
    cells[i].classList.add('hot');
    cells[i].style.setProperty('--gc', gc);
  }
  return p;
}

function clearGhost() {
  for (const el of cells) el.classList.remove('g', 'bad', 'hot');
}

/** Grid indexes of the rows and columns in a preview. */
function lineCells({ rows, cols }) {
  const out = new Set();
  for (const r of rows) for (let j = 0; j < N; j++) out.add(r * N + j);
  for (const c of cols) for (let j = 0; j < N; j++) out.add(j * N + c);
  return out;
}

/** Cleared squares burst away, starting from where the piece landed. */
function burst(p, colour) {
  const [r0, c0] = [Math.floor(p.cells[0] / N), p.cells[0] % N];
  for (const i of lineCells(p)) {
    const el = cells[i];
    const d = Math.abs(Math.floor(i / N) - r0) + Math.abs((i % N) - c0);
    el.style.setProperty('--popc', `var(--k${colour})`);
    el.style.setProperty('--d', `${d * 25}ms`);
    el.classList.add('pop');
    setTimeout(() => el.classList.remove('pop'), 450 + d * 25);
  }
}

// ---- Actions -----------------------------------------------------------------

function drop(slot, r, c) {
  const p = L.preview(state, slot, r, c);
  if (!p.ok || state.over) return false;
  const colour = L.PIECES[state.tray[slot]].colour;
  const before = state.score;
  state = L.place(state, slot, r, c);
  persist();
  pick = null;
  clearGhost();
  render();
  for (const i of p.cells) if (state.grid[i]) cells[i].classList.add('drop');
  if (p.rows.length + p.cols.length) burst(p, colour);
  showGain(state.score - before);
  return true;
}

function newGame(ask = true) {
  if (ask && state.moves > 0 && !state.over && !confirm('Commencer une nouvelle partie? Celle-ci sera perdue.')) return;
  pick = null;
  clearGhost();
  state = startGame();
  persist();
  shownTray = null;
  render();
}

// ---- Input: drag a piece from the tray ---------------------------------------

let drag = null; // { slot, id, el, ox, oy, r, c, ok }

/** Where the board's squares are on screen. */
function metrics() {
  const a = cells[0].getBoundingClientRect();
  const b = cells[1].getBoundingClientRect();
  return { left: a.left, top: a.top, pitch: b.left - a.left, size: a.width };
}

function startDrag(k, e) {
  const id = state.tray[k];
  if (drag || state.over || id == null || e.button > 0) return;
  e.preventDefault();
  pick = null;
  clearGhost();
  const m = metrics();
  const { rows, cols } = L.pieceSize(id);
  const w = cols * m.pitch - (m.pitch - m.size);
  const h = rows * m.pitch - (m.pitch - m.size);
  const el = pieceEl(id);
  el.classList.add('float');
  document.body.append(el);
  // On a touch screen the piece rides above the finger so it stays visible.
  const lift = e.pointerType === 'mouse' ? h / 2 : h + m.pitch * 1.2;
  drag = { slot: k, id, el, ox: w / 2, oy: lift, r: 0, c: 0, ok: false, pointer: e.pointerId };
  try {
    slots[k].setPointerCapture(e.pointerId);
  } catch {
    /* pointer already gone */
  }
  slots.forEach((s, j) => {
    s.classList.remove('picked');
    s.classList.toggle('lifted', j === k);
  });
  moveDrag(e);
}

function moveDrag(e) {
  if (!drag || e.pointerId !== drag.pointer) return;
  const x = e.clientX - drag.ox;
  const y = e.clientY - drag.oy;
  drag.el.style.transform = `translate(${x}px, ${y}px)`;
  const m = metrics();
  drag.c = Math.round((x - m.left) / m.pitch);
  drag.r = Math.round((y - m.top) / m.pitch);
  drag.ok = showGhost(drag.slot, drag.r, drag.c).ok;
}

function endDrag(e, cancelled) {
  if (!drag || e.pointerId !== drag.pointer) return;
  const d = drag;
  drag = null;
  if (!cancelled && d.ok && drop(d.slot, d.r, d.c)) return d.el.remove();
  // Back to the tray.
  clearGhost();
  const home = slots[d.slot].getBoundingClientRect();
  d.el.classList.add('back');
  d.el.style.transform = `translate(${home.left + home.width / 2 - d.ox}px, ${home.top + home.height / 2 - d.oy / 2}px) scale(0.5)`;
  setTimeout(() => {
    d.el.remove();
    slots[d.slot].classList.remove('lifted');
  }, 180);
}

slots.forEach((el, k) => {
  el.addEventListener('pointerdown', (e) => startDrag(k, e));
  el.addEventListener('pointermove', moveDrag);
  el.addEventListener('pointerup', (e) => endDrag(e, false));
  el.addEventListener('pointercancel', (e) => endDrag(e, true));
});
// iOS: no rubber-band scroll or pull-to-refresh while playing.
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

// ---- Input: keys on a computer -----------------------------------------------

let pick = null; // { slot, r, c }: the piece moved with the arrows

function choose(k) {
  if (state.over || drag || state.tray[k] == null) return;
  const { rows, cols } = L.pieceSize(state.tray[k]);
  pick = { slot: k, r: Math.floor((N - rows) / 2), c: Math.floor((N - cols) / 2) };
  slots.forEach((s, j) => s.classList.toggle('picked', j === k));
  showGhost(k, pick.r, pick.c, true);
}

function nudge(dr, dc) {
  if (!pick) return;
  const { rows, cols } = L.pieceSize(state.tray[pick.slot]);
  pick.r = Math.min(N - rows, Math.max(0, pick.r + dr));
  pick.c = Math.min(N - cols, Math.max(0, pick.c + dc));
  showGhost(pick.slot, pick.r, pick.c, true);
}

function dropPick() {
  if (pick) drop(pick.slot, pick.r, pick.c);
}

function unpick() {
  pick = null;
  clearGhost();
  slots.forEach((s) => s.classList.remove('picked'));
}

keys({
  1: () => choose(0),
  2: () => choose(1),
  3: () => choose(2),
  ArrowUp: () => nudge(-1, 0),
  ArrowDown: () => nudge(1, 0),
  ArrowLeft: () => nudge(0, -1),
  ArrowRight: () => nudge(0, 1),
  Enter: dropPick,
  ' ': dropPick,
  Escape: unpick,
  n: () => newGame(),
});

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
    title: 'Comment jouer à Décuple',
    html: `<p>Placez des pièces sur la grille de 10×10. Remplissez une ligne ou une colonne entière
      et elle s’efface.</p>
      <ul>
        <li>Glissez une pièce du plateau du bas sur la grille et lâchez-la. Elle se pose là où son
          ombre apparaît ; les lignes sur le point de s’effacer s’allument de sa couleur.</li>
        <li>Les pièces ne tournent jamais. Placez les trois, dans l’ordre que vous voulez, pour en
          recevoir trois nouvelles.</li>
        <li>Sur un ordinateur : <b>1</b>, <b>2</b>, <b>3</b> choisissent une pièce, les flèches la
          déplacent, <b>Entrée</b> ou <b>Espace</b> la pose, <b>Échap</b> la remet en place,
          <b>N</b> lance une nouvelle partie.</li>
        <li>Score : 1 point par case posée. Effacer des lignes ajoute 10 pour une ligne, 30 pour
          deux à la fois, 60 pour trois, 100 pour quatre…</li>
        <li>Une pièce grisée n’entre nulle part. Quand aucune des pièces restantes n’entre, la
          partie est terminée.</li>
      </ul>
      <p>La partie est enregistrée après chaque coup.</p>`,
  },
  beforeReload: persist,
});
