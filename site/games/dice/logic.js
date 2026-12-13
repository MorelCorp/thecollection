// Dés brillants: rules (DOM-free, no storage). The sheet is data (SHEETS); the zone
// rule types (grid, sum, threshold, multiplier, rising) are code below.
//
// State is one plain JSON object. Every public function returns a NEW state (the input
// is never mutated) and throws on an illegal action (the page only offers legal ones).
//
// Flow (state.phase). Rules follow That's Pretty Clever (official + solo variant):
//   'active'  take a die (pick) or reroll. Up to 3 picks per turn. A die with a legal box
//             MUST be taken; only when no available die can be marked anywhere does `pass`
//             take the LOWEST available die (ties: lower index) without marking it (wasted).
//   'bonus'   a choice bonus waits in state.pending[0] (resolveBonus / skipBonus).
//   'plusOne' window to spend «+1» (usePlusOne) or end it (pass). Windows exist only at the
//             end of the active turn (stage 'turn') and once after the round-6 tray pick
//             (stage 'end'). In a window each of the 6 dice may be taken once (plusUsed).
//   'tray'    solo tray pick: take one of the 3 tray dice (pick). If no tray die can be
//             marked, the dice of the active turn's slots become pickable instead (with the
//             value they had when taken, state.slotValues). If neither works, pass skips it.
//   'over'    after round 6.
// Rolling happens as soon as it is due, so a saved game never rerolls on resume.
// The only exception: the tray roll happens when the «+1» window after the active turn
// closes, so pass / resolveBonus / skipBonus / usePlusOne take an optional rng.

export const ZONES = ['rubis', 'saphir', 'emeraude', 'ambre', 'amethyste'];
// Die index -> colour. Die 5 is the Diamant (wild).
export const DICE = ['rubis', 'saphir', 'emeraude', 'ambre', 'amethyste', 'diamant'];
export const DIAMANT = 5;
export const MAX_ACTIONS = 7;
export const PICKS_PER_TURN = 3;
export const TRAY_SIZE = 3;

const mark = (zone) => ({ type: 'mark', zone });
const value = (zone, v) => ({ type: 'value', zone, value: v });
const REROLL = { type: 'reroll' };
const PLUS = { type: 'plus' };
const BIJOU = { type: 'bijou' };

export const SHEETS = {
  joyaux: {
    id: 'joyaux',
    name: 'Joyaux',
    rounds: 6,
    // Round bonuses; round 4 is a choice: an X in any zone, or a 6 in Ambre / Améthyste.
    roundBonuses: { 1: REROLL, 2: PLUS, 3: REROLL, 4: { type: 'round4' } },
    rubis: {
      // null = ★ cell, marked from the start.
      grid: [
        [4, null, 1, 6],
        [2, 5, 3, null],
        [null, 6, 2, 5],
        [1, 3, null, 4],
      ],
      rowBonuses: [mark('emeraude'), BIJOU, value('ambre', 5), mark('saphir')],
      colPoints: [9, 13, 17, 21],
      diagonal: { cells: [[0, 0], [1, 1], [2, 2], [3, 3]], bonus: REROLL },
    },
    saphir: {
      // Boxes in reading order = sums 2..12 (box index = sum - 2).
      layout: [[2, 3, 4, 5], [6, 7, 8, 9], [10, 11, 12]],
      rowBonuses: [value('amethyste', 6), BIJOU, value('ambre', 6)],
      colBonuses: [PLUS, mark('rubis'), REROLL, mark('emeraude')],
      scores: [1, 3, 5, 8, 12, 17, 23, 30, 38, 47, 57],
    },
    emeraude: {
      thresholds: [1, 2, 3, 4, 1, 2, 3, 4, 5, 5, 6],
      scores: [1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 66],
      boxBonuses: { 3: REROLL, 5: mark('saphir'), 7: PLUS, 8: BIJOU, 10: value('amethyste', 6) }, // 1-based box
    },
    ambre: {
      multipliers: [1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 3],
      boxBonuses: { 2: REROLL, 5: mark('rubis'), 7: BIJOU, 8: PLUS, 10: mark('emeraude') }, // 1-based box
    },
    amethyste: {
      boxes: 11,
      boxBonuses: {
        2: PLUS, 4: mark('rubis'), 5: REROLL, 6: BIJOU, 7: mark('saphir'),
        8: PLUS, 9: value('ambre', 6), 10: mark('emeraude'), 11: REROLL,
      }, // 1-based box
    },
  },
};

const clone = (s) => JSON.parse(JSON.stringify(s));
const sheetOf = (s) => SHEETS[s.sheetId];
const roll = (rng) => 1 + Math.floor(rng() * 6);

// ---------------------------------------------------------------- zone helpers

const flatSaphir = (sh) => sh.saphir.layout.flat();
const AMBRE_SIZE = (sh) => sh.ambre.multipliers.length;

function fitsRising(prev, v) {
  return prev === undefined || prev === 6 || v > prev;
}

// Boxes of `zone` that a value `v` can mark (for Saphir `v` is the sum).
function zoneTargets(s, zone, v) {
  const sh = sheetOf(s);
  const m = s.marks;
  const out = [];
  if (zone === 'rubis') {
    sh.rubis.grid.flat().forEach((n, i) => { if (n === v && !m.rubis[i]) out.push({ zone, box: i }); });
  } else if (zone === 'saphir') {
    const i = flatSaphir(sh).indexOf(v);
    if (i >= 0 && !m.saphir[i]) out.push({ zone, box: i });
  } else if (zone === 'emeraude') {
    const i = m.emeraude.length;
    if (i < sh.emeraude.thresholds.length && v >= sh.emeraude.thresholds[i]) out.push({ zone, box: i });
  } else if (zone === 'ambre') {
    if (m.ambre.length < AMBRE_SIZE(sh)) out.push({ zone, box: m.ambre.length });
  } else if (zone === 'amethyste') {
    const i = m.amethyste.length;
    if (i < sh.amethyste.boxes && fitsRising(m.amethyste[i - 1], v)) out.push({ zone, box: i });
  }
  return out;
}

// Next box of a sequential zone, ignoring the die rule (forced bonuses); null if full.
function nextBox(s, zone) {
  const sh = sheetOf(s);
  const size = zone === 'emeraude' ? sh.emeraude.thresholds.length
    : zone === 'ambre' ? AMBRE_SIZE(sh) : sh.amethyste.boxes;
  return s.marks[zone].length < size ? s.marks[zone].length : null;
}

function gain(s, key) {
  s[key] = Math.min(MAX_ACTIONS, s[key] + 1); // extra earned are lost
}

// Marks a box (mutates s) and queues the bonuses it earns. For rubis/saphir `box` is the
// cell; for the sequential zones it must be the next box and `v` is the value written.
function applyMark(s, zone, box, v) {
  const sh = sheetOf(s);
  const m = s.marks;
  const earned = [];
  if (zone === 'rubis') {
    m.rubis[box] = true;
    const r = Math.floor(box / 4);
    if ([0, 1, 2, 3].every((k) => m.rubis[r * 4 + k])) earned.push(sh.rubis.rowBonuses[r]);
    const d = sh.rubis.diagonal;
    if (d.cells.some(([dr, dc]) => dr * 4 + dc === box) && d.cells.every(([dr, dc]) => m.rubis[dr * 4 + dc])) {
      earned.push(d.bonus);
    }
  } else if (zone === 'saphir') {
    m.saphir[box] = true;
    const layout = sh.saphir.layout;
    let idx = 0;
    let row = 0;
    let col = 0;
    layout.forEach((cells, r) => cells.forEach((_, c) => { if (idx++ === box) { row = r; col = c; } }));
    const base = layout.slice(0, row).reduce((n, r) => n + r.length, 0);
    if (layout[row].every((_, k) => m.saphir[base + k])) earned.push(sh.saphir.rowBonuses[row]);
    let full = true;
    let bi = 0;
    layout.forEach((cells) => {
      cells.forEach((_, c) => { if (c === col && !m.saphir[bi]) full = false; bi++; });
    });
    if (full) earned.push(sh.saphir.colBonuses[col]);
  } else {
    m[zone].push(v);
    const b = sh[zone].boxBonuses[m[zone].length];
    if (b) earned.push(b);
  }
  s.pending.push(...earned);
}

// ---------------------------------------------------------------- bonus queue

const isChoice = (b) => b.type === 'round4' || (b.type === 'mark' && (b.zone === 'rubis' || b.zone === 'saphir'));

// Boxes the player can choose for the bonus at the head of the queue.
function choicesFor(s, b) {
  const sh = sheetOf(s);
  if (b.type === 'round4') { // an X in any zone, or a 6 in Ambre / Améthyste
    const out = [];
    for (const z of ['rubis', 'saphir']) out.push(...xTargets(s, z));
    const e = nextBox(s, 'emeraude');
    if (e !== null) out.push({ zone: 'emeraude', box: e });
    out.push(...zoneTargets(s, 'ambre', 6), ...zoneTargets(s, 'amethyste', 6));
    return out;
  }
  return xTargets(s, b.zone);
}

// Every unmarked box of a grid-like zone (Rubis cell, Saphir sum).
function xTargets(s, zone) {
  const sh = sheetOf(s);
  const cells = zone === 'rubis' ? sh.rubis.grid.flat() : flatSaphir(sh);
  return cells.map((_, i) => i).filter((i) => !s.marks[zone][i]).map((box) => ({ zone, box }));
}

// Applies forced bonuses, drops impossible ones, stops at the first real choice.
function drain(s) {
  while (s.pending.length) {
    const b = s.pending[0];
    if (isChoice(b)) {
      if (!choicesFor(s, b).length) { s.pending.shift(); continue; }
      return true;
    }
    s.pending.shift();
    if (b.type === 'reroll') gain(s, 'rerolls');
    else if (b.type === 'plus') gain(s, 'plusOnes');
    else if (b.type === 'bijou') s.bijou += 1;
    else if (b.type === 'mark') { // Émeraude X: next box, die rule ignored
      const box = nextBox(s, b.zone);
      if (box !== null) applyMark(s, b.zone, box, sheetOf(s).emeraude.thresholds[box]);
    } else if (b.type === 'value') { // Ambre 5/6, Améthyste 6: written in the next box
      const box = nextBox(s, b.zone);
      if (box !== null && (b.zone !== 'amethyste' || fitsRising(s.marks.amethyste[box - 1], b.value))) {
        applyMark(s, b.zone, box, b.value);
      }
    }
  }
  return false;
}

// Runs the queue, then enters `next` (or waits in 'bonus' on a choice).
function settle(s, next, rng) {
  if (drain(s)) {
    s.phase = 'bonus';
    s.after = next;
    return s;
  }
  s.after = null;
  return enter(s, next, rng);
}

function enter(s, next, rng) {
  if (next === 'active') {
    s.phase = 'active';
  } else if (next === 'window:turn') {
    s.stage = 'turn';
    s.plusUsed = [];
    return enter(s, 'window', rng);
  } else if (next === 'window:end') { // only after the last round's tray pick
    if (s.round < sheetOf(s).rounds) return enter(s, 'roundEnd', rng);
    s.stage = 'end';
    s.plusUsed = [];
    return enter(s, 'window', rng);
  } else if (next === 'window') {
    if (s.plusOnes > 0) s.phase = 'plusOne';
    else return enter(s, s.stage === 'turn' ? 'tray' : 'roundEnd', rng);
  } else if (next === 'tray') {
    s.stage = null;
    s.dice = s.dice.map(() => roll(rng));
    const order = s.dice.map((v, i) => i).sort((a, b) => s.dice[a] - s.dice[b] || a - b);
    s.diceState = s.dice.map(() => 'table');
    order.slice(0, TRAY_SIZE).forEach((i) => { s.diceState[i] = 'tray'; });
    s.phase = 'tray';
  } else if (next === 'roundEnd') {
    s.stage = null;
    if (s.round >= sheetOf(s).rounds) s.phase = 'over';
    else return startRound(s, rng);
  }
  return s;
}

function startRound(s, rng) {
  s.round += 1;
  s.slots = [];
  s.wasted = [];
  s.slotValues = [null, null, null, null, null, null];
  s.plusUsed = [];
  s.stage = null;
  s.dice = s.dice.map(() => roll(rng));
  s.diceState = s.dice.map(() => 'available');
  const b = sheetOf(s).roundBonuses[s.round];
  if (b) s.pending.push(b);
  return settle(s, 'active', rng);
}

// ---------------------------------------------------------------- public API

export function newGame(sheetId = 'joyaux', rng = Math.random) {
  const sh = SHEETS[sheetId];
  if (!sh) throw new Error('unknown sheet ' + sheetId);
  const s = {
    sheetId,
    round: 0,
    phase: 'active',
    after: null,
    stage: null,
    dice: [1, 1, 1, 1, 1, 1],
    diceState: ['available', 'available', 'available', 'available', 'available', 'available'],
    slots: [],
    wasted: [],
    slotValues: [null, null, null, null, null, null],
    plusUsed: [],
    marks: {
      rubis: sh.rubis.grid.flat().map((n) => n === null),
      saphir: flatSaphir(sh).map(() => false),
      emeraude: [],
      ambre: [],
      amethyste: [],
    },
    rerolls: 0,
    plusOnes: 0,
    bijou: 0,
    pending: [],
  };
  return startRound(s, rng);
}

// The value a die marks with. Saphir always uses both dice (current values, whichever
// die was taken). In the tray fallback a slot die keeps the value it had when taken.
function dieValue(s, dieIndex, zone) {
  if (zone === 'saphir') return s.dice[1] + s.dice[DIAMANT];
  if (s.phase === 'tray' && s.diceState[dieIndex] === 'slot' && s.slotValues[dieIndex] !== null) return s.slotValues[dieIndex];
  return s.dice[dieIndex];
}

function rawTargets(s, dieIndex) {
  const zones = dieIndex === DIAMANT ? ZONES : [ZONES[dieIndex]];
  return zones.flatMap((z) => zoneTargets(s, z, dieValue(s, dieIndex, z)));
}

// In the tray phase the active turn's slot dice are pickable only if no tray die is.
function trayFallback(s) {
  return !s.diceState.some((d, i) => d === 'tray' && rawTargets(s, i).length);
}

function dieUsable(s, dieIndex) {
  const d = s.diceState[dieIndex];
  if (s.phase === 'active') return d === 'available';
  if (s.phase === 'tray') {
    if (d === 'tray') return true;
    return d === 'slot' && !s.wasted.includes(dieIndex) && s.slotValues[dieIndex] !== null && trayFallback(s);
  }
  if (s.phase === 'plusOne') return !s.plusUsed.includes(dieIndex);
  return false;
}

// Boxes the die can mark right now: [{ zone, box }].
export function legalTargets(s, dieIndex) {
  if (!(dieIndex >= 0 && dieIndex < 6) || !dieUsable(s, dieIndex)) return [];
  return rawTargets(s, dieIndex);
}

// Choices for the bonus waiting at the head of the queue ([] when none).
export function bonusTargets(s) {
  return s.phase === 'bonus' && s.pending.length ? choicesFor(s, s.pending[0]) : [];
}

const sameTarget = (list, t) => !!t && list.some((x) => x.zone === t.zone && x.box === t.box);

function markWithDie(s, dieIndex, target) {
  const v = dieValue(s, dieIndex, target.zone);
  applyMark(s, target.zone, target.box, v);
}

// Takes a die and marks it: during the active turn (slot) or on the tray pick.
export function pick(state, dieIndex, target, rng = Math.random) {
  const s = clone(state);
  if (s.phase !== 'active' && s.phase !== 'tray') throw new Error('cannot pick in phase ' + s.phase);
  if (!sameTarget(legalTargets(s, dieIndex), target)) throw new Error('illegal target');
  markWithDie(s, dieIndex, target);
  if (s.phase === 'tray') {
    s.diceState[dieIndex] = 'slot';
    return settle(s, 'window:end', rng);
  }
  const taken = s.dice[dieIndex];
  s.slotValues[dieIndex] = taken;
  s.diceState[dieIndex] = 'slot';
  s.slots.push(dieIndex);
  s.dice.forEach((v, i) => { if (s.diceState[i] === 'available' && v < taken) s.diceState[i] = 'tray'; });
  return afterPick(s, rng);
}

function afterPick(s, rng) {
  const left = s.diceState.some((d) => d === 'available');
  if (s.slots.length >= PICKS_PER_TURN || !left) return settle(s, 'window:turn', rng);
  s.dice = s.dice.map((v, i) => (s.diceState[i] === 'available' ? roll(rng) : v));
  return settle(s, 'active', rng);
}

// Rerolls every die still available (active turn only).
export function reroll(state, rng = Math.random) {
  const s = clone(state);
  if (s.phase !== 'active') throw new Error('cannot reroll in phase ' + s.phase);
  if (s.rerolls < 1) throw new Error('no reroll left');
  s.rerolls -= 1;
  s.dice = s.dice.map((v, i) => (s.diceState[i] === 'available' ? roll(rng) : v));
  return s;
}

// Spends one «+1»: take any of the 6 dice as it lies and mark it again.
export function usePlusOne(state, dieIndex, target, rng = Math.random) {
  const s = clone(state);
  if (s.phase !== 'plusOne') throw new Error('cannot use +1 in phase ' + s.phase);
  if (s.plusOnes < 1) throw new Error('no +1 left');
  if (!sameTarget(legalTargets(s, dieIndex), target)) throw new Error('illegal target');
  s.plusOnes -= 1;
  s.plusUsed.push(dieIndex);
  markWithDie(s, dieIndex, target);
  return settle(s, 'window', rng);
}

// Active: only when no available die can be marked anywhere; takes the lowest available
// die (ties: lower index) into a slot without marking it. Tray: skip the tray pick, only
// when nothing can be marked. +1 window: close it.
export function pass(state, rng = Math.random) {
  const s = clone(state);
  if (s.phase === 'active') {
    const avail = s.dice.map((_, i) => i).filter((i) => s.diceState[i] === 'available');
    if (avail.some((i) => legalTargets(s, i).length)) throw new Error('a die can be marked: pick one');
    const low = avail.sort((a, b) => s.dice[a] - s.dice[b] || a - b)[0];
    s.diceState[low] = 'slot';
    s.slots.push(low);
    s.wasted.push(low);
    s.slotValues[low] = s.dice[low]; // kept for display only: a wasted die is never pickable
    return afterPick(s, rng);
  }
  if (s.phase === 'tray') {
    if (s.dice.some((_, i) => legalTargets(s, i).length)) throw new Error('a die can be marked: pick one');
    return settle(s, 'window:end', rng);
  }
  if (s.phase === 'plusOne') return enter(s, s.stage === 'turn' ? 'tray' : 'roundEnd', rng);
  throw new Error('cannot pass in phase ' + s.phase);
}

// Answers the choice bonus at the head of the queue with a { zone, box } target.
export function resolveBonus(state, choice, rng = Math.random) {
  const s = clone(state);
  if (s.phase !== 'bonus') throw new Error('no bonus to resolve');
  const b = s.pending[0];
  if (!sameTarget(choicesFor(s, b), choice)) throw new Error('illegal bonus target');
  s.pending.shift();
  if (b.type === 'round4' && (choice.zone === 'ambre' || choice.zone === 'amethyste')) applyMark(s, choice.zone, choice.box, 6);
  else if (choice.zone === 'emeraude') applyMark(s, 'emeraude', choice.box, sheetOf(s).emeraude.thresholds[choice.box]);
  else applyMark(s, choice.zone, choice.box, null);
  return settle(s, s.after, rng);
}

// Declines the choice bonus at the head of the queue.
export function skipBonus(state, rng = Math.random) {
  const s = clone(state);
  if (s.phase !== 'bonus') throw new Error('no bonus to skip');
  s.pending.shift();
  return settle(s, s.after, rng);
}

export const isOver = (s) => s.phase === 'over';

export function score(s) {
  const sh = sheetOf(s);
  const m = s.marks;
  let rubis = 0;
  for (let c = 0; c < 4; c++) if ([0, 1, 2, 3].every((r) => m.rubis[r * 4 + c])) rubis += sh.rubis.colPoints[c];
  const n = m.saphir.filter(Boolean).length;
  const saphir = n ? sh.saphir.scores[n - 1] : 0;
  const emeraude = m.emeraude.length ? sh.emeraude.scores[m.emeraude.length - 1] : 0;
  const ambre = m.ambre.reduce((t, v, i) => t + v * sh.ambre.multipliers[i], 0);
  const amethyste = m.amethyste.reduce((t, v) => t + v, 0);
  const bijouCount = s.bijou;
  const bijou = bijouCount * Math.min(rubis, saphir, emeraude, ambre, amethyste);
  return { rubis, saphir, emeraude, ambre, amethyste, bijouCount, bijou, total: rubis + saphir + emeraude + ambre + amethyste + bijou };
}

export function isValidState(s) {
  if (!s || typeof s !== 'object' || !SHEETS[s.sheetId]) return false;
  const sh = SHEETS[s.sheetId];
  const isArr = (a, n) => Array.isArray(a) && (n === undefined || a.length === n);
  const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  if (!int(s.round, 1, sh.rounds)) return false;
  if (!['active', 'bonus', 'plusOne', 'tray', 'over'].includes(s.phase)) return false;
  if (!isArr(s.dice, 6) || !s.dice.every((v) => int(v, 1, 6))) return false;
  if (!isArr(s.diceState, 6) || !s.diceState.every((d) => ['available', 'slot', 'tray', 'table'].includes(d))) return false;
  if (!isArr(s.slots) || s.slots.length > PICKS_PER_TURN || !s.slots.every((d) => int(d, 0, 5))) return false;
  if (!isArr(s.wasted) || !s.wasted.every((d) => int(d, 0, 5))) return false;
  if (!isArr(s.plusUsed) || !s.plusUsed.every((d) => int(d, 0, 5))) return false;
  if (!isArr(s.slotValues, 6) || !s.slotValues.every((v) => v === null || int(v, 1, 6))) return false;
  if (!int(s.rerolls, 0, MAX_ACTIONS) || !int(s.plusOnes, 0, MAX_ACTIONS) || !int(s.bijou, 0, 99)) return false;
  if (!isArr(s.pending)) return false;
  if (s.phase === 'bonus' && !s.pending.length) return false;
  const m = s.marks;
  if (!m || !isArr(m.rubis, 16) || !isArr(m.saphir, 11)) return false;
  if (!m.rubis.every((b) => typeof b === 'boolean') || !m.saphir.every((b) => typeof b === 'boolean')) return false;
  const seq = (a, max) => isArr(a) && a.length <= max && a.every((v) => int(v, 1, 6));
  if (!seq(m.emeraude, sh.emeraude.thresholds.length) || !seq(m.ambre, AMBRE_SIZE(sh)) || !seq(m.amethyste, sh.amethyste.boxes)) return false;
  return true;
}
