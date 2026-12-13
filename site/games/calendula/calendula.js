// Calendula: page controller. Input, drawing and saving; the rules are in logic.js.
// Kit reference: docs/new-game.md.

import * as L from './logic.js';
import { gameStore } from '../../js/store.js';
import { startShell, trackSession } from '../../js/shell.js';
import { keys } from '../../js/input.js';

const GAME_ID = 'calendula';
const KEEP_BOARDS = 60; // unfinished boards kept (the most recent dates)

// Saved as tc:game:calendula. Bump `version` and add a migration if this shape changes
// (AGENTS.md, "Saves"). Released saves must keep loading forever.
//   boards: { 'YYYY-MM-DD': state (logic.js) }   boards touched, solved or not
//   solved: { 'YYYY-MM-DD': { ms, hints } }        every day ever solved
const store = gameStore(GAME_ID, {
  version: 1,
  defaults: () => ({ boards: {}, solved: {} }),
  migrations: {},
});

const $ = (id) => document.getElementById(id);

let save = store.load();
if (!save.boards || typeof save.boards !== 'object') save.boards = {};
if (!save.solved || typeof save.solved !== 'object') save.solved = {};

let today = L.dateKey();
let state = boardFor(today);
let sel = null; // selected piece (Rotate / Flip act on it)
let order = []; // drawing order of the board's pieces, last on top
let showOverlay = false;

function boardFor(date) {
  const b = save.boards[date];
  return L.isValidState(b) && b.date === date ? b : L.newPuzzle(date);
}

/** Save now. Call after every change: iOS can kill the app at any moment. */
function persist() {
  if (state.moves > 0) save.boards[state.date] = state;
  if (state.solved && !save.solved[state.date]) save.solved[state.date] = { ms: state.ms, hints: state.hints };
  const dates = Object.keys(save.boards).sort().reverse();
  for (const d of dates.slice(KEEP_BOARDS)) if (d !== state.date) delete save.boards[d];
  store.save(save);
}

// ---- Drawing -----------------------------------------------------------------

const board = $('board');
const cellsLayer = $('cells');
const piecesLayer = $('pieces');
const marksLayer = $('marks');
const tray = $('tray');

const at = (el, r, c) => {
  el.style.left = `calc(var(--cell) * ${c})`;
  el.style.top = `calc(var(--cell) * ${r})`;
};

const cellEls = L.LABELS.map((label, k) => {
  if (label === null) return null;
  const el = document.createElement('div');
  el.className = 'cell';
  if (/^[A-Z]/.test(label)) el.classList.add(k % L.W === 6 ? 'weekday' : 'month');
  if (label === L.FLOWER) el.classList.add('flower');
  el.textContent = label;
  at(el, Math.floor(k / L.W), k % L.W);
  cellsLayer.append(el);
  return el;
});
// Round the outside corners of the board.
const R = 'calc(var(--cell) * 0.2)';
const corner = (r, c, prop) => cellEls[r * L.W + c] && (cellEls[r * L.W + c].style[prop] = R);
corner(0, 0, 'borderTopLeftRadius');
corner(0, 6, 'borderTopRightRadius');
corner(6, 6, 'borderBottomRightRadius');
corner(7, 0, 'borderBottomLeftRadius');
corner(7, 3, 'borderBottomRightRadius');

/** SVG of piece i in an orientation, 1 unit = 1 cell. `bad`: indexes of its cells to hatch. `plain`: no dots or hatching. */
function pieceSvg(i, cells, { bad = [], plain = false } = {}) {
  const { w, h } = L.size(cells);
  const has = new Set(cells.map(([r, c]) => `${r},${c}`));
  const g = 0.05;
  const s = 1 - 2 * g;
  let body = '';
  let dots = '';
  for (const [r, c] of cells) {
    body += `<rect x="${c + g}" y="${r + g}" width="${s}" height="${s}" rx="0.16"/>`;
    const right = has.has(`${r},${c + 1}`);
    const down = has.has(`${r + 1},${c}`);
    if (right) body += `<rect x="${c + 0.5}" y="${r + g}" width="1" height="${s}"/>`;
    if (down) body += `<rect x="${c + g}" y="${r + 0.5}" width="${s}" height="1"/>`;
    if (right && down && has.has(`${r + 1},${c + 1}`)) body += `<rect x="${c + 0.5}" y="${r + 0.5}" width="1" height="1"/>`;
    dots += `<circle cx="${c + 0.5}" cy="${r + 0.5}" r="0.1"/>`;
  }
  const hatch = bad
    .map((j) => `<rect x="${cells[j][1] + g}" y="${cells[j][0] + g}" width="${s}" height="${s}" rx="0.16" fill="url(#cal-hatch)"/>`)
    .join('');
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <g fill="${L.PIECES[i].color}">${body}</g>
    ${plain ? '' : `<g fill="rgb(0 0 0 / 0.18)">${dots}</g>${hatch}`}</svg>`;
}

const shapeOf = (i) => L.shape(i, state.pieces[i].rot, state.pieces[i].flip);

function render() {
  const tg = L.targets(state.date);
  cellEls.forEach((el, k) => el?.classList.toggle('target', tg.includes(k)));
  order = order.filter((i) => state.pieces[i].at);
  state.pieces.forEach((p, i) => p.at && !order.includes(i) && order.push(i));

  // Board pieces.
  const { bad, covers } = L.analyze(state);
  piecesLayer.textContent = '';
  for (const i of order) {
    const cells = shapeOf(i);
    const { w, h } = L.size(cells);
    const el = document.createElement('div');
    el.className = 'piece';
    el.dataset.piece = i;
    el.classList.toggle('sel', sel === i);
    el.style.width = `calc(var(--cell) * ${w})`;
    el.style.height = `calc(var(--cell) * ${h})`;
    at(el, ...state.pieces[i].at);
    el.innerHTML = pieceSvg(i, cells, { bad: bad[i] });
    piecesLayer.append(el);
  }

  // The date's cells, over the pieces.
  const covered = new Set();
  covers.forEach((js, i) => js.forEach((j) => {
    const [r, c] = L.cellsOf(state, i)[j];
    covered.add(r * L.W + c);
  }));
  marksLayer.textContent = '';
  for (const k of tg) {
    const m = document.createElement('div');
    m.className = 'mark';
    m.classList.toggle('covered', covered.has(k));
    at(m, Math.floor(k / L.W), k % L.W);
    marksLayer.append(m);
  }

  renderTray();
  renderTop();
  renderOverlay();
}

function renderTray() {
  const keepScroll = tray.scrollLeft;
  tray.textContent = '';
  state.pieces.forEach((p, i) => {
    if (p.at) return;
    const cells = shapeOf(i);
    const { w, h } = L.size(cells);
    const it = document.createElement('div');
    it.className = 'tray-item';
    it.dataset.piece = i;
    it.classList.toggle('sel', sel === i);
    it.innerHTML = pieceSvg(i, cells);
    const svg = it.firstElementChild;
    svg.style.width = `calc(var(--unit) * ${w})`;
    svg.style.height = `calc(var(--unit) * ${h})`;
    tray.append(it);
  });
  if (!tray.children.length) {
    const e = document.createElement('p');
    e.className = 'tray-empty';
    e.textContent = state.solved ? 'Résolu!' : 'Toutes les pièces sont sur le calendrier.';
    tray.append(e);
  }
  tray.scrollLeft = keepScroll;
}

function renderTop() {
  const dl = $('date');
  dl.textContent = L.label(state.date);
  dl.classList.toggle('today', state.date === today);
  dl.classList.toggle('done', !!save.solved[state.date]);
  $('next').disabled = state.date >= L.addDays(today, 366);
  $('solved').textContent = Object.keys(save.solved).length;
  $('time').textContent = fmt(state.ms);
  $('rot').disabled = $('flip').disabled = sel === null || state.solved;
  $('hint').disabled = state.solved;
}

function fmt(ms) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60));
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm.padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

function renderOverlay() {
  const ov = $('overlay');
  if (!(state.solved && showOverlay)) return (ov.hidden = true);
  $('overlay-title').textContent = 'Résolu!';
  const hints = state.hints ? ` · ${state.hints} indice${state.hints > 1 ? 's' : ''}` : '';
  $('overlay-text').textContent = `${L.label(state.date)} en ${fmt(state.ms)}${hints}`;
  $('overlay-actions').innerHTML = '<button class="btn btn-primary" data-act="close">Voir le calendrier</button>';
  ov.hidden = false;
}

function say(text) {
  $('msg').textContent = text;
}

// ---- Actions -----------------------------------------------------------------

function update(next, { top } = {}) {
  const wasSolved = state.solved;
  state = next;
  if (top != null) order = [...order.filter((k) => k !== top), top];
  if (state.solved && !wasSolved) {
    sel = null;
    showOverlay = true;
    say('Résolu! Revenez demain pour une nouvelle date.');
  }
  persist();
  render();
}

function turn(i) {
  if (i === null || state.solved) return;
  sel = i;
  update(L.rotate(state, i), { top: i });
}

function mirror(i) {
  if (i === null || state.solved) return;
  sel = i;
  update(L.flip(state, i), { top: i });
}

function goTo(date) {
  persist();
  state = boardFor(date);
  sel = null;
  order = [];
  showOverlay = false;
  say(state.solved ? 'Résolu. Votre calendrier est ci-dessous.' : 'Glissez les pièces sur le calendrier. Touchez-en une pour la choisir.');
  render();
}

function reset() {
  if (state.solved || !state.pieces.some((p) => p.at)) return;
  if (!confirm('Remettre toutes les pièces dans le plateau?')) return;
  sel = null;
  update({ ...state, pieces: state.pieces.map((p) => ({ ...p, at: null })), moves: state.moves + 1 });
}

/**
 * Hint: find a solution that keeps the pieces already well placed, and put one more piece
 * in its place. If none keeps them all, send back the one piece that is in the way.
 */
function hint() {
  if (state.solved) return;
  const { bad, covers } = L.analyze(state);
  const good = state.pieces.map((_, i) => i).filter((i) => state.pieces[i].at && !bad[i].length && !covers[i].length);
  if (!L.solve(state.date)) return say('Désolé, cette date n’a pas de solution : ça arrive quelques jours par année.');
  let sol = L.solve(state.date, state, good);
  if (!sol) {
    const wrong = good.find((j) => L.solve(state.date, state, good.filter((k) => k !== j)));
    let next = { ...state, hints: state.hints + 1 };
    if (wrong !== undefined) {
      next = L.unplace(next, wrong);
      sel = wrong;
      say('Indice : cette pièce ne pouvait pas rester là. Elle est retournée dans le plateau.');
    } else {
      next = { ...next, pieces: next.pieces.map((p) => ({ ...p, at: null })), moves: next.moves + 1 };
      sel = null;
      say('Indice : aucune solution ne garde ces pièces. Elles sont toutes retournées dans le plateau.');
    }
    return update(next);
  }
  // Place the missing piece of the solution that sits highest on the board.
  const missing = sol
    .map((p, i) => ({ i, p }))
    .filter(({ i }) => !good.includes(i))
    .sort((a, b) => a.p.at[0] - b.p.at[0] || a.p.at[1] - b.p.at[1]);
  const { i, p } = missing[0];
  let next = { ...state, hints: state.hints + 1 };
  next = { ...next, pieces: next.pieces.map((q, k) => (k === i ? { ...p } : q)), moves: next.moves + 1 };
  // Anything not in the solution that is in the way goes back to the tray.
  const taken = new Set(L.cellsOf(next, i).map(([r, c]) => `${r},${c}`));
  next.pieces.forEach((_, k) => {
    if (k !== i && !good.includes(k) && L.cellsOf(next, k)?.some(([r, c]) => taken.has(`${r},${c}`)))
      next = L.unplace(next, k);
  });
  next = L.place(next, i, ...p.at); // re-check for "solved"
  next.moves -= 1;
  sel = i;
  say('Indice : une pièce placée.');
  update(next, { top: i });
  piecesLayer.querySelector(`[data-piece="${i}"]`)?.classList.add('hinted');
}

// ---- Dragging ------------------------------------------------------------------
//
// Tray (a carousel): a sideways drag scrolls it, with a mouse too; any other drag takes
// the piece under the finger, and so does a scroll that leaves the tray towards the board.
// When every piece fits (wide screens wrap the tray in rows), any drag takes the piece.
// Board: drag a piece to move it. A dragged piece lands where it is shown when let go: on
// the board if any of its cells is over the board, else back in the tray. Dragging a piece
// selects it.

const START = 8; // px before a touch becomes a drag
let drag = null;

function cellPx() {
  return board.getBoundingClientRect().width / L.W;
}

function startDrag(e) {
  const d = drag;
  const cells = shapeOf(d.i);
  const { w, h } = L.size(cells);
  const cp = cellPx();
  if (d.from === 'board') {
    const r = d.src.getBoundingClientRect();
    d.offX = d.x0 - r.left;
    d.offY = d.y0 - r.top;
  } else {
    d.offX = (w * cp) / 2; // centred over the finger, lifted above it
    d.offY = h * cp + cp * 0.3;
  }
  d.cells = cells;
  d.cp = cp;
  d.ghost = document.createElement('div');
  d.ghost.className = 'ghost';
  d.ghost.style.width = `${w * cp}px`;
  d.ghost.style.height = `${h * cp}px`;
  d.ghost.innerHTML = pieceSvg(d.i, cells);
  document.body.append(d.ghost);
  d.snap = document.createElement('div');
  d.snap.className = 'snap';
  d.snap.style.width = `calc(var(--cell) * ${w})`;
  d.snap.style.height = `calc(var(--cell) * ${h})`;
  d.snap.innerHTML = pieceSvg(d.i, cells, { plain: true });
  d.snap.hidden = true;
  marksLayer.append(d.snap);
  d.src.classList.add('lifted');
  d.started = true;
  sel = d.i;
  moveDrag(e);
}

function moveDrag(e) {
  const d = drag;
  const left = e.clientX - d.offX;
  const top = e.clientY - d.offY;
  d.ghost.style.transform = `translate(${left}px, ${top}px)`;
  const b = board.getBoundingClientRect();
  d.r = Math.round((top - b.top) / d.cp);
  d.c = Math.round((left - b.left) / d.cp);
  d.on = d.cells.some(([r, c]) => L.isCell(r + d.r, c + d.c));
  d.snap.hidden = !d.on;
  if (d.on) at(d.snap, d.r, d.c);
}

function endDrag(cancelled) {
  const d = drag;
  drag = null;
  d.ghost?.remove();
  d.snap?.remove();
  d.src.classList.remove('lifted');
  if (cancelled) return render();
  if (d.on) update(L.place(state, d.i, d.r, d.c), { top: d.i });
  else if (state.pieces[d.i].at) update(L.unplace(state, d.i));
  else render();
}

function onDown(e) {
  if (drag || state.solved || e.button > 0) return;
  const src = e.target.closest('[data-piece]');
  const inTray = !!e.target.closest('#tray');
  if (!src && !inTray) return;
  stopGlide();
  drag = { i: src ? +src.dataset.piece : null, src, from: inTray ? 'tray' : 'board', id: e.pointerId,
    x0: e.clientX, y0: e.clientY, started: false, scroll: false };
  e.preventDefault();
}

// ---- Tray scrolling (by hand, so a mouse can do it and a piece can be pulled out) ----

let glide = 0;
function stopGlide() {
  cancelAnimationFrame(glide);
  glide = 0;
}
function scrollTray(e) {
  const d = drag;
  const now = performance.now();
  const x = e.clientX;
  if (d.lastT) d.v = (d.lastX - x) / Math.max(1, now - d.lastT); // px per ms, + = to the right
  d.lastX = x;
  d.lastT = now;
  tray.scrollLeft = d.left0 - (x - d.x0);
}
function glideTray(v) {
  let last = performance.now();
  const step = (now) => {
    const dt = now - last;
    last = now;
    tray.scrollLeft += v * dt;
    v *= Math.pow(0.995, dt);
    glide = Math.abs(v) > 0.02 ? requestAnimationFrame(step) : 0;
  };
  if (Math.abs(v) > 0.1) glide = requestAnimationFrame(step);
}

/** Is the pointer out of the tray, on the side where the board is? */
function towardsBoard(e) {
  const t = tray.getBoundingClientRect();
  const b = board.getBoundingClientRect();
  const M = 6;
  if (b.bottom <= t.top) return e.clientY < t.top - M;
  if (b.top >= t.bottom) return e.clientY > t.bottom + M;
  if (b.left >= t.right) return e.clientX > t.right + M;
  if (b.right <= t.left) return e.clientX < t.left - M;
  return false;
}

function onMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.started) {
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    if (!drag.scroll) {
      if (Math.hypot(dx, dy) < START) return;
      const scrolls = tray.scrollWidth > tray.clientWidth + 1;
      if (drag.from === 'tray' && (drag.i === null || (scrolls && Math.abs(dx) > Math.abs(dy)))) {
        drag.scroll = true;
        drag.left0 = tray.scrollLeft;
        drag.x0 = e.clientX;
      } else return startDrag(e);
    }
    scrollTray(e);
    // A scroll that leaves the tray towards the board takes the piece it started on.
    if (drag.i !== null && towardsBoard(e)) startDrag(e);
    return;
  }
  moveDrag(e);
}

function onUp(e) {
  if (!drag || e.pointerId !== drag.id) return;
  if (drag.started) return endDrag(false);
  const { i, from, scroll, v = 0, lastT = 0 } = drag;
  drag = null;
  if (scroll) return glideTray(performance.now() - lastT < 80 ? v : 0);
  if (i === null) return;
  // On the board, a first tap only selects the piece (then Rotate / Flip); tapping the
  // selected piece again turns it. In the tray a tap turns it at once.
  if (from === 'board' && sel !== i) {
    sel = i;
    render();
  } else turn(i);
}

function onCancel(e) {
  if (!drag || e.pointerId !== drag.id) return;
  if (drag.started) endDrag(true);
  else drag = null;
}

board.addEventListener('pointerdown', onDown);
tray.addEventListener('pointerdown', onDown);
addEventListener('pointermove', onMove);
addEventListener('pointerup', onUp);
addEventListener('pointercancel', onCancel);
// iOS: no page scroll or rubber band (the tray scrolls by hand, above).
document.addEventListener(
  'touchmove',
  (e) => {
    e.preventDefault();
  },
  { passive: false },
);

// A mouse wheel scrolls the tray sideways.
tray.addEventListener(
  'wheel',
  (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    tray.scrollLeft += e.deltaY;
    e.preventDefault();
  },
  { passive: false },
);

// Tap on an empty spot of the board: unselect.
board.addEventListener('click', (e) => {
  if (!e.target.closest('[data-piece], .overlay') && sel !== null) {
    sel = null;
    render();
  }
});

$('rot').addEventListener('click', () => turn(sel));
$('flip').addEventListener('click', () => mirror(sel));
$('prev').addEventListener('click', () => goTo(L.addDays(state.date, -1)));
$('next').addEventListener('click', () => goTo(L.addDays(state.date, 1)));
$('date').addEventListener('click', () => state.date !== today && goTo(today));
$('reset').addEventListener('click', reset);
$('hint').addEventListener('click', hint);
$('overlay-actions').addEventListener('click', (e) => {
  if (e.target.closest('button')?.dataset.act === 'close') {
    showOverlay = false;
    render();
  }
});
keys({
  r: () => turn(sel),
  f: () => mirror(sel),
  ArrowLeft: () => goTo(L.addDays(state.date, -1)),
  ArrowRight: () => goTo(L.addDays(state.date, 1)),
});

// ---- Clock -------------------------------------------------------------------
// Counts while the page is visible and the puzzle is started and not solved.

setInterval(() => {
  if (document.visibilityState !== 'visible' || state.solved || state.moves === 0) return;
  state = { ...state, ms: state.ms + 1000 };
  $('time').textContent = fmt(state.ms);
  if (state.ms % 10000 === 0) persist();
}, 1000);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') return persist();
  // Back after midnight on an untouched page: move on to the new day.
  const now = L.dateKey();
  if (now !== today) {
    const wasToday = state.date === today;
    today = now;
    if (wasToday && state.moves === 0) goTo(today);
    else renderTop();
  }
});

// ---- Start -------------------------------------------------------------------

persist();
render();
trackSession(GAME_ID);
startShell({
  help: {
    title: 'Comment jouer à Calendula',
    html: `<p>Couvrez tout le calendrier avec les dix pièces, en ne laissant voir que le
      <b>mois</b>, le <b>jour</b> et le <b>jour de la semaine</b> d’aujourd’hui (les cases en
      pointillé). Une nouvelle date, c’est un nouveau casse-tête (de très rares dates n’ont pas de
      solution : Indice vous le dira).</p>
      <ul>
        <li><b>Prendre une pièce</b> : tirez-la vers le haut hors du plateau du bas. Faites
          glisser le plateau de côté pour voir toutes les pièces.</li>
        <li><b>La déplacer</b> : glissez-la sur le calendrier. Sortez-la du calendrier pour la
          renvoyer dans le plateau.</li>
        <li><b>La choisir</b> : touchez une pièce sur le calendrier (elle s’allume). La dernière
          pièce touchée reste choisie.</li>
        <li><b>La tourner</b> : <b>↻ Tourner</b>, ou touchez encore la pièce choisie. Dans le
          plateau, une touche la tourne.</li>
        <li><b>La retourner</b> : <b>⇋ Retourner</b> retourne la pièce choisie.</li>
        <li>Les cases hachurées dépassent du calendrier ou chevauchent une autre pièce :
          corrigez-les pour finir.</li>
        <li>Coincé? <b>Indice</b> place une pièce pour vous. ‹ › changent la date ; touchez la
          date pour revenir à aujourd’hui. <b>Vider</b> remet toutes les pièces dans le plateau.</li>
        <li>Sur un ordinateur : R tourne, F retourne, ← → changent la date.</li>
      </ul>
      <p>Votre calendrier est enregistré après chaque coup. Le chrono tourne pendant que vous jouez.</p>`,
  },
  beforeReload: persist,
});
