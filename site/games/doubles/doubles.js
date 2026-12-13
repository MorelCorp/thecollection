// Doubles: page controller. Input (swipes, arrow keys), rendering and saving.

import * as G from './logic.js';
import { createGoo, pairLobes } from './goo.js';
import { wantsDarkText, DARK_TEXT, LIGHT_TEXT } from './colors.js';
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

const goo = createGoo($('goo'));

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
  el.innerHTML = `<div class="tile-inner"><span>${t.v}</span></div>`;
  place(el, t);
  tilesEl.append(el);
  els.set(t.id, el);
}

const looks = new Map(); // tile value -> {bg, fg}, as styled by doubles.css

/** The colours of a tile of value v (read from the stylesheet with a hidden probe). */
function lookOf(v) {
  if (!looks.has(v)) {
    const probe = document.createElement('div');
    probe.className = 'tile' + (v > G.GOAL ? ' super' : '');
    probe.dataset.v = v;
    probe.style.visibility = 'hidden';
    probe.innerHTML = '<div class="tile-inner"></div>';
    tilesEl.append(probe);
    const cs = getComputedStyle(probe.firstElementChild);
    looks.set(v, { bg: cs.backgroundColor, fg: cs.color });
    probe.remove();
  }
  return looks.get(v);
}

// ---- Page background ---------------------------------------------------------
// The page takes the colour of the highest tile on the board. When a merge makes a
// new highest tile, the new colour spreads from that tile as a circle, while the
// merged tile pops back. Text on the page turns dark on light colours.

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let bgValue = null;
let wave = null; // { el, look } the circle spreading right now

function pageLook(v) {
  const { bg } = lookOf(v);
  const dark = wantsDarkText(bg);
  return {
    bg,
    fg: dark ? DARK_TEXT : LIGHT_TEXT,
    muted: dark ? 'rgb(20 22 31 / 0.68)' : 'rgb(238 240 247 / 0.68)',
  };
}

function paintPage(look) {
  document.body.style.backgroundColor = look.bg;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', look.bg);
}

/** Give the page the colour of tile value v; spread it from `origin` ({x, y}) if given. */
function setBackground(v, origin) {
  if (v === bgValue) return;
  bgValue = v;
  const look = pageLook(v);
  const body = document.body.style;
  body.setProperty('--page-fg', look.fg);
  body.setProperty('--page-muted', look.muted);
  if (wave) {
    // A circle still spreading: land it now.
    wave.el.remove();
    paintPage(wave.look);
    wave = null;
  }
  if (!origin || reduceMotion.matches || !Element.prototype.animate) return paintPage(look);

  const el = document.createElement('div');
  el.className = 'bg-wave';
  el.style.backgroundColor = look.bg;
  document.body.append(el);
  const { x, y } = origin;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const anim = el.animate(
    [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${r}px at ${x}px ${y}px)` }],
    { duration: 480, easing: 'cubic-bezier(0.25, 0.7, 0.3, 1)' },
  );
  const mine = { el, look };
  wave = mine;
  anim.finished.then(
    () => {
      if (wave !== mine) return;
      paintPage(look);
      el.remove();
      wave = null;
    },
    () => {},
  );
}

/** Draw the board from scratch, without animation. */
function renderAll() {
  settle();
  goo.clear();
  tilesEl.replaceChildren();
  els.clear();
  for (const t of state.tiles) makeTile(t);
  setBackground(G.maxTile(state.tiles));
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
    $('overlay-title').textContent = '2048 atteint!';
    $('overlay-text').textContent = `Score : ${state.score}. Continuer pour faire mieux?`;
    actions.innerHTML = `<button class="btn btn-primary" data-act="keep">Continuer</button>
      <button class="btn" data-act="new">Nouvelle partie</button>`;
    ov.hidden = false;
  } else if (state.over) {
    $('overlay-title').textContent = 'Plus aucun coup possible';
    $('overlay-text').textContent = `Score : ${state.score} · meilleure tuile : ${G.maxTile(state.tiles)}`;
    actions.innerHTML = `<button class="btn btn-primary" data-act="new">Nouvelle partie</button>
      ${save.prev ? '<button class="btn" data-act="undo">Annuler</button>' : ''}`;
    ov.hidden = false;
  } else {
    ov.hidden = true;
  }
}

// ---- Motion ------------------------------------------------------------------
// A move is shown as a timeline k = squares travelled (0 .. the longest trip).
// Each tile moves min(k, its own trip), so it stops where the move leaves it.
// Dragging sets k from the finger; releasing, cancelling or a key animates k.
// Merging pairs are drawn by goo.js as one soft body while they come together.

const MS_PER_SQUARE = 42; // slide speed
let motion = null; // the move being shown: { dir, axis, sign, res, dest, pairs, m, k, kmax }
let anim = null; // { raf, to, done }

/** Board measures in pixels: tile, tile + gap, gap, inner size. */
function metrics() {
  const board = $('board').getBoundingClientRect().width;
  const size = tilesEl.getBoundingClientRect().width;
  const gap = (board - size) / 2;
  return { size, gap, cell: (size - 3 * gap) / 4, step: (size + gap) / 4 };
}

const trip = (t, d) => Math.abs(d.r - t.r) + Math.abs(d.c - t.c);

/** Prepare to show a move in `dir` (computed now, applied by finishMove). */
function beginMotion(dir) {
  const res = G.play(state, dir);
  const axis = dir === 'left' || dir === 'right' ? 'x' : 'y';
  const sign = dir === 'right' || dir === 'down' ? 1 : -1;
  const m = metrics();
  const dest = new Map(res.state.tiles.map((t) => [t.id, t]));
  for (const g of res.ghosts) dest.set(g.id, g);
  const byId = new Map(state.tiles.map((t) => [t.id, t]));
  goo.resize(m.size, m.cell);
  const pairs = res.pairs.map((p) => {
    const elA = els.get(p.a);
    const elB = els.get(p.b);
    const fx = goo.addPair(byId.get(p.a).v, getComputedStyle(elA.firstElementChild), lookOf(p.v));
    elA.style.visibility = elB.style.visibility = 'hidden';
    return { ...p, A: byId.get(p.a), B: byId.get(p.b), elA, elB, fx };
  });
  const kmax = Math.max(0, ...state.tiles.map((t) => trip(t, dest.get(t.id) ?? t)));
  motion = { dir, axis, sign, res, dest, pairs, m, k: 0, kmax };
  frame(0);
}

/** Show the move at k squares. */
function frame(k) {
  if (!motion) return;
  const { axis, sign, dest, pairs, m } = motion;
  motion.k = k;
  const at = (t) => {
    const d = dest.get(t.id) ?? t;
    const kk = Math.min(k, trip(t, d));
    return axis === 'x' ? { r: t.r, c: t.c + sign * kk } : { r: t.r + sign * kk, c: t.c };
  };
  for (const t of state.tiles) {
    const el = els.get(t.id);
    if (el) place(el, at(t));
  }
  for (const p of pairs) {
    const a = at(p.A);
    const b = at(p.B);
    const { lobes, squeeze } = pairLobes({
      axis,
      sign,
      pA: axis === 'x' ? a.c : a.r,
      pB: axis === 'x' ? b.c : b.r,
      q: axis === 'x' ? a.r : a.c,
      m,
    });
    p.fx.draw(lobes, squeeze);
  }
}

/** Drop the move being shown: tiles back where they are in the state. */
function dropMotion() {
  if (!motion) return;
  frame(0);
  for (const p of motion.pairs) {
    p.fx.remove();
    p.elA.style.visibility = p.elB.style.visibility = '';
  }
  motion = null;
}

/** Apply the move being shown: the pairs fuse, a new tile appears. */
function finishMove() {
  const { res, pairs, axis } = motion;
  motion = null;
  for (const p of pairs) {
    p.fx.remove();
    p.elA.remove();
    p.elB.remove();
    els.delete(p.a);
    els.delete(p.b);
  }
  save.prev = state;
  state = res.state;
  if (res.wonNow) save.wins += 1;
  persist();
  const fused = new Set(res.merged);
  for (const t of state.tiles) {
    const el = els.get(t.id);
    if (el) place(el, t);
    else makeTile(t, fused.has(t.id) ? `fuse fuse-${axis}` : t.id === res.spawned ? 'spawn' : '');
  }
  const top = G.maxTile(state.tiles);
  if (top > bgValue) {
    // A merge made a new highest tile: its colour spreads from it.
    const newTop = state.tiles.find((t) => t.v === top && fused.has(t.id));
    const rect = newTop && els.get(newTop.id).getBoundingClientRect();
    setBackground(top, rect && { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
  }
  if (res.gained) showGain(res.gained);
  renderChrome();
}

const easeOut = (u) => 1 - (1 - u) ** 3;
const easeInOut = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);

/** Animate the shown move from its current k to `to`, then call done. */
function animateTo(to, ease, done) {
  const from = motion.k;
  const dur = Math.min(150, Math.max(60, Math.abs(to - from) * MS_PER_SQUARE));
  const t0 = performance.now();
  const tick = (now) => {
    const u = Math.min(1, (now - t0) / dur);
    frame(from + (to - from) * ease(u));
    if (u < 1) anim.raf = requestAnimationFrame(tick);
    else {
      anim = null;
      done();
    }
  };
  anim = { raf: requestAnimationFrame(tick), to, done };
}

/** End any animation or drag right away (before a new input or a redraw). */
function settle() {
  if (anim) {
    const a = anim;
    anim = null;
    cancelAnimationFrame(a.raf);
    frame(a.to);
    a.done();
  }
  drag = null;
  dropMotion();
}

// ---- Actions -----------------------------------------------------------------

function move(dir) {
  settle();
  if (G.isPaused(state)) return;
  beginMotion(dir);
  if (!motion.res.moved) return dropMotion();
  animateTo(motion.kmax, easeInOut, finishMove);
}

function undo() {
  if (!save.prev) return;
  settle();
  state = save.prev;
  save.prev = null;
  persist();
  renderAll();
}

function newGame(ask = true) {
  if (ask && state.moves > 0 && !G.isPaused(state) && !confirm('Commencer une nouvelle partie? Celle-ci sera perdue.'))
    return;
  settle();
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
  if (!dir || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
  e.preventDefault();
  move(dir);
});

// Drags anywhere on the play area (not just on the board: easier one-handed).
// The tiles follow the finger: each one moves with it, 1:1, until it reaches the
// cell the move would take it to. Stop and they stop; drag back and they come
// back. On release the move carries on with its momentum when the finger is at least
// COMMIT squares from where it started, or still moving forward (a flick). The tiles
// slide back only when the drag was short and the finger stopped before letting go.
const COMMIT = 1.5; // squares
const AXIS_LOCK = 10; // px before the drag picks horizontal or vertical
const FLICK = 0.25; // px/ms along the move, at release, that counts as still moving
const FLICK_MIN = 6; // px: a flick this short (no axis chosen yet) still moves
const VEL_WINDOW = 90; // ms of recent pointer positions used for the release speed
let drag = null; // { id, x, y, axis, trail: [{ t, x, y }] }
const playEl = $('play');

/** Squares dragged along the locked axis, and the direction they mean. */
function dragAmount(e) {
  const v = drag.axis === 'x' ? e.clientX - drag.x : e.clientY - drag.y;
  const dir = drag.axis === 'x' ? (v > 0 ? 'right' : 'left') : v > 0 ? 'down' : 'up';
  return { squares: Math.abs(v) / metricsCache.step, dir };
}
let metricsCache = null;

playEl.addEventListener('pointerdown', (e) => {
  if (drag || e.target.closest('button')) return;
  settle(); // a move still sliding lands now
  if (G.isPaused(state)) return;
  metricsCache = metrics();
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null, trail: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }] };
  try {
    playEl.setPointerCapture(e.pointerId); // keep following outside the play area
  } catch {
    /* pointer already gone */
  }
});

playEl.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  drag.trail.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
  while (drag.trail.length > 2 && drag.trail[0].t < e.timeStamp - VEL_WINDOW) drag.trail.shift();
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < AXIS_LOCK) {
    // Back near the start: free to choose another axis.
    drag.axis = null;
    dropMotion();
    return;
  }
  drag.axis ??= Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
  const { squares, dir } = dragAmount(e);
  if (motion?.dir !== dir) {
    dropMotion();
    beginMotion(dir);
  }
  frame(squares);
});

/** Pointer speed (px/ms, x and y) over the last VEL_WINDOW ms; 0 if it had stopped. */
function releaseSpeed(e) {
  const t = e.timeStamp;
  const old = drag.trail.find((p) => p.t >= t - VEL_WINDOW);
  const dt = old ? t - old.t : 0;
  if (dt < 8) return { vx: 0, vy: 0 };
  return { vx: (e.clientX - old.x) / dt, vy: (e.clientY - old.y) / dt };
}

function endDrag(e, commit) {
  if (!drag || e.pointerId !== drag.id) return;
  const { vx, vy } = releaseSpeed(e);
  if (commit && !drag.axis) {
    // A quick flick that ended before the axis lock: move if it was fast enough.
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag = null;
    const horiz = Math.abs(dx) > Math.abs(dy);
    const d = horiz ? dx : dy;
    const v = horiz ? vx : vy;
    if (Math.abs(d) >= FLICK_MIN && Math.sign(v) === Math.sign(d) && Math.abs(v) >= FLICK)
      move(horiz ? (d > 0 ? 'right' : 'left') : d > 0 ? 'down' : 'up');
    return;
  }
  const amount = drag.axis ? dragAmount(e) : null;
  const sign = amount && (amount.dir === 'right' || amount.dir === 'down') ? 1 : -1;
  const forward = amount ? sign * (drag.axis === 'x' ? vx : vy) : 0;
  drag = null;
  if (!motion) return;
  if (commit && motion.res.moved && (amount.squares >= COMMIT || forward >= FLICK)) {
    animateTo(motion.kmax, easeOut, finishMove); // carry on to the end
  } else {
    animateTo(0, easeOut, dropMotion); // slide back
  }
}

playEl.addEventListener('pointerup', (e) => endDrag(e, true));
playEl.addEventListener('pointercancel', (e) => endDrag(e, false));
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
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('ready')));
trackSession(GAME_ID);
startShell({
  help: {
    title: 'Comment jouer à Doubles',
    html: `<p>Glissez vers le haut, le bas, la gauche ou la droite : toutes les tuiles vont aussi
      loin que possible dans ce sens. (Les flèches du clavier marchent aussi.)</p>
      <ul>
        <li>Deux tuiles portant le <strong>même nombre</strong> qui se rencontrent fusionnent en
          une tuile qui vaut leur somme : 2 + 2 = 4, 4 + 4 = 8…</li>
        <li>Après chaque coup, un nouveau 2 (parfois un 4) apparaît dans une case vide.</li>
        <li>Chaque fusion ajoute la valeur de la nouvelle tuile à votre <strong>score</strong>.</li>
        <li>Faites une tuile <strong>${G.GOAL}</strong> pour gagner, puis continuez si vous voulez.</li>
        <li>La partie se termine quand la grille est pleine et qu’aucune tuile ne touche sa pareille.</li>
      </ul>
      <p><strong>Annuler</strong> reprend votre dernier coup. La partie est enregistrée après chaque coup.</p>`,
  },
  beforeReload() {
    settle(); // a move still sliding lands before the reload
    persist();
  },
});
