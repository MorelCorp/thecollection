// Dés brillants: page controller. Input, drawing and saving; the rules are in logic.js.
// Kit reference: docs/new-game.md.

import * as L from './logic.js';
import { gameStore } from '../../js/store.js';
import { startShell, trackSession } from '../../js/shell.js';
import { keys } from '../../js/input.js';

const GAME_ID = 'dice';
const SHEET_ID = 'joyaux';
const NB = ' '; // no-break space (French typography)

// Saved as tc:game:dice. Bump `version` and add a migration if this shape changes
// (AGENTS.md, "Saves"). `game` is the logic.js state, saved as is after every action.
const store = gameStore(GAME_ID, {
  version: 1,
  defaults: () => ({ game: null, best: {}, stats: { played: 0 } }),
  migrations: {},
});

const $ = (id) => document.getElementById(id);
const ZN = { rubis: 'Rubis', saphir: 'Saphir', emeraude: 'Émeraude', ambre: 'Ambre', amethyste: 'Améthyste' };
const DN = ['Rubis', 'Saphir', 'Émeraude', 'Ambre', 'Améthyste', 'Diamant'];

let save = store.load();
let state = L.isValidState(save.game) ? save.game : startGame();
let sel = null; // selected die (index)

function startGame() {
  save.stats.played += 1;
  return L.newGame(SHEET_ID);
}

/** Save now. Call after every action: iOS can kill the app at any moment. */
function persist() {
  save.game = state;
  if (L.isOver(state)) save.best[state.sheetId] = Math.max(save.best[state.sheetId] ?? 0, L.score(state).total);
  store.save(save);
}

const sheet = () => L.SHEETS[state.sheetId];

// ---- Building the sheet (once) -----------------------------------------------

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

const boxes = {}; // boxes[zone][box] -> button
const chips = []; // { el, done(state) -> bool }
const zoneScore = {}; // zone -> element

function chipFor(b) {
  const c = el('span', 'chip');
  if (b.type === 'reroll') { c.classList.add('k-reroll'); c.textContent = '↻'; c.title = 'Relance'; }
  else if (b.type === 'plus') { c.classList.add('k-plus'); c.textContent = '+1'; c.title = '+1'; }
  else if (b.type === 'bijou') { c.classList.add('k-bijou'); c.textContent = '◆'; c.title = 'Bijou'; }
  else if (b.type === 'mark') { c.classList.add('k-x', 'z-' + b.zone); c.textContent = '✕'; c.title = `Case ${ZN[b.zone]} au choix`; }
  else { c.classList.add('k-val', 'z-' + b.zone); c.textContent = String(b.value); c.title = `${b.value} en ${ZN[b.zone]}`; }
  return c;
}

function box(zone, i, text, cls = '') {
  const b = el('button', 'box ' + cls, text);
  b.type = 'button';
  b.dataset.zone = zone;
  b.dataset.box = i;
  (boxes[zone] ||= [])[i] = b;
  return b;
}

function zoneSection(zone) {
  const s = el('section', 'zone z-' + zone);
  const h = el('header', 'zhead');
  h.append(el('span', 'zname', ZN[zone]));
  zoneScore[zone] = el('span', 'zscore', '0');
  h.append(zoneScore[zone]);
  s.append(h);
  return s;
}

function addChip(parent, b, done) {
  const c = chipFor(b);
  chips.push({ el: c, done });
  parent.append(c);
  return c;
}

function buildSheet() {
  const sh = sheet();
  const card = $('card');
  card.textContent = '';
  const band = el('div', 'band');

  // Rubis: 4×4 grid, a bonus after each row, points under each column, diagonal bonus.
  const rz = zoneSection('rubis');
  const rg = el('div', 'rgrid');
  sh.rubis.grid.forEach((row, r) => {
    row.forEach((n, c) => rg.append(box('rubis', r * 4 + c, n === null ? '★' : String(n), n === null ? 'star' : '')));
    addChip(rg, sh.rubis.rowBonuses[r], (s) => [0, 1, 2, 3].every((k) => s.marks.rubis[r * 4 + k]));
  });
  sh.rubis.colPoints.forEach((p, c) => {
    const pt = el('span', 'pts', String(p));
    chips.push({ el: pt, done: (s) => [0, 1, 2, 3].every((r) => s.marks.rubis[r * 4 + c]) });
    rg.append(pt);
  });
  const dg = addChip(rg, sh.rubis.diagonal.bonus, (s) => sh.rubis.diagonal.cells.every(([r, c]) => s.marks.rubis[r * 4 + c]));
  dg.title = 'Diagonale : relance';
  rz.append(rg);

  // Saphir: sums 2–12 in three rows, row bonuses on the right, column bonuses under.
  const sz = zoneSection('saphir');
  const sg = el('div', 'sgrid');
  let idx = 0;
  sh.saphir.layout.forEach((row, r) => {
    const first = idx;
    for (let c = 0; c < 4; c++) {
      if (c < row.length) sg.append(box('saphir', idx++, String(row[c])));
      else sg.append(el('span', 'gap'));
    }
    addChip(sg, sh.saphir.rowBonuses[r], (s) => row.every((_, k) => s.marks.saphir[first + k]));
  });
  sh.saphir.colBonuses.forEach((b, c) => {
    const members = [];
    let k = 0;
    sh.saphir.layout.forEach((row) => row.forEach((_, cc) => { if (cc === c) members.push(k); k++; }));
    addChip(sg, b, (s) => members.every((m) => s.marks.saphir[m]));
  });
  sz.append(sg);
  band.append(rz, sz);
  card.append(band);

  // Émeraude, Ambre, Améthyste: 11 boxes left to right, a bonus under some of them.
  for (const zone of ['emeraude', 'ambre', 'amethyste']) {
    const z = zoneSection(zone);
    const row = el('div', 'seq');
    for (let i = 0; i < 11; i++) {
      const col = el('div', 'scol');
      let label = '';
      let cls = '';
      if (zone === 'emeraude') label = '≥' + sh.emeraude.thresholds[i];
      if (zone === 'ambre' && sh.ambre.multipliers[i] > 1) { label = '×' + sh.ambre.multipliers[i]; cls = 'mult'; }
      const b = box(zone, i, label, cls);
      b.dataset.label = label;
      col.append(b);
      const bonus = sh[zone].boxBonuses[i + 1];
      if (bonus) addChip(col, bonus, (s) => s.marks[zone].length > i);
      else col.append(el('span', 'gap'));
      row.append(col);
    }
    z.append(row);
    card.append(z);
  }
}

// ---- Dice ---------------------------------------------------------------------

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function setPips(die, v) {
  die.dataset.v = v;
  const on = PIPS[v] ?? [];
  die.querySelectorAll('.pip').forEach((p, i) => p.classList.toggle('on', on.includes(i)));
}

function makeDie(tag, d, v) {
  const die = el(tag, 'die d' + d);
  for (let i = 0; i < 9; i++) die.append(el('i', 'pip'));
  setPips(die, v);
  return die;
}

const diceEls = [];
for (let d = 0; d < 6; d++) {
  const die = makeDie('button', d, 1);
  die.type = 'button';
  die.dataset.die = d;
  diceEls.push(die);
  $('dice').append(die);
}

let shown = null; // dice values on screen, to animate rerolls
function renderDice() {
  const phase = state.phase;
  const picking = phase === 'active' || phase === 'tray' || phase === 'plusOne';
  const ghosting = phase === 'active' || (phase === 'bonus' && state.after === 'active');
  diceEls.forEach((die, d) => {
    const v = state.dice[d];
    if (shown && shown[d] !== v) {
      die.classList.remove('roll');
      void die.offsetWidth;
      die.classList.add('roll');
    }
    setPips(die, v);
    const ds = state.diceState[d];
    const targets = picking ? L.legalTargets(state, d) : [];
    die.classList.toggle('ghost', ghosting && ds !== 'available');
    die.classList.toggle('sel', sel === d);
    die.classList.toggle('can', targets.length > 0 && sel !== d);
    die.classList.toggle('dead', picking && !targets.length);
    die.classList.toggle('intray', phase === 'tray' && ds === 'tray');
    die.classList.toggle('wasted', state.wasted.includes(d));
    die.setAttribute('aria-label', `Dé ${DN[d]}, ${v}`);
    die.disabled = !picking;
  });
  shown = state.dice.slice();
}

function mini(d, v, cls = '') {
  const m = makeDie('span', d, v);
  m.classList.add('mini');
  if (cls) m.classList.add(cls);
  m.setAttribute('aria-label', `Dé ${DN[d]}, ${v}`);
  return m;
}

function renderStrips() {
  const slots = $('slots');
  slots.textContent = '';
  for (let i = 0; i < 3; i++) {
    const d = state.slots[i];
    if (d === undefined) slots.append(el('span', 'mini empty'));
    else slots.append(mini(d, state.slotValues[d] ?? state.dice[d], state.wasted.includes(d) ? 'wasted' : ''));
  }
  const tray = $('tray');
  tray.textContent = '';
  const inTray = state.dice.map((v, d) => d).filter((d) => state.diceState[d] === 'tray');
  for (let i = 0; i < 3; i++) {
    const d = inTray[i];
    tray.append(d === undefined ? el('span', 'mini empty') : mini(d, state.dice[d]));
  }
}

// ---- Sheet drawing ------------------------------------------------------------

function legalSet() {
  const s = new Set();
  let list = [];
  if (state.phase === 'bonus') list = L.bonusTargets(state);
  else if (sel !== null) list = L.legalTargets(state, sel);
  list.forEach((t) => s.add(t.zone + ':' + t.box));
  return s;
}

function renderSheet() {
  const sh = sheet();
  const legal = legalSet();
  const m = state.marks;
  for (const zone of L.ZONES) {
    boxes[zone].forEach((b, i) => {
      let on;
      let text;
      if (zone === 'rubis' || zone === 'saphir') {
        on = m[zone][i];
        text = b.textContent;
      } else {
        on = i < m[zone].length;
        text = on ? String(m[zone][i]) : b.dataset.label;
      }
      b.textContent = text;
      b.classList.toggle('on', !!on);
      b.classList.toggle('legal', legal.has(zone + ':' + i));
      b.disabled = !legal.has(zone + ':' + i);
      b.setAttribute('aria-label', `${ZN[zone]}, case ${i + 1}${on ? ', marquée' : ''}`);
    });
  }
  document.body.classList.toggle('picking', legal.size > 0);
  chips.forEach((c) => c.el.classList.toggle('got', c.done(state)));
  const sc = L.score(state);
  for (const z of L.ZONES) zoneScore[z].textContent = sc[z];
  void sh;
}

// ---- Prompt, buttons, overlay ---------------------------------------------------

function anyMove() {
  return state.dice.some((_, d) => L.legalTargets(state, d).length > 0);
}

function prompt() {
  switch (state.phase) {
    case 'active':
      if (!anyMove()) return 'Aucun dé ne convient. Touchez Passer.';
      return sel === null ? 'Choisissez un dé, puis une case.' : 'Touchez une case allumée.';
    case 'bonus':
      return state.pending[0]?.type === 'round4'
        ? 'Bonus de la manche 4 : une case X ou un 6 (Ambre, Améthyste).'
        : 'Choisissez une case pour le bonus.';
    case 'tray': {
      if (!anyMove()) return 'Rien à marquer. Touchez Passer.';
      const fallback = !state.diceState.some((d, i) => d === 'tray' && L.legalTargets(state, i).length);
      return fallback
        ? 'Aucun dé du plateau ne convient : reprenez un de vos dés.'
        : 'Choisissez un dé du plateau.';
    }
    case 'plusOne':
      return `Utilisez un +1 : touchez un dé, puis une case. Terminer pour finir.`;
    default:
      return '';
  }
}

function renderControls() {
  const p = state.phase;
  $('n-reroll').textContent = state.rerolls;
  $('n-plus').textContent = state.plusOnes;
  $('b-reroll').disabled = !(p === 'active' && state.rerolls > 0);
  $('b-plus').disabled = !(p === 'plusOne' && state.plusOnes > 0);
  $('b-plus').classList.toggle('hot', p === 'plusOne');
  const main = $('b-main');
  if (p === 'bonus') {
    main.textContent = 'Ignorer';
    main.disabled = false;
  } else if (p === 'plusOne') {
    main.textContent = 'Terminer';
    main.disabled = false;
  } else {
    main.textContent = 'Passer';
    main.disabled = !((p === 'active' || p === 'tray') && !anyMove());
  }
  main.classList.toggle('hot', !main.disabled);
  $('prompt').textContent = prompt();
}

function renderOverlay() {
  const ov = $('overlay');
  if (!L.isOver(state)) return (ov.hidden = true);
  const s = L.score(state);
  const best = save.best[state.sheetId] ?? s.total;
  const rows = [
    ['rubis', 'Rubis', s.rubis],
    ['saphir', 'Saphir', s.saphir],
    ['emeraude', 'Émeraude', s.emeraude],
    ['ambre', 'Ambre', s.ambre],
    ['amethyste', 'Améthyste', s.amethyste],
  ];
  const low = Math.min(s.rubis, s.saphir, s.emeraude, s.ambre, s.amethyste);
  $('overlay-title').textContent = 'Partie terminée';
  $('overlay-text').innerHTML =
    '<table class="sum">' +
    rows.map(([z, n, v]) => `<tr class="z-${z}"><th>${n}</th><td>${v}</td></tr>`).join('') +
    `<tr class="bij"><th>${s.bijouCount}${NB}◆${NB}×${NB}${low}</th><td>${s.bijou}</td></tr>` +
    `<tr class="tot"><th>Total</th><td>${s.total}</td></tr></table>` +
    `<p class="rec">${s.total >= best && s.total > 0 ? 'Nouveau record !' : 'Record : ' + best}</p>`;
  $('overlay-actions').innerHTML = '<button class="btn btn-primary" data-act="new" type="button">Nouvelle partie</button>';
  ov.hidden = false;
}

let lastTotal = null;
function render() {
  const s = L.score(state);
  $('round').textContent = `${state.round}/${sheet().rounds}`;
  $('score').textContent = s.total;
  $('best').textContent = Math.max(save.best[state.sheetId] ?? 0, s.total);
  renderDice();
  renderStrips();
  renderSheet();
  renderControls();
  renderOverlay();
  if (lastTotal !== null && s.total > lastTotal) showGain(s.total - lastTotal);
  lastTotal = s.total;
}

function showGain(n) {
  const add = el('span', 'score-add', `+${n}`);
  add.addEventListener('animationend', () => add.remove());
  $('score-box').append(add);
}

// ---- Actions -----------------------------------------------------------------

function act(next) {
  state = next;
  sel = null;
  persist();
  render();
}

function tapDie(d) {
  const t = L.legalTargets(state, d);
  if (!t.length) {
    const e = diceEls[d];
    e.classList.remove('shake');
    void e.offsetWidth;
    e.classList.add('shake');
    return;
  }
  if (sel === d && t.length === 1) return markWith(d, t[0]);
  sel = sel === d ? null : d;
  render();
}

function markWith(d, target) {
  act(state.phase === 'plusOne' ? L.usePlusOne(state, d, target) : L.pick(state, d, target));
}

function tapBox(zone, box) {
  const target = { zone, box };
  if (state.phase === 'bonus') {
    if (L.bonusTargets(state).some((t) => t.zone === zone && t.box === box)) act(L.resolveBonus(state, target));
  } else if (sel !== null && L.legalTargets(state, sel).some((t) => t.zone === zone && t.box === box)) {
    markWith(sel, target);
  }
}

function reroll() {
  if (state.phase === 'active' && state.rerolls > 0) act(L.reroll(state));
}

function mainButton() {
  if (state.phase === 'bonus') act(L.skipBonus(state));
  else if (state.phase === 'plusOne') act(L.pass(state));
  else if ((state.phase === 'active' || state.phase === 'tray') && !anyMove()) act(L.pass(state));
}

function newGame(ask = true) {
  const started = state.round > 1 || state.slots.length > 0;
  if (ask && started && !L.isOver(state) && !confirm('Commencer une nouvelle partie? Celle-ci sera perdue.')) return;
  state = startGame();
  sel = null;
  shown = null;
  lastTotal = null;
  persist();
  render();
}

// ---- Input -------------------------------------------------------------------

$('dice').addEventListener('click', (e) => {
  const b = e.target.closest('.die');
  if (b) tapDie(Number(b.dataset.die));
});
$('card').addEventListener('click', (e) => {
  const b = e.target.closest('.box');
  if (b && !b.disabled) tapBox(b.dataset.zone, Number(b.dataset.box));
});
$('b-reroll').addEventListener('click', reroll);
$('b-main').addEventListener('click', mainButton);
$('new').addEventListener('click', () => newGame());
$('overlay-actions').addEventListener('click', (e) => {
  if (e.target.closest('button')?.dataset.act === 'new') newGame(false);
});
keys({
  1: () => tapDie(0), 2: () => tapDie(1), 3: () => tapDie(2),
  4: () => tapDie(3), 5: () => tapDie(4), 6: () => tapDie(5),
  r: reroll,
  p: mainButton,
});

// ---- Start -------------------------------------------------------------------

buildSheet();
persist();
render();
trackSession(GAME_ID);
startShell({
  help: {
    title: 'Comment jouer à Dés brillants',
    html: `<p>Six manches. Lancez six dés, prenez-en un, cochez-le sur la feuille, et laissez les bonus s’enchaîner. Visez le plus gros total.</p>
      <h3>Les dés</h3>
      <p>Rubis, Saphir, Émeraude, Ambre et Améthyste ne cochent que leur zone. Le <b>Diamant</b> (blanc) joue n’importe quelle couleur.</p>
      <h3>Une manche</h3>
      <ul>
        <li><b>Bonus de manche</b> : relance (1 et 3), +1 (2), un bonus X ou un 6 (4), rien (5 et 6).</li>
        <li><b>Trois choix</b> : touchez un dé (les cases possibles s’allument), puis la case. Les dés <b>plus petits</b> que le dé pris vont au plateau. Les autres sont relancés. Si aucun dé ne convient, Passer prend le plus petit sans le cocher.</li>
        <li><b>Plateau</b> : ensuite, les six dés sont relancés et les trois plus petits forment le plateau. Prenez-en un. Si aucun ne convient, reprenez l’un de vos dés de la manche.</li>
        <li><b>Relancer</b> : avant de choisir, relance les dés restants.</li>
        <li><b>+1</b> : à la fin de votre tour, et une dernière fois après la manche 6, reprenez un dé quelconque (chacun une fois). Touchez Terminer pour finir. Au maximum 7 relances et 7 +1 : le surplus est perdu.</li>
      </ul>
      <h3>Les zones</h3>
      <ul>
        <li><b>Rubis</b> : cochez une case portant le chiffre du dé. Les ★ sont déjà cochées. Colonne complète : 9, 13, 17 ou 21 points. Ligne complète : bonus. Diagonale : relance.</li>
        <li><b>Saphir</b> : la somme du dé Saphir et du Diamant (toujours les deux), de 2 à 12. Points selon les cases cochées : 1, 3, 5, 8, 12, 17, 23, 30, 38, 47, 57.</li>
        <li><b>Émeraude</b> : de gauche à droite, le dé doit valoir au moins le seuil de la case. Points : 1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 66.</li>
        <li><b>Ambre</b> : écrivez la valeur du dé. Les cases ×2 et ×3 multiplient. Points : la somme.</li>
        <li><b>Améthyste</b> : la valeur doit être plus grande que la précédente, sauf après un 6. Points : la somme.</li>
      </ul>
      <h3>Bonus</h3>
      <ul>
        <li>↻ relance, +1, ◆ bijou.</li>
        <li>✕ de couleur : une case de cette zone, au choix, sans tenir compte du dé (Émeraude : la suivante). Vous pouvez l’ignorer.</li>
        <li>Chiffre de couleur : cette valeur s’écrit dans la case suivante de la zone.</li>
        <li>Les bonus s’enchaînent. Un bonus sans case libre est perdu.</li>
      </ul>
      <h3>Fin de partie</h3>
      <p>Total = Rubis + Saphir + Émeraude + Ambre + Améthyste + <b>bijoux × la plus petite des cinq zones</b>.</p>
      <p>La partie est enregistrée après chaque action.</p>`,
  },
  beforeReload: persist,
});
