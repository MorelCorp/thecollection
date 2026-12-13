// Shapes: page controller. Input, drawing (canvas) and saving; the rules are in logic.js.
// Kit reference: docs/new-game.md.

import * as L from './logic.js';
import { gameStore } from '../../js/store.js';
import { startShell, trackSession } from '../../js/shell.js';
import { gestures, keys, holdRepeat } from '../../js/input.js';
import { loop } from '../../js/loop.js';

const GAME_ID = 'shapes';

// Saved as tc:game:shapes. Bump `version` and add a migration if this shape changes
// (AGENTS.md, "Saves"). Released saves must keep loading forever.
const store = gameStore(GAME_ID, {
  version: 1,
  defaults: () => ({ game: null, best: 0, bestLines: 0, gamesPlayed: 0 }),
  migrations: {},
});

const $ = (id) => document.getElementById(id);

// The look: soft glass beads, one colour per kind of shape.
const COLORS = [null, '#ff5d8f', '#38d9a9', '#ff922b', '#4dabf7', '#ffd43b', '#9775fa', '#a9e34b'];

let save = store.load();
let state;
let bestAtStart = save.best;

function startGame() {
  save.gamesPlayed += 1;
  bestAtStart = save.best;
  return L.newGame();
}

/** Save now: after every locked shape, on pause, and when the app is hidden. */
function persist() {
  save.game = state;
  save.best = Math.max(save.best, state.score);
  save.bestLines = Math.max(save.bestLines, state.lines);
  store.save(save);
}

// ---- Drawing -----------------------------------------------------------------

const well = $('well');
const wctx = well.getContext('2d');
const nextCv = $('next');
const nctx = nextCv.getContext('2d');
let cell = 20; // CSS px of one square, from the layout

function fitCanvas(cv, ctx) {
  const r = cv.getBoundingClientRect();
  const dpr = devicePixelRatio || 1;
  cv.width = Math.round(r.width * dpr);
  cv.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return r;
}

function resize() {
  const r = fitCanvas(well, wctx);
  cell = r.width / L.COLS;
  fitCanvas(nextCv, nctx);
  draw();
}

function roundRect(ctx, x, y, w, h, rad) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rad);
}

/** One square of a shape at pixel x, y (size s), as a glossy bead. */
function bead(ctx, x, y, s, kind, alpha = 1) {
  const pad = s * 0.07;
  const w = s - 2 * pad;
  ctx.globalAlpha = alpha;
  const g = ctx.createLinearGradient(x, y, x + s, y + s);
  g.addColorStop(0, shade(COLORS[kind], 0.35));
  g.addColorStop(1, COLORS[kind]);
  ctx.fillStyle = g;
  roundRect(ctx, x + pad, y + pad, w, w, s * 0.3);
  ctx.fill();
  ctx.fillStyle = 'rgb(255 255 255 / 0.35)'; // highlight
  roundRect(ctx, x + s * 0.24, y + s * 0.18, s * 0.3, s * 0.14, s * 0.07);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Mix a #rrggbb colour with white by t (0..1). */
function shade(hex, t) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v) => Math.round(v + (255 - v) * t);
  return `rgb(${mix(n >> 16)} ${mix((n >> 8) & 255)} ${mix(n & 255)})`;
}

function draw() {
  const w = cell * L.COLS;
  const h = cell * L.ROWS;
  wctx.clearRect(0, 0, w, h);
  // Faint dots where the squares go.
  wctx.fillStyle = 'rgb(255 255 255 / 0.07)';
  for (let r = 0; r < L.ROWS; r++)
    for (let c = 0; c < L.COLS; c++) {
      wctx.beginPath();
      wctx.arc((c + 0.5) * cell, (r + 0.5) * cell, cell * 0.07, 0, Math.PI * 2);
      wctx.fill();
    }

  const clearing = state.clearing;
  const p = clearing ? Math.min(1, clearing.ms / L.CLEAR_MS) : 0;
  for (let r = 0; r < L.ROWS; r++) {
    const going = clearing?.rows.includes(r);
    for (let c = 0; c < L.COLS; c++) {
      const k = state.board[r * L.COLS + c];
      if (!k) continue;
      if (going) {
        // Full rows shrink to their centre and fade.
        const s = cell * (1 - p);
        bead(wctx, c * cell + (cell - s) / 2, r * cell + (cell - s) / 2, s, k, 1 - p * 0.5);
      } else bead(wctx, c * cell, r * cell, cell, k);
    }
    if (going) {
      wctx.fillStyle = `rgb(255 255 255 / ${0.55 * (1 - p)})`;
      roundRect(wctx, 2, r * cell + 2, w - 4, cell - 4, cell * 0.3);
      wctx.fill();
    }
  }

  if (state.piece && !state.over) {
    // The shadow: where the shape will land.
    const gy = L.landingY(state);
    wctx.strokeStyle = COLORS[state.piece.k];
    wctx.lineWidth = Math.max(1.5, cell * 0.08);
    wctx.globalAlpha = 0.55;
    for (const [c, r] of L.cellsOf({ ...state.piece, y: gy })) {
      if (r < 0) continue;
      roundRect(wctx, c * cell + cell * 0.14, r * cell + cell * 0.14, cell * 0.72, cell * 0.72, cell * 0.24);
      wctx.stroke();
    }
    wctx.globalAlpha = 1;
    for (const [c, r] of L.cellsOf(state.piece)) if (r >= 0) bead(wctx, c * cell, r * cell, cell, state.piece.k);
  }

  drawNext();
}

function drawNext() {
  const r = nextCv.getBoundingClientRect();
  nctx.clearRect(0, 0, r.width, r.height);
  const s = r.width / 4.4; // a preview square
  L.upcoming(state).forEach((k, i) => {
    const cells = L.SHAPES[k][0];
    const xs = cells.map(([x]) => x);
    const ys = cells.map(([, y]) => y);
    const cw = Math.max(...xs) - Math.min(...xs) + 1;
    const ch = Math.max(...ys) - Math.min(...ys) + 1;
    const ox = (r.width - cw * s) / 2 - Math.min(...xs) * s;
    const oy = i * (r.height / 3) + (r.height / 3 - ch * s) / 2 - Math.min(...ys) * s;
    const size = i === 0 ? s : s * 0.85;
    for (const [x, y] of cells) bead(nctx, ox + x * s, oy + y * s, size, k, i === 0 ? 1 : 0.7);
  });
}

function renderChrome() {
  $('score').textContent = state.score;
  $('best').textContent = Math.max(save.best, state.score);
  $('level').textContent = state.level;
  $('lines').textContent = state.lines;
  $('pause').textContent = state.paused ? 'Reprendre' : 'Pause';
  $('pause').disabled = state.over;
  renderOverlay();
}

function renderOverlay() {
  const ov = $('overlay');
  const actions = $('overlay-actions');
  if (state.over) {
    const best = state.score > bestAtStart && state.score > 0;
    $('overlay-title').textContent = 'Partie terminée';
    $('overlay-text').textContent = `${best ? 'Nouveau record! ' : ''}Score : ${state.score} · ${state.lines} ligne${state.lines > 1 ? 's' : ''}`;
    actions.innerHTML = '<button class="btn btn-primary" data-act="new">Nouvelle partie</button>';
    ov.hidden = false;
  } else if (state.paused) {
    $('overlay-title').textContent = 'En pause';
    $('overlay-text').textContent = `Niveau ${state.level} · ${state.lines} ligne${state.lines > 1 ? 's' : ''}`;
    actions.innerHTML = '<button class="btn btn-primary" data-act="resume">Reprendre</button>';
    ov.hidden = false;
  } else {
    ov.hidden = true;
  }
}

function showGain(n) {
  const add = document.createElement('span');
  add.className = 'score-add';
  add.textContent = `+${n}`;
  add.addEventListener('animationend', () => add.remove());
  $('score-box').append(add);
}

// ---- Game flow ---------------------------------------------------------------

/** Take a new state; save and redraw what changed. */
function update(next) {
  if (next === state) return;
  const prev = state;
  state = next;
  const rowsFull = state.clearing && !prev.clearing;
  if (rowsFull) showGain(state.score - prev.score);
  if (rowsFull || state.pieces !== prev.pieces || state.over !== prev.over) persist(); // a shape locked
  if (state.over && !prev.over) frames.stop();
  draw();
  renderChrome();
}

const frames = loop((dt) => update(L.tick(state, dt)), {
  onHide() {
    pause(true);
  },
});

function pause(on) {
  if (state.over) return;
  update(L.setPaused(state, on));
  persist();
  if (on) frames.stop();
  else frames.start();
}

function newGame(ask = true) {
  if (ask && !state.over && state.pieces > 1) {
    pause(true);
    if (!confirm('Commencer une nouvelle partie? Celle-ci sera perdue.')) return;
  }
  state = startGame();
  persist();
  draw();
  renderChrome();
  frames.start();
}

// ---- Input -------------------------------------------------------------------

const act = {
  left: () => update(L.shift(state, -1)),
  right: () => update(L.shift(state, 1)),
  turn: () => update(L.rotate(state, 1)),
  turnBack: () => update(L.rotate(state, -1)),
  down: () => update(L.softDrop(state)),
  drop: () => update(L.hardDrop(state)),
};

gestures($('play'), {
  step: () => cell,
  onStep(dx, dy) {
    if (dx) act[dx < 0 ? 'left' : 'right']();
    if (dy > 0) act.down();
  },
  onTap: act.turn,
  onSwipe(dir) {
    if (dir === 'down') act.drop();
  },
});

keys({
  ArrowLeft: act.left,
  ArrowRight: act.right,
  ArrowUp: act.turn,
  x: act.turn,
  z: act.turnBack,
  ArrowDown: act.down,
  ' ': act.drop,
  p: () => pause(!state.paused),
  Escape: () => pause(true),
});

holdRepeat($('c-left'), act.left);
holdRepeat($('c-right'), act.right);
holdRepeat($('c-down'), act.down, { delay: 120, every: 45 });
for (const [id, fn] of [['c-turn', act.turn], ['c-drop', act.drop]]) {
  $(id).addEventListener('pointerdown', (e) => {
    e.preventDefault();
    fn();
  });
}

$('pause').addEventListener('click', () => pause(!state.paused));
$('new').addEventListener('click', () => newGame());
$('overlay-actions').addEventListener('click', (e) => {
  const a = e.target.closest('button')?.dataset.act;
  if (a === 'new') newGame(false);
  if (a === 'resume') pause(false);
});
addEventListener('resize', resize);

// ---- Start -------------------------------------------------------------------

if (L.isValidState(save.game) && !save.game.over) {
  state = L.setPaused(save.game, true); // a saved game waits for Resume
} else {
  state = startGame();
}
persist();
resize();
renderChrome();
if (!state.paused) frames.start();
trackSession(GAME_ID);
startShell({
  help: {
    title: 'Comment jouer à Formes',
    html: `<p>Des formes de quatre carrés tombent dans le puits. Déplacez-les et tournez-les pour
      remplir des lignes entières : une ligne pleine disparaît et le reste descend.</p>
      <ul>
        <li><strong>Glissez</strong> à gauche ou à droite sur le puits pour déplacer la forme,
          d’une case par case parcourue.</li>
        <li><strong>Touchez</strong> pour tourner la forme. <strong>Glissez vers le bas</strong> pour
          la faire descendre, <strong>donnez un coup vers le bas</strong> pour la lâcher d’un coup.</li>
        <li>Les boutons font pareil : ◀ ▶ déplacer, ⟳ tourner, ▼ descendre, ⤓ lâcher.
          Clavier : flèches, Z/X pour tourner, espace pour lâcher, P pour la pause.</li>
        <li>Le contour montre où la forme va atterrir. Une forme posée peut encore glisser
          pendant une demi-seconde.</li>
        <li>Les lignes rapportent 100, 300, 500 ou 800 points pour 1 à 4 à la fois, multipliés par
          le niveau. Toutes les 10 lignes, le niveau monte et les formes tombent plus vite.</li>
        <li>La partie se termine quand les formes s’empilent jusqu’en haut.</li>
      </ul>
      <p>Quitter l’app met la partie en pause. Elle est enregistrée et vous attend.</p>`,
  },
  beforeReload: persist,
});
