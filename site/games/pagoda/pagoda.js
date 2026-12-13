// Pagode: page controller. Input, drawing and saving; the rules are in logic.js.
// Kit reference: docs/new-game.md.

import * as L from './logic.js';
import { faceSvg, TILE_SETS } from './faces.js';
import { gameStore } from '../../js/store.js';
import { startShell, trackSession } from '../../js/shell.js';
import { gestures, keys } from '../../js/input.js';

const GAME_ID = 'pagoda';

// Saved as tc:game:pagoda (AGENTS.md, "Saves"): bump `version` and add a migration if this
// shape changes. `daily` = { day, game } (the deal of that local day), `free` = { game },
// `game` = the state of logic.js.
const store = gameStore(GAME_ID, {
  version: 1,
  defaults: () => ({
    mode: 'daily',
    tiles: 'collection',
    daily: null,
    free: null,
    stats: { wins: {}, lastDaily: null, streak: 0, bestStreak: 0 },
  }),
  migrations: {},
});

const $ = (id) => document.getElementById(id);
const board = $('board');
const overlay = $('overlay');
const PHONE_LAYOUTS = L.LAYOUTS.filter((l) => !l.big);

// ---- State and saving ------------------------------------------------------------

const save = store.load();
if (save.mode !== 'daily' && save.mode !== 'free') save.mode = 'daily';
if (!TILE_SETS.includes(save.tiles)) save.tiles = 'collection';
save.stats = { wins: {}, lastDaily: null, streak: 0, bestStreak: 0, ...save.stats };
save.stats.wins ??= {};

/** Make sure the record holds a playable game for `mode` (today's deal for the daily). */
function ensureGame(mode) {
  if (mode === 'daily') {
    const today = L.dayKey();
    if (!save.daily || save.daily.day !== today || !L.isValidState(save.daily.game)) {
      save.daily = { day: today, game: L.dailyGame(today) };
    }
  } else if (!save.free || !L.isValidState(save.free.game)) {
    const l = PHONE_LAYOUTS[Math.floor(Math.random() * PHONE_LAYOUTS.length)];
    save.free = { game: L.newGame(l.id) };
  }
}

const game = () => (save.mode === 'daily' ? save.daily.game : save.free.game);
function setGame(g) {
  if (save.mode === 'daily') save.daily.game = g;
  else save.free.game = g;
}
function persist() {
  store.save(save);
}

let hintPair = null;
let hintTimer = 0;
function clearHint() {
  hintPair = null;
  clearTimeout(hintTimer);
}

// ---- Drawing -----------------------------------------------------------------------

let els = []; // one element per position of the current layout
let builtLayout = null;

const layoutOf = () => L.layoutById(game().layout);

/** (Re)create the tile elements when the layout changes: in z, y, x order, so later = nearer. */
function build() {
  const layout = layoutOf();
  if (builtLayout === layout) return;
  builtLayout = layout;
  for (const el of els) el.remove();
  els = new Array(layout.positions.length);
  const order = layout.positions.map((_, i) => i);
  order.sort((a, b) => {
    const [ax, ay, az] = layout.positions[a];
    const [bx, by, bz] = layout.positions[b];
    return az - bz || ay - by || ax - bx;
  });
  for (const i of order) {
    const el = document.createElement('div');
    el.className = 'tile';
    el.dataset.i = i;
    els[i] = el;
    board.insertBefore(el, overlay);
  }
  fit();
}

const LAYER = 0.09; // shift of each layer, up and left, in tile widths
const PAD = 0.12; // board margin, in tile widths

/** Size the board to the play area (width and height bound) and place the tiles. */
function fit() {
  if (!builtLayout) return;
  const play = $('play');
  const availW = play.clientWidth + 24;
  const availH = play.clientHeight;
  if (availW <= 24 || availH <= 0) return;
  const ps = builtLayout.positions;
  const cols = (Math.max(...ps.map((p) => p[0])) + 2) / 2;
  const rows = (Math.max(...ps.map((p) => p[1])) + 2) / 2;
  const top = Math.max(...ps.map((p) => p[2]));
  const wUnits = cols + top * LAYER + 2 * PAD;
  const hUnits = rows * (4 / 3) + top * LAYER + 2 * PAD;
  const tw = Math.max(8, Math.floor(Math.min(availW / wUnits, availH / hUnits)));
  const th = (tw * 4) / 3;
  board.style.setProperty('--tw', `${tw}px`);
  board.style.width = `${Math.round(wUnits * tw)}px`;
  board.style.height = `${Math.round(hUnits * tw)}px`;
  document.body.style.setProperty('--boardw', `${Math.min(Math.round(wUnits * tw), play.clientWidth)}px`);
  ps.forEach(([x, y, z], i) => {
    const s = els[i].style;
    s.left = `${Math.round((PAD + (x / 2) + (top - z) * LAYER) * tw)}px`;
    s.top = `${Math.round(PAD * tw + (y / 2) * th + (top - z) * LAYER * tw)}px`;
  });
}

const leftCount = (g) => g.faces.filter((f) => f >= 0).length;

/** Draw the whole state. `out` = tiles that were just removed (they fade instead of vanishing). */
function render(out = []) {
  build();
  const g = game();
  const layout = layoutOf();
  g.faces.forEach((f, i) => {
    const el = els[i];
    if (f < 0) {
      if (el.hidden || el.classList.contains('out')) return;
      if (out.includes(i)) {
        el.classList.remove('sel', 'free', 'hint');
        el.classList.add('out');
        setTimeout(() => {
          if (game().faces[i] >= 0) return; // a new game reused the tile meanwhile
          el.hidden = true;
          el.classList.remove('out');
        }, 270);
      } else el.hidden = true;
      return;
    }
    el.hidden = false;
    el.classList.remove('out');
    const key = `${save.tiles}:${f}`;
    if (el.dataset.face !== key) {
      el.dataset.face = key;
      el.innerHTML = faceSvg(f, save.tiles);
    }
    el.classList.toggle('free', L.isFree(layout, g.faces, i));
    el.classList.toggle('sel', g.selected === i);
    el.classList.toggle('hint', !!hintPair && hintPair.includes(i));
  });

  const daily = save.mode === 'daily';
  $('tiles').textContent = leftCount(g);
  $('streak-box').hidden = !daily;
  $('streak').textContent = L.currentStreak(save.stats, L.dayKey());
  $('new').hidden = daily;
  $('tiles-btn').hidden = !daily;
  $('mode-daily').setAttribute('aria-pressed', String(daily));
  $('mode-free').setAttribute('aria-pressed', String(!daily));
  $('hint').disabled = g.won;
  renderOverlay();
}

function showOverlay(title, text, buttons) {
  $('overlay-title').textContent = title;
  $('overlay-text').textContent = text;
  const box = $('overlay-actions');
  box.replaceChildren();
  for (const [label, fn] of buttons) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-primary';
    b.textContent = label;
    b.addEventListener('click', fn);
    box.append(b);
  }
  overlay.hidden = false;
}

const plural = (n, one, many) => `${n} ${n < 2 ? one : many}`;

function renderOverlay() {
  const g = game();
  if (g.won) {
    const used = `${plural(g.hints, 'indice', 'indices')} · ${plural(g.shuffles, 'mélange', 'mélanges')}`;
    if (save.mode === 'daily') {
      const streak = L.currentStreak(save.stats, L.dayKey());
      showOverlay('Pagode du jour réussie!', `Série : ${plural(streak, 'jour', 'jours')}\n${used}\nRevenez demain!`, [
        ['Jouer en libre', () => switchMode('free')],
      ]);
    } else {
      showOverlay('Bravo!', used, [['Nouvelle partie', openLayouts]]);
    }
  } else if (L.isStuck(g)) {
    showOverlay('Plus aucun coup', 'Aucune paire libre.', [['Mélanger', doShuffle]]);
  } else overlay.hidden = true;
}

// ---- Actions -----------------------------------------------------------------------

function switchMode(mode) {
  if (mode === save.mode && !game().won) return;
  clearHint();
  save.mode = mode;
  ensureGame(mode);
  persist();
  render();
}

function startFree(layoutId) {
  clearHint();
  save.mode = 'free';
  save.free = { game: L.newGame(layoutId) };
  persist();
  render();
}

function doHint() {
  const g = game();
  if (g.won) return;
  const r = L.hint(g);
  if (!r.pair) return;
  setGame(r.state);
  clearHint();
  hintPair = r.pair;
  hintTimer = setTimeout(() => {
    hintPair = null;
    render();
  }, 1500);
  persist();
  render();
}

function doShuffle() {
  if (!L.isStuck(game())) return;
  clearHint();
  setGame(L.shuffle(game()));
  persist();
  render();
}

function onTile(i, el) {
  const before = game();
  const { state, event } = L.tap(before, i);
  if (event === 'blocked') {
    el.classList.remove('shake');
    void el.offsetWidth; // restart the animation
    el.classList.add('shake');
    setTimeout(() => el.classList.remove('shake'), 320);
    return;
  }
  if (event === 'none') return;
  clearHint();
  setGame(state);
  if (event === 'match') {
    if (state.won) {
      if (save.mode === 'daily') save.stats = L.recordDailyWin(save.stats, save.daily.day);
      else save.stats.wins[state.layout] = (save.stats.wins[state.layout] ?? 0) + 1;
    }
    persist();
    render([before.selected, i]);
  } else {
    persist();
    render();
  }
}

function syncTileSeg() {
  for (const b of document.querySelectorAll('#tile-seg [data-tiles]')) b.setAttribute('aria-pressed', String(b.dataset.tiles === save.tiles));
}

function openTiles() {
  syncTileSeg();
  $('layout-list').hidden = true;
  $('layouts-title').textContent = 'Tuiles';
  $('layouts').showModal();
}

function openLayouts() {
  syncTileSeg();
  $('layout-list').hidden = false;
  $('layouts-title').textContent = 'Nouvelle partie';
  const small = Math.min(innerWidth, innerHeight) < 700;
  const list = $('layout-list');
  list.replaceChildren();
  for (const l of L.LAYOUTS) {
    if (l.big && small) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    const n = save.stats.wins[l.id] ?? 0;
    b.innerHTML = `<span>${l.name}</span><small>${plural(n, 'victoire', 'victoires')}</small>`;
    b.addEventListener('click', () => {
      $('layouts').close();
      startFree(l.id);
    });
    list.append(b);
  }
  $('layouts').showModal();
}

// ---- Input -------------------------------------------------------------------------

gestures($('play'), {
  onTap({ target }) {
    if (!overlay.hidden) return;
    const el = target?.closest?.('.tile');
    if (!el || !board.contains(el)) return;
    onTile(Number(el.dataset.i), el);
  },
});
keys({
  i: doHint,
  I: doHint,
  m: doShuffle,
  M: doShuffle,
});
$('mode-daily').addEventListener('click', () => switchMode('daily'));
$('mode-free').addEventListener('click', () => switchMode('free'));
$('hint').addEventListener('click', doHint);
$('new').addEventListener('click', openLayouts);
$('tiles-btn').addEventListener('click', openTiles);
$('tile-seg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tiles]');
  if (!b || b.dataset.tiles === save.tiles) return;
  save.tiles = b.dataset.tiles;
  syncTileSeg();
  persist();
  render();
});
$('layouts').addEventListener('click', (e) => {
  if (e.target === $('layouts') || e.target.closest('[data-close]')) $('layouts').close();
});

addEventListener('resize', fit);
new ResizeObserver(fit).observe($('play'));
// A day went by while the app stayed open: the daily is a new one.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || save.mode !== 'daily' || save.daily.day === L.dayKey()) return;
  ensureGame('daily');
  persist();
  render();
});

// ---- Start -------------------------------------------------------------------------

ensureGame(save.mode);
persist();
render();
trackSession(GAME_ID);
startShell({
  help: {
    title: 'Comment jouer à Pagode',
    html: `<p>Videz la pagode en retirant les tuiles deux par deux.</p>
      <ul>
        <li>Une tuile est <b>libre</b> si rien ne la recouvre et si son côté gauche ou son côté droit est dégagé. Les tuiles libres sont bien claires; les autres sont assombries.</li>
        <li>Touchez (ou cliquez) une tuile libre, puis une autre tuile libre <b>identique</b> : la paire disparaît. Touchez une tuile différente pour changer de choix, ou la même pour l’annuler.</li>
        <li><b>Indice</b> : allume une paire possible. Les indices sont illimités, mais comptés.</li>
        <li>Plus de paire libre ? <b>Mélanger</b> redistribue les tuiles restantes (toujours résoluble). Les mélanges sont comptés eux aussi.</li>
        <li><b>Du jour</b> : la même pagode pour tout le monde, une par jour. Réussissez-la chaque jour pour allonger votre série.</li>
        <li><b>Tuiles</b> : deux styles, <b>Collection</b> (nos dessins) ou <b>Classiques</b> (tuiles de mahjong traditionnelles). Le choix se fait dans la fenêtre « Nouvelle partie », ou avec le bouton Tuiles du mode Du jour.</li>
        <li><b>Libre</b> : choisissez le plan et jouez à votre rythme; vos victoires sont comptées par plan.</li>
        <li>Au clavier : <b>I</b> pour un indice, <b>M</b> pour mélanger quand il n’y a plus de coup.</li>
      </ul>
      <p>La partie est enregistrée après chaque coup.</p>`,
  },
  beforeReload: persist,
});
