// Vieux-Québec: page controller. Map, input, turns and saving; the rules are in logic.js,
// the tile art in art.js. Kit reference: docs/new-game.md.

import { gameStore } from '../../js/store.js';
import { startShell, trackSession } from '../../js/shell.js';
import { keys } from '../../js/input.js';
import * as L from './logic.js';
import { defsMarkup, anchors, tileMarkup } from './art.js';

const GAME_ID = 'quebec';

// Saved as tc:game:quebec. Bump `version` and add a migration if this shape changes
// (AGENTS.md, "Saves"). Released saves must keep loading forever.
// v2: the two-tile variant (game.twoTiles, game.spare; twoTiles = the option last chosen).
const store = gameStore(GAME_ID, {
  version: 2,
  defaults: { game: null, best: null, stats: { played: 0, wins: 0, losses: 0 }, twoTiles: false },
  migrations: {
    1: (d) => ({ ...d, game: L.upgradeV1(d.game), twoTiles: false }),
  },
});

const $ = (id) => document.getElementById(id);
const board = $('board');
const map = $('map');
const world = $('world');
$('defs').innerHTML = defsMarkup();

let save = store.load();
let state = L.isValidState(save.game) ? save.game : null;
let draft = null; // { x, y, rot }: the tile in hand, tried on the map but not yet validated
let busy = false; // the computer is playing: no input
let token = 0; // bumped by a new game: stale timers do nothing
let newRecord = false;
let overlayOpen = false;

const CPU_MS = 700;
const human = () => !!state && state.phase !== 'over' && state.turn === 0;

/** Save now. Call after every change: iOS can kill the app at any moment. `prev` = the state before the change. */
function commit(prev) {
  hideInfo(); // what it showed may have changed
  if (state.phase === 'over' && prev && prev.phase !== 'over') {
    if (state.mode === 'solo') {
      newRecord = save.best == null || state.scores[0] > save.best;
      if (newRecord) save.best = state.scores[0];
    } else if (state.scores[0] > state.scores[1]) save.stats.wins += 1;
    else if (state.scores[0] < state.scores[1]) save.stats.losses += 1;
    save.stats.played += 1;
  }
  save.game = state;
  store.save(save);
}
const persist = () => store.save(save);

// ---- View: pan and zoom ---------------------------------------------------------------------

const view = { tx: 0, ty: 0, k: 1 };
let viewReady = false;
let touched = false; // the player moved the view: a resize no longer recentres it
const size = () => ({ w: board.clientWidth, h: board.clientHeight });

function bounds() {
  const cells = state ? state.placed : [{ x: 0, y: 0 }];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of cells) {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
  }
  return { x0: x0 * 100, y0: y0 * 100, x1: (x1 + 1) * 100, y1: (y1 + 1) * 100 };
}

function limits() {
  const { w, h } = size();
  const m = Math.min(w, h);
  const kmax = Math.max(m / 300, 0.5); // a tile = a third of the screen
  const b = bounds();
  const fit = Math.min(w / (b.x1 - b.x0 + 300), h / (b.y1 - b.y0 + 300));
  const kmin = Math.max(0.12, Math.min(fit, kmax * 0.55));
  const kdef = Math.min(kmax, Math.max(kmin, Math.min(Math.max(m / 4.2, 70), 150) / 100));
  return { w, h, kmax, kmin, kdef, b };
}

function applyView(byUser = false) {
  if (byUser) touched = true;
  const { w, h, kmax, kmin, b } = limits();
  view.k = Math.min(kmax, Math.max(kmin, view.k));
  // The middle of the screen stays near the map.
  const cx = Math.min(b.x1 + 150, Math.max(b.x0 - 150, (w / 2 - view.tx) / view.k));
  const cy = Math.min(b.y1 + 150, Math.max(b.y0 - 150, (h / 2 - view.ty) / view.k));
  view.tx = w / 2 - cx * view.k;
  view.ty = h / 2 - cy * view.k;
  world.setAttribute('transform', `translate(${view.tx.toFixed(1)} ${view.ty.toFixed(1)}) scale(${view.k.toFixed(4)})`);
}

function centerView() {
  const { w, h, kdef, b } = limits();
  // Keep the open spots around the map (one tile each side) clear of the zoom buttons.
  const tools = document.querySelector('.map-tools');
  const top = tools ? tools.offsetTop + tools.offsetHeight : 0;
  const fit = Math.min(w / (b.x1 - b.x0 + 220), (h - top) / (b.y1 - b.y0 + 220));
  view.k = Math.min(kdef, fit);
  touched = false;
  const cx = (b.x0 + b.x1) / 2;
  const cy = (b.y0 + b.y1) / 2;
  view.tx = w / 2 - cx * view.k;
  view.ty = (h + top) / 2 - cy * view.k;
  applyView();
}

function zoomAt(sx, sy, f) {
  const k = view.k;
  view.k = k * f;
  const { kmax, kmin } = limits();
  view.k = Math.min(kmax, Math.max(kmin, view.k));
  const r = view.k / k;
  view.tx = sx - (sx - view.tx) * r;
  view.ty = sy - (sy - view.ty) * r;
  applyView(true);
}
const zoomMid = (f) => zoomAt(size().w / 2, size().h / 2, f);

/** Pan (without zooming) so tile (x, y) is fully on screen. */
function ensureVisible(x, y) {
  const { w, h } = size();
  const k = view.k;
  const m = 14;
  const l = view.tx + x * 100 * k;
  const t = view.ty + y * 100 * k;
  const s = 100 * k;
  if (l >= m && t >= m && l + s <= w - m && t + s <= h - m) return;
  view.tx += Math.min(0, m - l) + Math.max(0, l + s - (w - m)) * -1;
  view.ty += Math.min(0, m - t) + Math.max(0, t + s - (h - m)) * -1;
  applyView();
}

const toWorld = (sx, sy) => ({ x: (sx - view.tx) / view.k, y: (sy - view.ty) / view.k });

// ---- Drawing -----------------------------------------------------------------------------------

const cellOf = (wx, wy) => ({ x: Math.floor(wx / 100), y: Math.floor(wy / 100) });
let spotRots = new Map(); // "x,y" -> legal rotations of the tile in hand there
let hspots = []; // [{ f, x, y }] habitant spots in world units

function tileAt(x, y) {
  return state.placed.find((p) => p.x === x && p.y === y);
}

function habMarkup(h, cx, cy, extra = '') {
  const t = tileAt(h.x, h.y);
  const a = anchors(t.t, t.rot)[h.feature];
  return `<g transform="translate(${h.x * 100 + a.x} ${h.y * 100 + a.y}) scale(1.5)"${extra}>` +
    `<use href="#hab-${h.player}"/></g>`;
}

function renderMap() {
  const tiles = $('l-tiles');
  const spots = $('l-spots');
  const dr = $('l-draft');
  const habs = $('l-habs');
  const hs = $('l-hspots');
  if (!state) {
    for (const g of [tiles, spots, dr, habs, hs]) g.innerHTML = '';
    spotRots = new Map();
    hspots = [];
    return;
  }
  tiles.innerHTML = state.placed
    .map((p, i) => tileMarkup(p.t, p.rot, p.x, p.y, { start: i === 0, extra: 'class="tile"' }))
    .join('');

  spotRots = new Map();
  if (human() && state.phase === 'place' && !busy) {
    for (const pl of L.legalPlacements(state)) {
      const k = `${pl.x},${pl.y}`;
      if (!spotRots.has(k)) spotRots.set(k, []);
      spotRots.get(k).push(pl.rot);
    }
    for (const r of spotRots.values()) r.sort((a, b) => a - b);
  }
  spots.innerHTML = [...spotRots.keys()]
    .map((k) => {
      const [x, y] = k.split(',').map(Number);
      return `<rect class="spot" data-x="${x}" data-y="${y}" x="${x * 100 + 5}" y="${y * 100 + 5}" width="90" height="90" rx="10"/>`;
    })
    .join('');

  dr.innerHTML = draft
    ? tileMarkup(state.hand, draft.rot, draft.x, draft.y, { extra: 'class="draft"' }) +
      `<rect class="ring" x="${draft.x * 100 + 2}" y="${draft.y * 100 + 2}" width="96" height="96" rx="8"/>`
    : '';

  const last = state.phase === 'place' || state.phase === 'over' ? null : state.placed[state.placed.length - 1];
  let h = state.habitants.map((x) => habMarkup(x)).join('');
  if (last) {
    h += `<rect class="last p${state.turn === 1 ? 1 : 0}" x="${last.x * 100 + 1.5}" y="${last.y * 100 + 1.5}" width="97" height="97" rx="6"/>`;
  }
  habs.innerHTML = h;

  hspots = [];
  let hm = '';
  if (human() && state.phase === 'habitant' && !busy) {
    const t = state.placed[state.placed.length - 1];
    const an = anchors(t.t, t.rot);
    for (const f of L.habitantOptions(state)) {
      const x = t.x * 100 + an[f].x;
      const y = t.y * 100 + an[f].y;
      hspots.push({ f, x, y });
      // Every spot: a faded upright habitant (head up), gently pulsing. No rings: less clutter.
      hm += `<g class="hspot" data-f="${f}" transform="translate(${x} ${y})">` +
        `<circle class="hhit" r="16"/><g transform="scale(1.5)"><use href="#hab-0"/></g></g>`;
    }
  }
  hs.innerHTML = hm;
}

const figIcon = (p) => `<svg class="fig" viewBox="-9 -14 18 26" aria-hidden="true"><use href="#hab-${p}"/></svg>`;

function renderUI() {
  const cpu = state?.mode === 'cpu';
  document.body.classList.toggle('cpu', !!cpu);
  $('lab0').textContent = cpu ? 'Vous' : 'Score';
  $('lab1').textContent = cpu ? 'Ordi' : 'Record';
  $('score0').textContent = state ? state.scores[0] : 0;
  $('score1').textContent = cpu ? state.scores[1] : Math.max(save.best ?? 0, state ? state.scores[0] : 0);
  $('sb0').classList.toggle('turn', !!cpu && state.phase !== 'over' && state.turn === 0);
  $('sb1').classList.toggle('turn', !!cpu && state.phase !== 'over' && state.turn === 1);
  $('sb1').classList.toggle('opp', true);

  $('stack').textContent = state ? state.stack.length : 0;
  const t = $('turn');
  t.className = 'turn';
  if (!state) t.textContent = ' ';
  else if (state.phase === 'over') t.textContent = 'Partie terminée';
  else if (!cpu) t.textContent = 'À vous de jouer';
  else if (state.turn === 0) { t.textContent = 'Votre tour'; t.classList.add('me'); }
  else { t.textContent = 'Tour de l’ordi'; t.classList.add('opp'); }
  $('left').innerHTML = !state ? ''
    : cpu
      ? `<span class="grp">${figIcon(0)}×${state.left[0]}</span><span class="grp">${figIcon(1)}×${state.left[1]}</span>`
      : `<span class="grp">${figIcon(0)}×${state.left[0]}</span><span>habitants</span>`;

  // Two-tile variant: the player's second tile; tap it to lay it instead.
  const two = !!state?.twoTiles && state.phase !== 'over';
  const spareBtn = $('spare');
  spareBtn.hidden = !two;
  document.body.classList.toggle('two', two);
  if (two) {
    const other = state.spare[0];
    $('spare-svg').innerHTML = other ? tileMarkup(other, 0, 0, 0) : '';
    spareBtn.disabled = !(human() && !busy && state.phase === 'place' && other && L.legalPlacements(state, other).length);
  }

  // The tile shown in the tray: the one in hand (turned like the draft), else the one just laid.
  const hand = $('hand');
  if (!state) hand.innerHTML = '';
  else if (state.hand) hand.innerHTML = tileMarkup(state.hand, draft ? draft.rot : 0, 0, 0);
  else {
    const p = state.placed[state.placed.length - 1];
    hand.innerHTML = tileMarkup(p.t, p.rot, 0, 0, { extra: 'opacity=".45"' });
  }

  const rots = draft ? spotRots.get(`${draft.x},${draft.y}`) || [] : [];
  const mine = human() && !busy;
  $('rotate').disabled = !(mine && state.phase === 'place' && draft && rots.length > 1);
  const ok = $('ok');
  if (state && state.phase === 'over') {
    ok.textContent = 'Résultats';
    ok.disabled = false;
  } else if (state && state.phase === 'habitant') {
    ok.textContent = 'Passer';
    ok.disabled = !mine;
  } else {
    ok.textContent = 'Valider';
    ok.disabled = !(mine && draft);
  }

  let hint = 'Choisissez un mode de jeu.';
  if (state) {
    if (state.phase === 'over') hint = 'Partie terminée. Touchez une tuile pour voir ce qu’elle a rapporté.';
    else if (!human() || busy) hint = 'L’ordi joue…';
    else if (state.phase === 'habitant') hint = 'Placez un habitant sur la tuile, ou passez.';
    else if (!draft && state.twoTiles && state.spare[0]) hint = 'Touchez une case en pointillé, ou l’autre tuile pour changer.';
    else if (!draft) hint = 'Touchez une case en pointillé pour poser la tuile.';
    else if (rots.length > 1) hint = 'Touchez la tuile pour la tourner, puis validez.';
    else hint = 'Validez pour poser la tuile.';
  }
  $('hint').textContent = hint;
}

function render() {
  renderMap();
  renderUI();
}

let toastTimer = 0;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2800);
}

function fx(markup, ms = 1800) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.innerHTML = markup;
  $('l-fx').append(g);
  setTimeout(() => g.remove(), ms);
}

function showGain(player, n) {
  const add = document.createElement('span');
  add.className = 'score-add';
  add.textContent = `+${n}`;
  add.addEventListener('animationend', () => add.remove());
  $(player === 0 ? 'sb0' : 'sb1').append(add);
}

/** What a move scored: floating +N over the cells, habitants flying home, gains on the score boxes. */
function effects(prev, next) {
  for (const ev of next.events) {
    if (ev.final) continue;
    const c = ev.cells[Math.floor(ev.cells.length / 2)];
    const cls = ev.players.length === 1 ? `p${ev.players[0]}` : '';
    fx(`<text class="float ${cls}" x="${c.x * 100 + 50}" y="${c.y * 100 + 56}">+${ev.points}</text>`);
    for (const p of ev.players) if (next.mode === 'cpu' || p === 0) showGain(p, ev.points);
  }
  const before = prev.habitants.slice();
  // The habitant put down this move may have gone straight home: finishTurn passes it as `pending`.
  if (effects.pending) before.push(effects.pending);
  effects.pending = null;
  const key = (h) => `${h.player},${h.x},${h.y},${h.feature}`;
  const keep = new Set(next.habitants.map(key));
  for (const h of before) {
    if (keep.has(key(h))) continue;
    fx(habMarkup(h).replace('<use ', '<use class="ghost" '), 1100);
  }
}
effects.pending = null;

// ---- Overlay -----------------------------------------------------------------------------------

function showOverlay({ title, text = '', extra = '', buttons }) {
  $('overlay-title').textContent = title;
  $('overlay-text').textContent = text;
  $('overlay-extra').innerHTML = extra;
  $('overlay-actions').innerHTML = buttons
    .map((b) => `<button type="button" class="btn ${b.primary ? 'btn-primary' : ''}" data-act="${b.act}">${b.label}</button>`)
    .join('');
  $('overlay').hidden = false;
  overlayOpen = true;
}
function hideOverlay() {
  $('overlay').hidden = true;
  overlayOpen = false;
}

function openStart() {
  const s = save.stats;
  const best = save.best == null ? '—' : save.best;
  showOverlay({
    title: 'Nouvelle partie',
    extra: `<label class="opt"><input type="checkbox" id="opt-two"${save.twoTiles ? ' checked' : ''}/>` +
      '<span>Variante : 2 tuiles en main, vous choisissez laquelle poser</span></label>',
    text: `Record solo : ${best}\nContre l’ordi : ${s.wins} victoire${s.wins > 1 ? 's' : ''}, ${s.losses} défaite${s.losses > 1 ? 's' : ''}`,
    buttons: [
      { act: 'solo', label: 'Solo', primary: true },
      { act: 'cpu', label: 'Contre l’ordi' },
      ...(state && state.phase !== 'over' ? [{ act: 'cancel', label: 'Annuler' }] : []),
    ],
  });
  $('overlay-text').style.whiteSpace = 'pre-line';
}

function openEnd() {
  const f = state.final;
  const cpu = state.mode === 'cpu';
  const rows = [['Rues', 'roads'], ['Quartiers', 'cities'], ['Églises', 'churches'], ['Fermes', 'farms'], ['Total', 'total']];
  const head = cpu ? '<th></th><th class="c0">Vous</th><th class="c1">Ordi</th>' : '<th></th><th>Score</th>';
  const body = rows
    .map(([label, k]) => `<tr${k === 'total' ? ' class="total"' : ''}><th>${label}</th>${f.map((p) => `<td>${p[k]}</td>`).join('')}</tr>`)
    .join('');
  let title = 'Partie terminée';
  let text = '';
  if (cpu) {
    const [a, b] = state.scores;
    title = a > b ? 'Victoire!' : a < b ? 'Défaite' : 'Égalité';
    text = a > b ? 'Vous battez l’ordi.' : a < b ? 'L’ordi l’emporte.' : 'Match nul.';
  } else {
    text = newRecord ? 'Nouveau record!' : `Record : ${save.best}`;
  }
  showOverlay({
    title,
    text,
    extra: `<table class="breakdown"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`,
    buttons: [
      { act: 'start', label: 'Nouvelle partie', primary: true },
      { act: 'close', label: 'Voir la carte' },
    ],
  });
  $('overlay-text').style.whiteSpace = '';
}

$('overlay-extra').addEventListener('change', (e) => {
  if (e.target.id !== 'opt-two') return;
  save.twoTiles = e.target.checked;
  persist();
});
$('overlay-actions').addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  if (act === 'solo' || act === 'cpu') newGame(act);
  else if (act === 'cancel' || act === 'close') hideOverlay();
  else if (act === 'start') openStart();
});

// ---- Turns ---------------------------------------------------------------------------------------

function later(fn, ms) {
  const mine = token;
  setTimeout(() => mine === token && fn(), ms);
}

function newGame(mode) {
  hideInfo();
  token += 1;
  busy = false;
  draft = null;
  newRecord = false;
  const prev = state;
  state = L.newGame(mode, Math.random, { twoTiles: !!save.twoTiles });
  hideOverlay();
  commit(prev && prev.phase === 'over' ? state : null);
  centerView();
  render();
  afterMove(true);
}

function askNew() {
  if (busy) return;
  if (state && state.phase !== 'over' && state.placed.length > 1 && !confirm('Commencer une nouvelle partie? Celle-ci sera perdue.')) return;
  openStart();
}

/** After any change: end the game, or start the computer's turn, or tell about discarded tiles. */
function afterMove(fresh = false) {
  if (!state) return;
  if (state.lastDiscarded.length && !fresh) {
    const n = state.lastDiscarded.length;
    toast(n > 1 ? `${n} tuiles défaussées : elles ne se posent nulle part` : 'Tuile défaussée : ne se pose nulle part');
  }
  if (state.phase === 'over') {
    render();
    openEnd();
    return;
  }
  if (state.mode === 'cpu' && state.turn === 1) cpuTurn();
}

function validate() {
  if (!human() || busy || state.phase !== 'place' || !draft) return;
  const prev = state;
  state = L.placeTile(state, draft.x, draft.y, draft.rot);
  if (state === prev) return;
  draft = null;
  commit(prev);
  if (!L.habitantOptions(state).length) return finishTurn(null);
  render();
}

function finishTurn(f) {
  const prev = state;
  const last = prev.placed[prev.placed.length - 1];
  effects.pending = f === null ? null : { player: prev.turn, x: last.x, y: last.y, feature: f };
  state = L.placeHabitant(prev, f);
  if (state === prev) return;
  commit(prev);
  effects(prev, state);
  render();
  afterMove();
}

function tapMap(sx, sy) {
  if (!state || overlayOpen) return;
  const w = toWorld(sx, sy);
  const mine = human() && !busy;
  if (mine && state.phase === 'place') {
    const c = cellOf(w.x, w.y);
    const rots = spotRots.get(`${c.x},${c.y}`);
    if (rots) {
      hideInfo();
      if (draft && draft.x === c.x && draft.y === c.y) return rotate();
      draft = { x: c.x, y: c.y, rot: rots[0] };
      return render();
    }
  } else if (mine && state.phase === 'habitant') {
    let best = null;
    let bd = Math.max(16, 30 / view.k) ** 2;
    for (const h of hspots) {
      const d = (h.x - w.x) ** 2 + (h.y - w.y) ** 2;
      if (d <= bd) { bd = d; best = h; }
    }
    if (best) {
      hideInfo();
      return finishTurn(best.f);
    }
  }
  // Anything else: a placed habitant or tile tells how it scores.
  showInfoAt(w);
}

// ---- Info card: how a tapped tile or habitant scores -------------------------------------------

const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const pts = (n) => `${n} pt${n > 1 ? 's' : ''}`;

function whoLine(e) {
  const [a, b] = e.owners;
  if (e.type !== 'field' && e.complete) return 'Terminé : les points sont allés à qui y avait le plus d’habitants.';
  if (!a && !b) return 'Aucun habitant : libre.';
  if (state.mode !== 'cpu') return `<span class="who p0">Votre habitant${a > 1 ? `s ×${a}` : ''}</span>`;
  const parts = [];
  if (a) parts.push(`<span class="who p0">Vous ×${a}</span>`);
  if (b) parts.push(`<span class="who p1">Ordi ×${b}</span>`);
  const tie = a && a === b ? ' (égalité : les deux marquent)' : '';
  return `Habitants : ${parts.join(' · ')}${tie}`;
}

function featHtml(e) {
  let title;
  const lines = [];
  if (e.type === 'road') {
    title = e.complete ? 'Rue terminée' : 'Rue en cours';
    lines.push(`${plural(e.tiles, 'tuile')}. 1 point par tuile, terminée ou en fin de partie.`);
  } else if (e.type === 'city') {
    title = e.complete ? 'Quartier terminé' : 'Quartier en cours';
    const lys = e.shields ? `, ${plural(e.shields, 'fleur de lys', 'fleurs de lys')}` : '';
    lines.push(`${plural(e.tiles, 'tuile')}${lys}.`);
    lines.push(e.complete
      ? '2 points par tuile et par fleur de lys.'
      : `Terminé : 2 points par tuile et par fleur de lys (${pts(e.ifComplete)}). Inachevé en fin de partie : 1 point chacun.`);
  } else if (e.type === 'church') {
    title = e.complete ? 'Église entourée' : 'Église';
    lines.push(`${e.neighbours}/8 tuiles voisines posées.`);
    lines.push(e.complete ? 'Entourée : 9 points.' : 'Entourée : 9 points. Sinon, en fin de partie : 1 + 1 par voisine.');
  } else {
    title = 'Champ (ferme)';
    const open = e.citiesOpen ? `, et ${plural(e.citiesOpen, 'quartier en cours', 'quartiers en cours')}` : '';
    const done = e.citiesDone ? plural(e.citiesDone, 'quartier terminé', 'quartiers terminés') : 'aucun quartier terminé';
    lines.push(`Touche ${done}${open}.`);
    lines.push('En fin de partie seulement : 3 points par quartier terminé qu’il touche.');
  }
  lines.push(whoLine(e));
  return `<div class="feat"><div class="feat-title">${title}<span class="pts">${pts(e.now)}</span></div>` +
    lines.map((l) => `<p>${l}</p>`).join('') + '</div>';
}

/** Placed habitant under world point w (or null). */
function habitantAt(w) {
  let best = null;
  let bd = Math.max(14, 22 / view.k) ** 2;
  for (const h of state.habitants) {
    const t = tileAt(h.x, h.y);
    const a = anchors(t.t, t.rot)[h.feature];
    const d = (h.x * 100 + a.x - w.x) ** 2 + (h.y * 100 + a.y - 3 - w.y) ** 2;
    if (d <= bd) { bd = d; best = h; }
  }
  return best;
}

function showInfoAt(w) {
  const h = habitantAt(w);
  const c = cellOf(w.x, w.y);
  const t = h ? tileAt(h.x, h.y) : tileAt(c.x, c.y);
  if (!t) return hideInfo();
  const list = L.featureInfo(state, t.x, t.y, h ? h.feature : null);
  if (!list.length) return hideInfo();
  $('info-body').innerHTML = list.map(featHtml).join('');
  const cells = h ? list[0].cells : [{ x: t.x, y: t.y }];
  $('l-info').innerHTML = cells
    .map((p) => `<rect class="hl" x="${p.x * 100 + 2}" y="${p.y * 100 + 2}" width="96" height="96" rx="6"/>`)
    .join('');
  $('info').hidden = false;
}

function hideInfo() {
  $('info').hidden = true;
  $('l-info').innerHTML = '';
}
$('info').addEventListener('click', hideInfo); // a tap anywhere on the card closes it

/** Two-tile variant: lay the other tile instead; the draft stays put if that tile fits there. */
function swap() {
  if (!human() || busy || overlayOpen || state.phase !== 'place') return;
  const prev = state;
  state = L.swapTile(state);
  if (state === prev) return;
  commit(prev);
  const keep = draft;
  draft = null;
  renderMap(); // recomputes the spots for the new tile
  const rots = keep && spotRots.get(`${keep.x},${keep.y}`);
  if (rots) draft = { x: keep.x, y: keep.y, rot: rots[0] };
  render();
}

function rotate() {
  if (!draft || busy || !human()) return;
  const rots = spotRots.get(`${draft.x},${draft.y}`) || [];
  if (rots.length < 2) return;
  draft.rot = rots[(rots.indexOf(draft.rot) + 1) % rots.length];
  render();
}

function okButton() {
  if (!state || busy) return;
  if (state.phase === 'over') return openEnd();
  if (!human()) return;
  if (state.phase === 'habitant') finishTurn(null);
  else validate();
}

// The computer: its tile appears, then its habitant, then play goes on.
function cpuTurn() {
  busy = true;
  render();
  if (state.phase === 'habitant') {
    // The app was killed between its tile and its habitant: redo its choice for that tile.
    const last = state.placed[state.placed.length - 1];
    const before = { ...state, placed: state.placed.slice(0, -1), hand: last.t, phase: 'place' };
    const m = L.cpuMove(before);
    const f = m && m.x === last.x && m.y === last.y && m.rot === last.rot ? m.feature : null;
    later(() => cpuHabitant(f), CPU_MS);
    return;
  }
  later(() => {
    const m = L.cpuMove(state);
    const prev = state;
    state = L.placeTile(m.swap ? L.swapTile(prev) : prev, m.x, m.y, m.rot);
    commit(prev);
    ensureVisible(m.x, m.y);
    render();
    later(() => cpuHabitant(m.feature), CPU_MS);
  }, CPU_MS);
}

function cpuHabitant(f) {
  busy = false;
  const options = L.habitantOptions(state);
  finishTurn(f !== null && options.includes(f) ? f : null);
}

// ---- Input ---------------------------------------------------------------------------------------

const SLOP = 9; // px a tap may wander
const ptrs = new Map();
let g = { moved: false, pinch: null };
const rel = (e) => {
  const r = map.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
};

map.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  try { map.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  const p = rel(e);
  ptrs.set(e.pointerId, { ...p, x0: p.x, y0: p.y });
  if (ptrs.size === 1) g = { moved: false, pinch: null };
  else {
    g.moved = true;
    g.pinch = pinchOf();
  }
});

function pinchOf() {
  const [a, b] = [...ptrs.values()];
  return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
}

map.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId);
  if (!p) return;
  const n = rel(e);
  if (ptrs.size >= 2) {
    p.x = n.x; p.y = n.y;
    const now = pinchOf();
    const prev = g.pinch || now;
    view.tx += now.mx - prev.mx;
    view.ty += now.my - prev.my;
    zoomAt(now.mx, now.my, now.d / prev.d);
    g.pinch = now;
    return;
  }
  if (!g.moved && Math.hypot(n.x - p.x0, n.y - p.y0) < SLOP) return;
  if (!g.moved) map.classList.add('dragging');
  g.moved = true;
  view.tx += n.x - p.x;
  view.ty += n.y - p.y;
  p.x = n.x; p.y = n.y;
  applyView(true);
});

function release(e, cancelled) {
  const p = ptrs.get(e.pointerId);
  if (!p) return;
  ptrs.delete(e.pointerId);
  if (ptrs.size === 1) {
    const [q] = ptrs.values();
    g.pinch = null;
    q.x0 = q.x; q.y0 = q.y;
  }
  if (ptrs.size === 0) {
    map.classList.remove('dragging');
    if (!g.moved && !cancelled) tapMap(p.x, p.y);
  }
}
map.addEventListener('pointerup', (e) => release(e, false));
map.addEventListener('pointercancel', (e) => release(e, true));
map.addEventListener('wheel', (e) => {
  e.preventDefault();
  const p = rel(e);
  zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)));
}, { passive: false });
// iOS: no rubber-band scroll or pull-to-refresh while dragging the map.
map.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

$('zin').addEventListener('click', () => zoomMid(1.35));
$('zout').addEventListener('click', () => zoomMid(1 / 1.35));
$('center').addEventListener('click', centerView);
$('new').addEventListener('click', askNew);
$('rotate').addEventListener('click', rotate);
$('spare').addEventListener('click', swap);
$('ok').addEventListener('click', okButton);

const pan = (dx, dy) => () => {
  if (overlayOpen) return;
  view.tx += dx;
  view.ty += dy;
  applyView(true);
};
keys({
  r: () => !overlayOpen && rotate(),
  e: swap,
  E: swap,
  R: () => !overlayOpen && rotate(),
  Enter: () => !overlayOpen && okButton(),
  '+': () => zoomMid(1.25),
  '=': () => zoomMid(1.25),
  '-': () => zoomMid(1 / 1.25),
  _: () => zoomMid(1 / 1.25),
  ArrowLeft: pan(70, 0),
  ArrowRight: pan(-70, 0),
  ArrowUp: pan(0, 70),
  ArrowDown: pan(0, -70),
});

// ---- Start ---------------------------------------------------------------------------------------

new ResizeObserver(() => {
  if (!viewReady && board.clientWidth) {
    viewReady = true;
    centerView();
  } else if (!touched) centerView();
  else applyView();
}).observe(board);

render();
if (!state) openStart();
else if (state.phase === 'over') openEnd();
else afterMove(true); // resuming: if it was the computer's turn, it carries on
trackSession(GAME_ID);
startShell({
  help: {
    title: 'Comment jouer à Vieux-Québec',
    html: `<p>Bâtissez la vieille ville tuile après tuile et placez vos <b>habitants</b> pour marquer le plus de points.</p>
      <h3>Un tour</h3>
      <ul>
        <li>Touchez une case en pointillé : la tuile s’y pose. Touchez-la encore (ou « Tourner », touche R) pour la tourner, puis « Valider » (Entrée). Touchez une autre case pour la déplacer.</li>
        <li>Les côtés qui se touchent doivent s’accorder : rue avec rue, quartier avec quartier, champ avec champ. Une tuile qui ne se pose nulle part est défaussée.</li>
        <li>Puis, si vous voulez, touchez un point pour placer un habitant sur la tuile (ou « Passer »). Sur un champ, c’est un fermier. Il faut que la rue, le quartier ou le champ n’ait encore aucun habitant. Vous en avez 7.</li>
      </ul>
      <h3>Qui marque</h3>
      <ul>
        <li>Quand une rue, un quartier ou une église est terminé, celui qui a le plus d’habitants dessus marque. À égalité, les deux marquent en entier. Les habitants rentrent alors à la maison.</li>
        <li>Rue : 1 point par tuile. Quartier : 2 points par tuile et 2 par fleur de lys. Église : 9 points quand ses 8 voisines sont posées.</li>
        <li>À la fin (pioche vide), ce qui reste inachevé rapporte : rue 1 par tuile, quartier 1 par tuile et 1 par fleur de lys, église 1 + 1 par tuile voisine.</li>
        <li>Fermes (en fin de partie seulement) : chaque champ vaut 3 points par quartier terminé qu’il touche, pour celui qui y a le plus de fermiers.</li>
      </ul>
      <h3>Modes</h3>
      <ul>
        <li>Solo : battez votre record.</li>
        <li>Variante 2 tuiles (à cocher en début de partie) : chacun garde une deuxième tuile en main. À votre tour, touchez-la (touche E) pour la poser à la place de l’autre. Après avoir joué, vous en reprenez une à la pioche.</li>
        <li>Contre l’ordi : vous jouez en premier. L’ordi cherche le meilleur coup du moment, sans voir la pioche.</li>
      </ul>
      <h3>Commandes</h3>
      <ul>
        <li>Carte : glissez pour la déplacer, pincez pour zoomer. Sur ordinateur : glisser à la souris, molette pour zoomer, flèches pour déplacer, + et − pour zoomer. « Centrer » recadre la ville.</li>
        <li>Touchez une tuile posée pour voir ce qu’elle rapporte, ou un habitant pour voir ce qu’il garde.</li>
        <li>R : tourner. Entrée : valider ou passer.</li>
      </ul>
      <p>La partie est enregistrée après chaque coup.</p>`,
  },
  beforeReload: persist,
});
