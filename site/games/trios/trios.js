// Trios: page controller. Input, drawing (canvas) and saving; the rules are in logic.js.
// Kit reference: docs/new-game.md.

import * as L from './logic.js';
import { gameStore } from '../../js/store.js';
import { startShell, trackSession } from '../../js/shell.js';
import { gestures, keys, holdRepeat } from '../../js/input.js';
import { loop } from '../../js/loop.js';

const GAME_ID = 'trios';

// Saved as tc:game:trios. Bump `version` and add a migration if this shape changes
// (AGENTS.md, "Saves"). Released saves must keep loading forever.
const store = gameStore(GAME_ID, {
  version: 1,
  defaults: () => ({ game: null, best: 0, bestChain: 0, gamesPlayed: 0 }),
  migrations: {},
});

const $ = (id) => document.getElementById(id);

// The look: glowing tokens, each kind with its own colour *and* outline (easy to tell apart
// without colour too): circle, triangle, square, diamond, hexagon, star.
const COLORS = [null, '#ff7a59', '#ffc93c', '#3ddc97', '#4cc9f0', '#9d7bff', '#ff6fb5'];

let save = store.load();
let state;
let bestAtStart = save.best;

function startGame() {
  save.gamesPlayed += 1;
  bestAtStart = save.best;
  return L.newGame();
}

/** Save now: after every locked stack, on pause, and when the app is hidden. */
function persist() {
  save.game = state;
  save.best = Math.max(save.best, state.score);
  save.bestChain = Math.max(save.bestChain, state.bestChain);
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

/** Mix a #rrggbb colour with white by t (0..1). */
function shade(hex, t) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v) => Math.round(v + (255 - v) * t);
  return `rgb(${mix(n >> 16)} ${mix((n >> 8) & 255)} ${mix(n & 255)})`;
}

function polygon(ctx, cx, cy, R, n, turn = -Math.PI / 2, inner = 0) {
  ctx.beginPath();
  const pts = inner ? n * 2 : n;
  for (let i = 0; i < pts; i++) {
    const a = turn + (i * 2 * Math.PI) / pts;
    const r = inner && i % 2 ? inner : R;
    ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  ctx.closePath();
}

function outline(ctx, k, cx, cy, R) {
  if (k === 1) {
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.9, 0, Math.PI * 2);
  } else if (k === 2) polygon(ctx, cx, cy + R * 0.12, R * 1.05, 3);
  else if (k === 3) {
    ctx.beginPath();
    ctx.roundRect(cx - R * 0.8, cy - R * 0.8, R * 1.6, R * 1.6, R * 0.3);
  } else if (k === 4) polygon(ctx, cx, cy, R, 4);
  else if (k === 5) polygon(ctx, cx, cy, R * 0.95, 6, 0);
  else polygon(ctx, cx, cy + R * 0.05, R * 1.05, 5, -Math.PI / 2, R * 0.5);
}

/** A gem of kind k in the cell at pixel x, y (size s). */
function gem(ctx, x, y, s, k, { alpha = 1, scale = 1, glow = 0 } = {}) {
  const cx = x + s / 2;
  const cy = y + s / 2;
  const R = s * 0.42 * scale;
  if (R <= 0) return;
  ctx.globalAlpha = alpha;
  ctx.shadowColor = COLORS[k];
  ctx.shadowBlur = s * (0.18 + glow);
  const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R * 1.1);
  g.addColorStop(0, shade(COLORS[k], 0.55 + glow * 0.4));
  g.addColorStop(1, COLORS[k]);
  ctx.fillStyle = g;
  outline(ctx, k, cx, cy, R);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgb(255 255 255 / 0.4)'; // highlight
  ctx.beginPath();
  ctx.ellipse(cx - R * 0.28, cy - R * 0.36, R * 0.24, R * 0.12, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function draw() {
  const w = cell * L.COLS;
  const h = cell * L.ROWS;
  wctx.clearRect(0, 0, w, h);
  // Faint column guides.
  wctx.fillStyle = 'rgb(255 255 255 / 0.025)';
  for (let c = 0; c < L.COLS; c += 2) wctx.fillRect(c * cell, 0, cell, h);

  const clearing = state.clearing;
  const p = clearing ? Math.min(1, clearing.ms / L.CLEAR_MS) : 0;
  const going = new Set(clearing?.cells);
  for (let i = 0; i < state.board.length; i++) {
    const k = state.board[i];
    if (!k) continue;
    const x = (i % L.COLS) * cell;
    const y = Math.floor(i / L.COLS) * cell;
    if (going.has(i)) {
      // Matched gems swell, flash, then shrink away.
      const scale = p < 0.45 ? 1 + 0.25 * (p / 0.45) : 1.25 * (1 - (p - 0.45) / 0.55);
      gem(wctx, x, y, cell, k, { scale, glow: 0.6 });
    } else gem(wctx, x, y, cell, k);
  }
  if (clearing && clearing.chain > 1) {
    wctx.globalAlpha = 1 - p * 0.6;
    wctx.fillStyle = '#fff';
    wctx.font = `800 ${Math.round(cell * 0.75)}px -apple-system, 'Segoe UI', Roboto, sans-serif`;
    wctx.textAlign = 'center';
    wctx.shadowColor = '#ff7a59';
    wctx.shadowBlur = cell * 0.4;
    wctx.fillText(`Chaîne ×${clearing.chain}`, w / 2, h * 0.35 - p * cell);
    wctx.shadowBlur = 0;
    wctx.globalAlpha = 1;
  }

  if (state.piece && !state.over) {
    // Where the stack will land.
    const gy = L.landingY(state);
    wctx.strokeStyle = 'rgb(255 255 255 / 0.22)';
    wctx.lineWidth = 2;
    wctx.beginPath();
    wctx.roundRect(state.piece.x * cell + 3, gy * cell + 3, cell - 6, cell * 3 - 6, cell * 0.25);
    wctx.stroke();
    for (const [c, r, k] of L.cellsOf(state.piece)) if (r >= 0) gem(wctx, c * cell, r * cell, cell, k);
  }

  const r = nextCv.getBoundingClientRect();
  nctx.clearRect(0, 0, r.width, r.height);
  state.next.forEach((k, i) => gem(nctx, 0, i * r.width, r.width, k));
}

function renderChrome() {
  $('score').textContent = state.score;
  $('best').textContent = Math.max(save.best, state.score);
  $('level').textContent = state.level;
  $('gems').textContent = state.cleared;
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
    $('overlay-text').textContent = `${best ? 'Nouveau record! ' : ''}Score : ${state.score} · ${state.cleared} gemme${state.cleared > 1 ? 's' : ''}` +
      (state.bestChain > 1 ? ` · chaîne ×${state.bestChain}` : '');
    actions.innerHTML = '<button class="btn btn-primary" data-act="new">Nouvelle partie</button>';
    ov.hidden = false;
  } else if (state.paused) {
    $('overlay-title').textContent = 'En pause';
    $('overlay-text').textContent = `Niveau ${state.level} · ${state.cleared} gemme${state.cleared > 1 ? 's' : ''}`;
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
  const step = state.clearing && state.clearing.chain !== prev.clearing?.chain; // a (new) match
  if (step) showGain(state.score - prev.score);
  if (step || state.pieces !== prev.pieces || state.over !== prev.over) persist(); // a stack locked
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
  turn: () => update(L.cycle(state)),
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
  z: act.turn,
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
    title: 'Comment jouer à Trios',
    html: `<p>Des piles de trois gemmes tombent dans le puits. Alignez <strong>trois gemmes
      pareilles ou plus</strong>, à l’horizontale, à la verticale ou en diagonale, et elles
      disparaissent.</p>
      <ul>
        <li><strong>Glissez</strong> à gauche ou à droite pour déplacer la pile. <strong>Touchez</strong>
          pour la mélanger : la gemme du bas passe en haut. <strong>Glissez vers le bas</strong> pour
          la faire descendre, <strong>donnez un coup vers le bas</strong> pour la lâcher d’un coup.</li>
        <li>Les boutons font pareil : ◀ ▶ déplacer, ⟳ mélanger, ▼ descendre, ⤓ lâcher.
          Clavier : flèches, haut ou X pour mélanger, espace pour lâcher, P pour la pause.</li>
        <li>Quand des gemmes disparaissent, celles du dessus tombent. Si elles forment une nouvelle
          ligne, elle disparaît aussi : c’est une <strong>chaîne</strong>. Chaque étape d’une chaîne
          rapporte plus : 10 points par gemme, multipliés par l’étape et par le niveau.</li>
        <li>Toutes les 30 gemmes, le niveau monte et les piles tombent plus vite.</li>
        <li>La partie se termine quand une pile n’a plus la place d’entrer dans le puits.</li>
      </ul>
      <p>Quitter l’app met la partie en pause. Elle est enregistrée et vous attend.</p>`,
  },
  beforeReload: persist,
});
