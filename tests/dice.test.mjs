// Dés brillants: rules (site/games/dice/logic.js). Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../site/games/dice/logic.js';

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// An rng that yields the given die values in order (then repeats the last one).
function dieRng(values) {
  let i = 0;
  return () => (values[Math.min(i++, values.length - 1)] - 1) / 6 + 0.01;
}
const ZEROS = () => 0; // every die rolls 1
const clone = (s) => JSON.parse(JSON.stringify(s));

// A state in round `round`, phase active, dice as given, nothing marked beyond the stars.
function setup(over = {}, dice = [1, 1, 1, 1, 1, 1]) {
  const s = clone(L.newGame('joyaux', ZEROS));
  s.round = 5; // no round bonus, no rerolls from round 1
  s.rerolls = 0;
  s.plusOnes = 0;
  s.pending = [];
  s.phase = 'active';
  s.dice = dice.slice();
  s.diceState = dice.map(() => 'available');
  s.slots = [];
  return Object.assign(s, over);
}

// Every zone full except Saphir (only the sum-2 box marked): with all dice at 1 nothing
// can be marked, so every pick must be passed.
function stuck(s) {
  s.marks.rubis = s.marks.rubis.map(() => true);
  s.marks.emeraude = Array(11).fill(6);
  s.marks.ambre = Array(11).fill(1);
  s.marks.amethyste = [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5];
  s.marks.saphir = s.marks.saphir.map((_, i) => i === 0);
  return s;
}
// Two wasted picks already made: the next (third) pick ends the turn.
function lastPick(s) {
  s.slots = [0, 1];
  s.wasted = [0, 1];
  s.diceState[0] = 'slot';
  s.diceState[1] = 'slot';
  return s;
}
// Skips a whole round of a stuck sheet (3 passes, closes windows, passes the tray pick).
function skipRound(s) {
  s.rerolls = 0; s.plusOnes = 0;
  for (let i = 0; i < 3; i++) s = L.pass(s, ZEROS);
  assert.equal(s.phase, 'tray');
  return L.pass(s, ZEROS);
}
// A tray-phase state with the given dice and states.
function trayState(dice, states, over = {}) {
  const s = setup({ phase: 'tray', ...over }, dice);
  s.diceState = states;
  return s;
}

const has = (list, zone, box) => list.some((t) => t.zone === zone && t.box === box);

test('a new game is valid, JSON-safe, in round 1 with its bonus', () => {
  const s = L.newGame('joyaux', mulberry32(1));
  assert.ok(L.isValidState(s));
  assert.ok(L.isValidState(JSON.parse(JSON.stringify(s))));
  assert.ok(!L.isValidState(null));
  assert.equal(s.round, 1);
  assert.equal(s.phase, 'active');
  assert.equal(s.rerolls, 1);
  assert.equal(s.plusOnes, 0);
  assert.ok(s.dice.every((v) => v >= 1 && v <= 6));
  assert.equal(s.marks.rubis.filter(Boolean).length, 4); // the four ★
  assert.throws(() => L.newGame('nope'));
});

test('the sheet matches the spec numbers', () => {
  const j = L.SHEETS.joyaux;
  assert.equal(j.rubis.grid.flat().filter((n) => n === null).length, 4);
  assert.deepEqual(j.rubis.colPoints, [9, 13, 17, 21]);
  assert.deepEqual(j.saphir.scores, [1, 3, 5, 8, 12, 17, 23, 30, 38, 47, 57]);
  assert.deepEqual(j.emeraude.thresholds, [1, 2, 3, 4, 1, 2, 3, 4, 5, 5, 6]);
  assert.deepEqual(j.emeraude.scores, [1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 66]);
  assert.deepEqual(j.saphir.layout.flat(), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test('round bonuses: reroll, +1, reroll, round-4 choice, none', () => {
  let s = stuck(L.newGame('joyaux', ZEROS));
  assert.deepEqual([s.rerolls, s.plusOnes], [1, 0]);
  s = skipRound(s);
  assert.equal(s.round, 2);
  assert.deepEqual([s.rerolls, s.plusOnes], [0, 1]);
  s = skipRound(s);
  assert.equal(s.round, 3);
  assert.deepEqual([s.rerolls, s.plusOnes], [1, 0]);
  s = skipRound(s);
  assert.equal(s.round, 4);
  assert.equal(s.phase, 'bonus');
  assert.equal(s.pending[0].type, 'round4');
  s = L.skipBonus(s);
  assert.equal(s.phase, 'active');
  s = skipRound(s);
  assert.equal(s.round, 5);
  assert.equal(s.phase, 'active');
  assert.deepEqual([s.rerolls, s.plusOnes, s.pending.length], [0, 0, 0]);
});

test('round 4: an X in any zone, or a 6 in Ambre / Améthyste', () => {
  const s = setup({ phase: 'bonus', after: 'active', pending: [{ type: 'round4' }] });
  const t = L.bonusTargets(s);
  assert.equal(t.filter((x) => x.zone === 'rubis').length, 12); // the 4 ★ are marked
  assert.equal(t.filter((x) => x.zone === 'saphir').length, 11);
  assert.deepEqual(t.filter((x) => x.zone === 'emeraude'), [{ zone: 'emeraude', box: 0 }]);
  assert.deepEqual(t.filter((x) => x.zone === 'ambre'), [{ zone: 'ambre', box: 0 }]);
  assert.deepEqual(t.filter((x) => x.zone === 'amethyste'), [{ zone: 'amethyste', box: 0 }]);
  assert.ok(!has(t, 'rubis', 1)); // a star
  const a = L.resolveBonus(s, { zone: 'ambre', box: 0 }, ZEROS);
  assert.deepEqual(a.marks.ambre, [6]);
  assert.equal(a.phase, 'active');
  assert.deepEqual(L.resolveBonus(s, { zone: 'amethyste', box: 0 }, ZEROS).marks.amethyste, [6]);
  assert.equal(L.resolveBonus(s, { zone: 'emeraude', box: 0 }, ZEROS).marks.emeraude.length, 1);
  assert.ok(L.resolveBonus(s, { zone: 'rubis', box: 0 }, ZEROS).marks.rubis[0]);
  assert.ok(L.resolveBonus(s, { zone: 'saphir', box: 10 }, ZEROS).marks.saphir[10]);
  assert.throws(() => L.resolveBonus(s, { zone: 'ambre', box: 1 }));
  assert.throws(() => L.resolveBonus(s, { zone: 'rubis', box: 1 }));
  // Émeraude X ignores the threshold and Améthyste after a 6 still fits
  const e = clone(s);
  e.marks.emeraude = [1, 2, 3, 4, 1, 2, 3, 4, 5, 5];
  assert.ok(has(L.bonusTargets(e), 'emeraude', 10));
  e.marks.emeraude.push(6);
  assert.ok(!L.bonusTargets(e).some((x) => x.zone === 'emeraude'));
  e.marks.amethyste = [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5];
  assert.ok(!L.bonusTargets(e).some((x) => x.zone === 'amethyste'));
  assert.ok(L.skipBonus(s).phase === 'active');
});

test('round 4 starts with the choice pending, after the dice are rolled', () => {
  let s = stuck(setup({ round: 3 }));
  s.marks.saphir[0] = true;
  s = lastPick(s);
  s = L.pass(s, ZEROS); // third wasted pick -> tray
  s = L.pass(s, ZEROS); // tray: nothing to mark -> round 4
  assert.equal(s.round, 4);
  assert.equal(s.phase, 'bonus');
  assert.ok(s.diceState.every((d) => d === 'available'));
  assert.equal(L.bonusTargets(s).length, 10); // only Saphir X: the rest is full
});

test('legal targets: Rubis needs the matching number on an unmarked cell', () => {
  const s = setup({}, [2, 1, 1, 1, 1, 1]);
  assert.deepEqual(L.legalTargets(s, 0), [{ zone: 'rubis', box: 4 }, { zone: 'rubis', box: 10 }]);
  s.marks.rubis[4] = true;
  assert.deepEqual(L.legalTargets(s, 0), [{ zone: 'rubis', box: 10 }]);
});

test('legal targets: a coloured die only marks its own zone, Diamant any', () => {
  const s = setup({}, [3, 1, 4, 5, 6, 2]);
  assert.ok(L.legalTargets(s, 3).every((t) => t.zone === 'ambre'));
  const zones = new Set(L.legalTargets(setup({}, [1, 1, 1, 1, 1, 1]), 5).map((t) => t.zone));
  assert.deepEqual([...zones].sort(), ['ambre', 'amethyste', 'emeraude', 'rubis', 'saphir']);
});

test('Diamant on Saphir and Saphir itself both mark the sum of both dice', () => {
  const s = setup({}, [1, 3, 1, 1, 1, 4]); // 3 + 4 = 7 -> box 5
  assert.deepEqual(L.legalTargets(s, 1), [{ zone: 'saphir', box: 5 }]);
  assert.ok(has(L.legalTargets(s, 5), 'saphir', 5));
  s.marks.saphir[5] = true;
  assert.deepEqual(L.legalTargets(s, 1), []);
  assert.ok(!L.legalTargets(s, 5).some((t) => t.zone === 'saphir'));
  const t = setup({}, [1, 3, 1, 1, 1, 4]);
  const a = L.pick(t, 1, { zone: 'saphir', box: 5 }, ZEROS);
  assert.ok(a.marks.saphir[5]);
  const b = L.pick(t, 5, { zone: 'saphir', box: 5 }, ZEROS);
  assert.ok(b.marks.saphir[5]);
});

test('Émeraude: the next box needs a die at least its threshold', () => {
  let s = setup({}, [1, 1, 3, 1, 1, 1]);
  assert.deepEqual(L.legalTargets(s, 2), [{ zone: 'emeraude', box: 0 }]);
  s.marks.emeraude = [1, 2, 3]; // next threshold is 4
  assert.deepEqual(L.legalTargets(s, 2), []);
  s.dice[2] = 4;
  assert.deepEqual(L.legalTargets(s, 2), [{ zone: 'emeraude', box: 3 }]);
  s.marks.emeraude = [1, 2, 3, 4, 1, 2, 3, 4, 5, 5];
  s.dice[2] = 5;
  assert.deepEqual(L.legalTargets(s, 2), []); // box 11 needs a 6
  s.dice[2] = 6;
  assert.equal(L.legalTargets(s, 2).length, 1);
  s.marks.emeraude.push(6);
  assert.deepEqual(L.legalTargets(s, 2), []); // full
});

test('Ambre takes any value in the next box', () => {
  const s = setup({}, [1, 1, 1, 2, 1, 1]);
  assert.deepEqual(L.legalTargets(s, 3), [{ zone: 'ambre', box: 0 }]);
});

test('Améthyste must rise, except after a 6', () => {
  const s = setup({}, [1, 1, 1, 1, 3, 1]);
  assert.deepEqual(L.legalTargets(s, 4), [{ zone: 'amethyste', box: 0 }]);
  s.marks.amethyste = [3];
  assert.deepEqual(L.legalTargets(s, 4), []); // 3 is not > 3
  s.dice[4] = 4;
  assert.equal(L.legalTargets(s, 4).length, 1);
  s.marks.amethyste = [6];
  s.dice[4] = 1;
  assert.deepEqual(L.legalTargets(s, 4), [{ zone: 'amethyste', box: 1 }]);
  s.marks.amethyste = [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5];
  s.dice[4] = 6;
  assert.deepEqual(L.legalTargets(s, 4), [{ zone: 'amethyste', box: 11 }].filter(() => false));
});

test('dice that are not available have no targets', () => {
  const s = setup({}, [2, 1, 1, 1, 1, 1]);
  s.diceState[0] = 'tray';
  assert.deepEqual(L.legalTargets(s, 0), []);
  assert.deepEqual(L.legalTargets(s, 9), []);
});

test('tray rule: lower dice go to the tray, equal and higher stay', () => {
  const s = setup({}, [4, 2, 4, 5, 1, 6]);
  const r = L.pick(s, 0, { zone: 'rubis', box: 0 }, ZEROS);
  assert.deepEqual(r.diceState, ['slot', 'tray', 'available', 'available', 'tray', 'available']);
  assert.deepEqual(r.slots, [0]);
  assert.equal(r.phase, 'active');
  // the dice still available were rolled again (rng 0 -> 1)
  assert.deepEqual([r.dice[2], r.dice[3], r.dice[5]], [1, 1, 1]);
  assert.deepEqual([r.dice[1], r.dice[4]], [2, 1]); // tray dice keep their value
  assert.deepEqual(s.diceState, ['available', 'available', 'available', 'available', 'available', 'available'], 'input is not mutated');
});

test('the turn ends early when no die is left', () => {
  const s = setup({}, [6, 2, 3, 1, 1, 4]);
  s.marks.rubis[2] = false;
  const r = L.pick(s, 0, { zone: 'rubis', box: 3 }, ZEROS); // 6 takes everything below it
  assert.deepEqual(r.slots, [0]); // every other die went to the tray: turn over
  assert.equal(r.phase, 'tray'); // no +1 held: straight to the tray pick
});

test('the turn ends after three picks, then the solo tray picks the 3 lowest (ties: lower index)', () => {
  let s = setup({}, [1, 1, 1, 1, 1, 1]);
  s.marks.rubis[0] = false;
  s = L.pick(s, 0, { zone: 'rubis', box: 12 }, ZEROS);  // takes a 1: nothing is lower
  s.dice = [1, 1, 1, 1, 1, 1];
  s = L.pick(s, 1, L.legalTargets(s, 1)[0], ZEROS);
  s.dice[3] = 1;
  assert.equal(s.slots.length, 2);
  s = L.pick(s, 3, { zone: 'ambre', box: 0 }, dieRng([5, 2, 2, 6, 6, 1]));
  assert.equal(s.slots.length, 3);
  assert.equal(s.phase, 'tray');
  // all 6 rolled [5,2,2,6,6,1]; 3 lowest: die5 (1), die1 (2), die2 (2)
  assert.deepEqual(s.dice, [5, 2, 2, 6, 6, 1]);
  assert.deepEqual(s.diceState, ['table', 'tray', 'tray', 'table', 'table', 'tray']);
});

test('tray tie goes to the lower index', () => {
  const s = lastPick(stuck(setup({}, [1, 1, 1, 1, 1, 1])));
  const r = L.pass(s, dieRng([3, 3, 3, 3, 3, 3])); // third pick wasted, then the tray roll
  assert.equal(r.phase, 'tray');
  assert.deepEqual(r.diceState, ['tray', 'tray', 'tray', 'table', 'table', 'table']);
});

test('tray pick: only a tray die can be taken; then the next round starts', () => {
  let r = trayState([6, 6, 6, 5, 1, 2], ['table', 'table', 'table', 'tray', 'tray', 'tray'], { round: 2 });
  assert.deepEqual(L.legalTargets(r, 0), []); // table die
  assert.ok(L.legalTargets(r, 4).length > 0);
  assert.throws(() => L.pick(r, 0, { zone: 'rubis', box: 3 }));
  assert.throws(() => L.reroll(r, ZEROS), /reroll/);
  assert.throws(() => L.pass(r, ZEROS), /pick/); // a tray die can be marked
  r.plusOnes = 3; // no window after the tray pick in rounds 1-5
  r = L.pick(r, 4, L.legalTargets(r, 4)[0], ZEROS);
  assert.equal(r.round, 3);
  assert.equal(r.phase, 'active');
  assert.ok(r.diceState.every((d) => d === 'available'));
  assert.equal(r.slots.length, 0);
  assert.equal(r.plusOnes, 3);
});

test('tray fallback: with no usable tray die, the active turn dice are pickable (value when taken)', () => {
  const s = trayState([6, 4, 1, 1, 1, 1], ['slot', 'slot', 'tray', 'tray', 'tray', 'table'], { round: 2 });
  s.marks.emeraude = Array(11).fill(6);
  s.marks.ambre = Array(11).fill(1);
  s.marks.amethyste = [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5]; // trays dice 2, 3, 4 cannot mark
  s.slotValues = [3, null, null, null, null, null];
  s.wasted = [1];
  // die 0 now shows 6 but was a 3 when taken: Rubis cells numbered 3
  assert.deepEqual(L.legalTargets(s, 0), [{ zone: 'rubis', box: 6 }, { zone: 'rubis', box: 13 }]);
  assert.deepEqual(L.legalTargets(s, 1), []); // wasted
  assert.deepEqual(L.legalTargets(s, 2), []);
  assert.throws(() => L.pass(s, ZEROS), /pick/);
  const r = L.pick(s, 0, { zone: 'rubis', box: 13 }, ZEROS);
  assert.ok(r.marks.rubis[13]);
  assert.equal(r.round, 3);
  // a usable tray die takes priority: slot dice are not offered
  const u = clone(s);
  u.marks.ambre = [];
  assert.deepEqual(L.legalTargets(u, 0), []);
  assert.deepEqual(L.legalTargets(u, 3), [{ zone: 'ambre', box: 0 }]);
  // nothing anywhere: pass skips the tray pick
  const n = clone(s);
  n.slotValues[0] = null;
  n.marks.rubis = n.marks.rubis.map(() => true);
  n.marks.saphir = n.marks.saphir.map(() => true);
  assert.equal(L.pass(n, ZEROS).round, 3);
});

test('pass: only when no die can be marked; takes the lowest available die, wasted', () => {
  assert.throws(() => L.pass(setup({}, [2, 1, 1, 1, 1, 1]), ZEROS), /pick/);
  const s = stuck(setup({}, [4, 2, 5, 3, 6, 2]));
  s.marks.saphir = s.marks.saphir.map(() => true);
  const r = L.pass(s, dieRng([6, 5, 4, 3, 2]));
  assert.deepEqual(r.slots, [1]); // lowest value 2, lower index of the tie
  assert.deepEqual(r.wasted, [1]);
  assert.equal(r.diceState[1], 'slot');
  assert.equal(r.phase, 'active');
  assert.deepEqual([r.dice[0], r.dice[2], r.dice[3], r.dice[4], r.dice[5]], [6, 5, 4, 3, 2]);
  assert.deepEqual(L.legalTargets(r, 1), []); // the wasted die is in a slot
  assert.equal(r.marks.rubis.every(Boolean), true);
  // the wasted die takes a pick slot: three passes end the turn
  const e = L.pass(L.pass(r, ZEROS), ZEROS);
  assert.equal(e.phase, 'tray');
  assert.equal(e.slots.length, 3);
});

test('reroll: only available dice, costs one, needs one', () => {
  const s = setup({ rerolls: 2 }, [1, 2, 3, 4, 5, 6]);
  s.diceState = ['slot', 'tray', 'available', 'available', 'available', 'available'];
  const r = L.reroll(s, dieRng([6, 6, 6, 6]));
  assert.deepEqual(r.dice, [1, 2, 6, 6, 6, 6]);
  assert.equal(r.rerolls, 1);
  assert.throws(() => L.reroll(setup({ rerolls: 0 }), ZEROS));
});

test('action caps: at most 7 rerolls and 7 +1', () => {
  // Rubis row 1 (cells 4,5,6,7; 7 is ★) completes into... use Émeraude box 3 = reroll.
  let s = setup({ rerolls: 7 });
  s.marks.emeraude = [1, 2];
  s.dice[2] = 3;
  s = L.pick(s, 2, { zone: 'emeraude', box: 2 }, ZEROS);
  assert.equal(s.rerolls, 7);
  let t = setup({ plusOnes: 7 });
  t.marks.emeraude = [1, 2, 3, 4, 1, 2];
  t.dice[2] = 3;
  t = L.pick(t, 2, { zone: 'emeraude', box: 6 }, ZEROS); // box 7: +1
  assert.equal(t.plusOnes, 7);
});

test('forced bonuses apply at once: Émeraude X and value bonuses', () => {
  // Rubis row 0 (cells 0,2,3 + star at 1) -> Émeraude mark
  let s = setup({}, [1, 1, 1, 1, 1, 1]);
  s.marks.rubis[0] = true; s.marks.rubis[3] = true;
  s.dice[0] = 1;
  s = L.pick(s, 0, { zone: 'rubis', box: 2 }, ZEROS);
  assert.deepEqual(s.marks.emeraude.length, 1);
  assert.equal(s.pending.length, 0);
  // Rubis row 2 -> Ambre 5
  let t = setup({}, [2, 1, 1, 1, 1, 1]);
  t.marks.rubis[9] = true; t.marks.rubis[11] = true;
  t = L.pick(t, 0, { zone: 'rubis', box: 10 }, ZEROS);
  assert.deepEqual(t.marks.ambre, [5]);
  // Saphir row 0 -> Améthyste 6 (after a 6: anything fits too)
  let u = setup({}, [1, 1, 1, 1, 1, 2]);
  u.marks.saphir[0] = true; u.marks.saphir[2] = true; u.marks.saphir[3] = true;
  u.dice[1] = 1; u.dice[5] = 2; // sum 3 -> box 1
  u = L.pick(u, 1, { zone: 'saphir', box: 1 }, ZEROS);
  assert.deepEqual(u.marks.amethyste, [6]);
  assert.equal(u.bijou, 0);
});

test('a bonus is silently lost when its zone is full or the value does not fit', () => {
  // Ambre full: Rubis row 2 -> Ambre 5 is dropped.
  let t = setup({}, [2, 2, 2, 2, 2, 2]);
  t.marks.ambre = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
  t.marks.rubis[9] = true; t.marks.rubis[11] = true;
  t = L.pick(t, 0, { zone: 'rubis', box: 10 }, ZEROS);
  assert.equal(t.marks.ambre.length, 11);
  assert.equal(t.phase, 'active');
  // Rubis X when the grid is full: dropped, no 'bonus' phase.
  let s = setup({}, [4, 4, 4, 4, 4, 4]);
  s.marks.rubis = s.marks.rubis.map(() => true);
  s.marks.rubis[15] = false; // completing row 3 earns a Saphir X
  s.marks.saphir = s.marks.saphir.map(() => true); // Saphir full: its X is lost
  s = L.pick(s, 0, { zone: 'rubis', box: 15 }, ZEROS);
  assert.notEqual(s.phase, 'bonus');
});

test('choice bonus: Saphir X from Rubis row 3', () => {
  let s = setup({}, [4, 4, 4, 4, 4, 4]);
  s.marks.rubis[12] = true; s.marks.rubis[13] = true; s.marks.rubis[15] = false;
  s = L.pick(s, 0, { zone: 'rubis', box: 15 }, ZEROS);
  assert.equal(s.phase, 'bonus');
  assert.equal(s.pending[0].zone, 'saphir');
  assert.equal(L.bonusTargets(s).length, 11);
  assert.deepEqual(L.legalTargets(s, 1), []); // no picking while a bonus waits
  const r = L.resolveBonus(s, { zone: 'saphir', box: 9 }, ZEROS);
  assert.ok(r.marks.saphir[9]);
  assert.equal(r.phase, 'active');
  const k = L.skipBonus(s, ZEROS);
  assert.ok(k.marks.saphir.every((b) => !b));
  assert.equal(k.phase, 'active');
  assert.throws(() => L.resolveBonus(s, { zone: 'rubis', box: 0 }));
});

test('chained bonuses: a bonus mark earns another bonus', () => {
  // Ambre box 4 filled; Rubis row 2 -> Ambre 5 lands in box 5 -> Rubis mark (choice).
  let s = setup({}, [2, 1, 1, 1, 1, 1]);
  s.marks.ambre = [1, 1, 1, 1];
  s.marks.rubis[9] = true; s.marks.rubis[11] = true;
  s = L.pick(s, 0, { zone: 'rubis', box: 10 }, ZEROS);
  assert.deepEqual(s.marks.ambre, [1, 1, 1, 1, 5]);
  assert.equal(s.phase, 'bonus');
  assert.deepEqual([s.pending[0].type, s.pending[0].zone], ['mark', 'rubis']);
  // Chosen Rubis cell completes column/row/diagonal bonuses in turn.
  s = L.resolveBonus(s, { zone: 'rubis', box: 5 }, ZEROS);
  assert.equal(s.marks.rubis[5], true);
});

test('chain: Émeraude X forced, which hits box 3 (reroll), through a Rubis row bonus', () => {
  let s = setup({}, [1, 1, 1, 1, 1, 1]);
  s.marks.emeraude = [1, 2]; // next mark is box 3 -> reroll
  s.marks.rubis[0] = true; s.marks.rubis[3] = true;
  s = L.pick(s, 0, { zone: 'rubis', box: 2 }, ZEROS);
  assert.equal(s.marks.emeraude.length, 3);
  assert.equal(s.rerolls, 1);
});

test('diagonal of Rubis gives a reroll', () => {
  let s = setup({}, [4, 1, 1, 1, 1, 1]);
  s.marks.rubis[5] = true; s.marks.rubis[10] = true; s.marks.rubis[15] = true;
  s = L.pick(s, 0, { zone: 'rubis', box: 0 }, ZEROS);
  assert.equal(s.rerolls, 1);
});

test('Saphir column and row bonuses; Émeraude and Ambre box bonuses', () => {
  // Saphir col 3 (sums 5, 9): Émeraude mark; sums 2,6,10 col 0: +1
  let s = setup({}, [1, 2, 1, 1, 1, 3]); // sum 5 -> box 3
  s.marks.saphir[7] = true; // sum 9
  s = L.pick(s, 1, { zone: 'saphir', box: 3 }, ZEROS);
  assert.equal(s.marks.emeraude.length, 1);
  let t = setup({}, [1, 1, 1, 1, 1, 1]); // sum 2 -> box 0
  t.marks.saphir[4] = true; t.marks.saphir[8] = true;
  t = L.pick(t, 1, { zone: 'saphir', box: 0 }, ZEROS);
  assert.equal(t.plusOnes, 1);
  // Ambre box 2 reroll
  let a = setup({}, [1, 1, 1, 3, 1, 1]);
  a.marks.ambre = [2];
  a = L.pick(a, 3, { zone: 'ambre', box: 1 }, ZEROS);
  assert.equal(a.rerolls, 1);
  // Ambre box 7 bijou
  let b = setup({}, [1, 1, 1, 3, 1, 1]);
  b.marks.ambre = [1, 1, 1, 1, 1, 1];
  b = L.pick(b, 3, { zone: 'ambre', box: 6 }, ZEROS);
  assert.equal(b.bijou, 1);
});

test('+1 window: each die once, any state; closes when none left; none after tray in rounds 1-5', () => {
  let s = setup({ plusOnes: 2, phase: 'plusOne', stage: 'turn' }, [3, 1, 1, 1, 1, 1]);
  s.diceState = ['tray', 'slot', 'available', 'available', 'available', 'available'];
  const t = L.legalTargets(s, 0);
  assert.ok(t.length > 0);
  s = L.usePlusOne(s, 0, t[0], ZEROS);
  assert.equal(s.plusOnes, 1);
  assert.equal(s.phase, 'plusOne');
  assert.deepEqual(s.plusUsed, [0]);
  assert.deepEqual(L.legalTargets(s, 0), []); // once per die per window
  assert.throws(() => L.usePlusOne(s, 0, t[0]));
  assert.ok(L.legalTargets(s, 1).length > 0);
  s = L.pass(s, ZEROS); // close the window: tray roll
  assert.equal(s.phase, 'tray');
  assert.equal(s.plusOnes, 1);
});

test('+1 window opens with a clean plusUsed and a Saphir +1 uses the Diamant sum', () => {
  let s = lastPick(stuck(setup({ plusOnes: 1 }, [1, 1, 1, 1, 1, 1])));
  s.plusUsed = [4];
  s = L.pass(s, ZEROS);
  assert.equal(s.phase, 'plusOne');
  assert.equal(s.stage, 'turn');
  assert.deepEqual(s.plusUsed, []);
  s.marks.saphir = s.marks.saphir.map(() => false);
  s.dice = [1, 2, 1, 1, 1, 4]; // sum 6 -> box 4, via the Saphir die (in a slot) or the Diamant
  assert.deepEqual(L.legalTargets(s, 1), [{ zone: 'saphir', box: 4 }]);
  assert.ok(has(L.legalTargets(s, 5), 'saphir', 4));
  s = L.usePlusOne(s, 1, { zone: 'saphir', box: 4 }, ZEROS);
  assert.ok(s.marks.saphir[4]);
  assert.equal(s.phase, 'tray');
});

test('after the round-6 tray pick the last +1 window opens, then the game ends', () => {
  let s = trayState([6, 6, 6, 5, 1, 2], ['table', 'table', 'table', 'tray', 'tray', 'tray'], { round: 6, plusOnes: 2 });
  s = L.pick(s, 4, L.legalTargets(s, 4)[0], ZEROS);
  assert.equal(s.phase, 'plusOne');
  assert.equal(s.stage, 'end');
  assert.deepEqual(s.plusUsed, []);
  s = L.usePlusOne(s, 5, L.legalTargets(s, 5)[0], ZEROS);
  assert.equal(s.phase, 'plusOne');
  assert.deepEqual(L.legalTargets(s, 5), []);
  s = L.pass(s, ZEROS);
  assert.equal(s.phase, 'over');
  // no +1 held: over at once
  const n = trayState([6, 6, 6, 5, 1, 2], ['table', 'table', 'table', 'tray', 'tray', 'tray'], { round: 6 });
  assert.equal(L.pick(n, 4, L.legalTargets(n, 4)[0], ZEROS).phase, 'over');
});

test('the game ends after round 6', () => {
  let s = lastPick(stuck(setup({ round: 6 }, [1, 1, 1, 1, 1, 1])));
  s = L.pass(s, ZEROS);
  assert.equal(s.phase, 'tray');
  s = L.pass(s, ZEROS);
  assert.equal(s.phase, 'over');
  assert.ok(L.isOver(s));
  assert.equal(s.round, 6);
  assert.throws(() => L.pass(s));
  assert.ok(L.isValidState(s));
});

test('a seeded random game always reaches the end with a valid state', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const rng = mulberry32(seed);
    let s = L.newGame('joyaux', rng);
    let guard = 0;
    while (!L.isOver(s) && guard++ < 2000) {
      assert.ok(L.isValidState(JSON.parse(JSON.stringify(s))));
      if (s.phase === 'bonus') {
        const t = L.bonusTargets(s);
        s = rng() < 0.2 ? L.skipBonus(s, rng) : L.resolveBonus(s, t[Math.floor(rng() * t.length)], rng);
      } else {
        const moves = [];
        for (let d = 0; d < 6; d++) for (const t of L.legalTargets(s, d)) moves.push([d, t]);
        if (s.phase === 'active' && s.rerolls > 0 && rng() < 0.2) s = L.reroll(s, rng);
        else if (moves.length && (s.phase !== 'plusOne' || rng() < 0.9)) {
          const [d, t] = moves[Math.floor(rng() * moves.length)];
          s = s.phase === 'plusOne' ? L.usePlusOne(s, d, t, rng) : L.pick(s, d, t, rng);
        } else s = L.pass(s, rng);
      }
    }
    assert.ok(L.isOver(s), 'seed ' + seed);
    assert.ok(L.score(s).total >= 0);
  }
});

test('scoring a hand-built end state, every zone plus bijou x lowest zone', () => {
  const s = setup({ round: 6, phase: 'over' });
  // Rubis: columns 0 and 2 complete (9 + 17 = 26)
  s.marks.rubis = Array(16).fill(false);
  [0, 4, 8, 12, 2, 6, 10, 14].forEach((i) => { s.marks.rubis[i] = true; });
  // Saphir: 5 boxes -> 12
  s.marks.saphir = [true, true, true, true, true, false, false, false, false, false, false];
  // Émeraude: 4 boxes -> 10
  s.marks.emeraude = [1, 2, 3, 4];
  // Ambre: [2,3,4,1,1,5] -> 2 + 3 + 4*2 + 1 + 1 + 5*2 = 25
  s.marks.ambre = [2, 3, 4, 1, 1, 5];
  // Améthyste: 1,2,3,6,2 -> 14
  s.marks.amethyste = [1, 2, 3, 6, 2];
  s.bijou = 3;
  assert.deepEqual(L.score(s), {
    rubis: 26, saphir: 12, emeraude: 10, ambre: 25, amethyste: 14,
    bijouCount: 3, bijou: 30, total: 26 + 12 + 10 + 25 + 14 + 30,
  });
  // A full sheet
  const f = setup({ round: 6, phase: 'over' });
  f.marks.rubis = Array(16).fill(true);
  f.marks.saphir = Array(11).fill(true);
  f.marks.emeraude = Array(11).fill(6);
  f.marks.ambre = Array(11).fill(6); // 6 * (8*1 + 3*2... ) see below
  f.marks.amethyste = [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5];
  const sc = L.score(f);
  assert.equal(sc.rubis, 60);
  assert.equal(sc.saphir, 57);
  assert.equal(sc.emeraude, 66);
  assert.equal(sc.ambre, 6 * (7 + 3 * 2 + 3)); // 7 single boxes, three x2, one x3
  assert.equal(sc.amethyste, 36);
  f.bijou = 5;
  assert.equal(L.score(f).bijou, 5 * 36);
  assert.equal(L.score(setup()).total, 0);
});

test('invalid saved shapes are rejected', () => {
  const s = L.newGame('joyaux', ZEROS);
  const bad = (f) => { const c = clone(s); f(c); return L.isValidState(c); };
  assert.ok(!bad((c) => { c.round = 7; }));
  assert.ok(!bad((c) => { c.dice[0] = 7; }));
  assert.ok(!bad((c) => { c.marks.rubis.pop(); }));
  assert.ok(!bad((c) => { c.rerolls = 8; }));
  assert.ok(!bad((c) => { c.sheetId = 'x'; }));
  assert.ok(!bad((c) => { c.phase = 'bonus'; c.pending = []; }));
});
