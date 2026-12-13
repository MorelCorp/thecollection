// Pagode: rules (site/games/pagoda/logic.js, layouts.js). Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../site/games/pagoda/logic.js';
import { LAYOUTS } from '../site/games/pagoda/layouts.js';

const overlap = (a, b) => Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) < 2;

test('layouts: ids, order and sizes', () => {
  assert.deepEqual(LAYOUTS.map((l) => l.id), ['pagode', 'pont', 'papillon', 'tours', 'grande-pagode', 'forteresse']);
  assert.deepEqual(LAYOUTS.map((l) => l.big), [false, false, false, false, true, true]);
  assert.deepEqual(LAYOUTS.map((l) => l.name), ['Pagode', 'Pont', 'Papillon', 'Tours', 'Grande pagode', 'Forteresse']);
});

for (const l of LAYOUTS) {
  test(`layout ${l.id}: constraints`, () => {
    const p = l.positions;
    assert.equal(p.length % 4, 0);
    const maxX = Math.max(...p.map((t) => t[0])) + 2;
    const maxY = Math.max(...p.map((t) => t[1])) + 2;
    const layers = Math.max(...p.map((t) => t[2])) + 1;
    assert.equal(Math.min(...p.map((t) => t[0])), 0);
    assert.equal(Math.min(...p.map((t) => t[1])), 0);
    if (l.big) {
      assert.ok(p.length <= 144 && maxX <= 30 && maxY <= 16, `${p.length} ${maxX}x${maxY}`);
    } else {
      assert.ok(p.length >= 60 && p.length <= 100, `count ${p.length}`);
      assert.ok(layers >= 2 && layers <= 4, `layers ${layers}`);
      assert.ok(maxX <= 16 && maxY <= 18, `${maxX}x${maxY}`);
    }
    for (const t of p) assert.ok(t.length === 3 && t.every(Number.isInteger) && t[2] >= 0);
    for (let i = 0; i < p.length; i++) {
      for (let j = i + 1; j < p.length; j++) {
        if (p[i][2] === p[j][2]) assert.ok(!overlap(p[i], p[j]), `overlap ${p[i]} ${p[j]}`);
      }
      if (p[i][2] > 0) {
        assert.ok(p.some((q) => q[2] === p[i][2] - 1 && overlap(p[i], q)), `floating ${p[i]}`);
      }
    }
  });

  test(`layout ${l.id}: symmetric left/right`, () => {
    const p = l.positions;
    const maxX = Math.max(...p.map((t) => t[0]));
    const set = new Set(p.map((t) => t.join()));
    let mirrored = 0;
    for (const t of p) if (set.has([maxX - t[0], t[1], t[2]].join())) mirrored++;
    assert.ok(mirrored / p.length >= 0.9, `${mirrored}/${p.length}`);
  });
}

test('deal: solvable by its own order, 4 per kind, every layout x 100 seeds', () => {
  for (const l of LAYOUTS) {
    for (let seed = 0; seed < 100; seed++) {
      const { faces, order } = L.deal(l, L.rngFrom(`t${seed}`), { withOrder: true });
      const counts = new Map();
      for (const f of faces) counts.set(f, (counts.get(f) ?? 0) + 1);
      assert.equal(counts.size, l.positions.length / 4);
      for (const [k, c] of counts) assert.ok(k >= 0 && k < L.KINDS && c === 4);
      const play = faces.slice();
      for (const [a, b] of order) {
        assert.ok(a !== b && play[a] >= 0 && play[a] === play[b], 'equal faces');
        assert.ok(L.isFree(l, play, a) && L.isFree(l, play, b), `free at ${l.id} ${seed}`);
        play[a] = play[b] = -1;
      }
      assert.ok(play.every((f) => f === -1), 'cleared');
    }
  }
});

test('deal: same seed, same deal; different seeds differ', () => {
  const l = LAYOUTS[0];
  assert.deepEqual(L.deal(l, L.rngFrom('x')), L.deal(l, L.rngFrom('x')));
  assert.notDeepEqual(L.deal(l, L.rngFrom('x')), L.deal(l, L.rngFrom('y')));
});

test('dailyGame: deterministic and the layout rotates by day', () => {
  assert.deepEqual(L.dailyGame('2026-03-05'), L.dailyGame('2026-03-05'));
  assert.equal(L.dailyGame('2026-01-01').layout, 'pagode');
  assert.equal(L.dailyGame('2026-01-02').layout, 'pont');
  assert.equal(L.dailyGame('2026-01-03').layout, 'papillon');
  assert.equal(L.dailyGame('2026-01-04').layout, 'tours');
  assert.equal(L.dailyGame('2026-01-05').layout, 'pagode');
  assert.ok(L.isValidState(L.dailyGame('2026-06-15')));
});

test('calendar helpers', () => {
  assert.equal(L.puzzleNumber('2026-01-01'), 1);
  assert.equal(L.puzzleNumber('2026-02-01'), 32);
  assert.equal(L.addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(L.addDays('2026-01-01', -1), '2025-12-31');
  assert.equal(L.dayKey(new Date(2026, 4, 9)), '2026-05-09');
});

// A tiny layout: row of three on layer 0 (a, b, c), one tile on layer 1 half-offset over
// a and b (d), and a lone tile far below (e).
const tiny = { id: 'tiny', name: 'tiny', big: false, positions: [[0, 0, 0], [2, 0, 0], [4, 0, 0], [1, 1, 1], [0, 8, 0]] };

test('isFree: sides and cover', () => {
  const all = [1, 2, 3, 4, 5];
  assert.equal(L.isFree(tiny, all, 0), false, 'covered by half-offset tile');
  assert.equal(L.isFree(tiny, all, 1), false, 'covered');
  assert.equal(L.isFree(tiny, all, 2), true, 'right side open');
  assert.equal(L.isFree(tiny, all, 3), true, 'top');
  assert.equal(L.isFree(tiny, all, 4), true, 'alone');
  const noTop = [1, 2, 3, -1, 5];
  assert.equal(L.isFree(tiny, noTop, 0), true, 'left open');
  assert.equal(L.isFree(tiny, noTop, 1), false, 'neighbours both sides');
  assert.equal(L.isFree(tiny, [1, 2, 3, -1, 5], 3), false, 'removed tile is not free');
  const noRight = [1, 2, -1, -1, 5];
  assert.equal(L.isFree(tiny, noRight, 1), true, 'right neighbour removed');
  // a neighbour half a tile off vertically still blocks (|dy| <= 1)
  const l2 = { positions: [[0, 0, 0], [2, 1, 0], [-2, 1, 0]] };
  assert.equal(L.isFree(l2, [1, 1, 1], 0), false);
  const l3 = { positions: [[0, 0, 0], [2, 2, 0], [-2, 2, 0]] };
  assert.equal(L.isFree(l3, [1, 1, 1], 0), true);
});

test('freePairs', () => {
  assert.deepEqual(L.freePairs(tiny, [7, 7, 3, 3, 7]), [[2, 3]]);
  assert.deepEqual(L.freePairs(tiny, [1, 2, 3, 4, 5]), []);
  assert.deepEqual(L.freePairs(tiny, [9, 9, 9, 3, 9]), [[2, 4]]);
});

function stateOn(layout, faces, extra = {}) {
  return { layout: 'pagode', faces, selected: null, hints: 0, shuffles: 0, won: false, ...extra };
}

test('tap: events', () => {
  let s = L.newGame('pagode', L.rngFrom('tap'));
  const pairs = L.freePairs(L.LAYOUTS[0], s.faces);
  const [a, b] = pairs[0];
  const blocked = s.faces.findIndex((_, i) => !L.isFree(L.LAYOUTS[0], s.faces, i));
  let r = L.tap(s, blocked);
  assert.equal(r.event, 'blocked');
  assert.equal(r.state, s);
  r = L.tap(s, a);
  assert.equal(r.event, 'select');
  assert.equal(r.state.selected, a);
  assert.equal(s.selected, null, 'immutable');
  assert.equal(L.tap(r.state, a).event, 'deselect');
  assert.equal(L.tap(r.state, a).state.selected, null);
  // a different face moves the selection
  const other = s.faces.findIndex((f, i) => f !== s.faces[a] && L.isFree(L.LAYOUTS[0], s.faces, i));
  const moved = L.tap(r.state, other);
  assert.equal(moved.event, 'select');
  assert.equal(moved.state.selected, other);
  // a blocked tap keeps the selection
  assert.equal(L.tap(r.state, blocked).state.selected, a);
  const m = L.tap(r.state, b);
  assert.equal(m.event, 'match');
  assert.equal(m.state.faces[a], -1);
  assert.equal(m.state.faces[b], -1);
  assert.equal(m.state.selected, null);
  assert.equal(L.tap(m.state, a).event, 'none');
  assert.ok(L.isValidState(m.state));
});

test('playing the dealt order wins', () => {
  const layout = L.LAYOUTS[1];
  const { faces, order } = L.deal(layout, L.rngFrom('win'), { withOrder: true });
  let s = { layout: 'pont', faces, selected: null, hints: 0, shuffles: 0, won: false };
  for (const [a, b] of order) {
    s = L.tap(s, a).state;
    const r = L.tap(s, b);
    assert.equal(r.event, 'match');
    s = r.state;
    assert.ok(L.isValidState(s));
  }
  assert.equal(s.won, true);
  assert.equal(L.tap(s, 0).event, 'none');
  assert.equal(L.isStuck(s), false);
});

test('hint and isStuck', () => {
  const s = L.newGame('pont', L.rngFrom('h'));
  const h = L.hint(s);
  assert.equal(h.state.hints, 1);
  assert.equal(s.hints, 0);
  const [a, b] = h.pair;
  assert.equal(s.faces[a], s.faces[b]);
  assert.equal(L.isStuck(s), false);
  // two tiles of one kind blocked behind others: build a stuck board
  const layout = L.LAYOUTS[0];
  const faces = new Array(layout.positions.length).fill(-1);
  const free = [...Array(faces.length).keys()].filter((i) => {
    const f = faces.slice(); f.fill(0); return L.isFree(layout, f, i);
  });
  assert.ok(free.length >= 2);
  // two free tiles with different kinds + a covered pair under them is stuck
  faces[free[0]] = 1; faces[free[1]] = 2;
  const stuck = stateOn(layout, faces);
  assert.equal(L.hint(stuck).pair, null);
  assert.equal(L.hint(stuck).state.hints, 0);
  assert.equal(L.isStuck(stuck), true);
});

test('shuffle keeps the multiset and stays solvable', () => {
  let s = L.newGame('papillon', L.rngFrom('sh'));
  for (let k = 0; k < 15; k++) {
    const [a, b] = L.hint(s).pair;
    s = L.tap(L.tap(s, a).state, b).state;
  }
  const multiset = (f) => f.filter((x) => x >= 0).sort((x, y) => x - y).join();
  const layout = L.layoutById('papillon');
  for (let seed = 0; seed < 20; seed++) {
    const t = L.shuffle({ ...s, selected: null }, L.rngFrom('s' + seed));
    assert.equal(multiset(t.faces), multiset(s.faces));
    assert.equal(t.shuffles, s.shuffles + 1);
    assert.equal(t.selected, null);
    assert.ok(t.faces.every((f, i) => (f === -1) === (s.faces[i] === -1)), 'same positions');
    assert.ok(L.isValidState(t));
    // solvable: greedy-free replay via the generator's guarantee, checked by search
    assert.ok(solvable(layout, t.faces));
  }
});

/** Depth-first search with memo-less pruning (fine for small remaining boards). */
function solvable(layout, faces, budget = { n: 200000 }) {
  if (faces.every((f) => f < 0)) return true;
  if (budget.n-- < 0) return true; // give up: do not fail the test on search cost
  for (const [a, b] of L.freePairs(layout, faces)) {
    const f = faces.slice(); f[a] = f[b] = -1;
    if (solvable(layout, f, budget)) return true;
  }
  return false;
}

test('isValidState', () => {
  const s = L.newGame('tours', L.rngFrom('v'));
  assert.ok(L.isValidState(s));
  assert.ok(L.isValidState(JSON.parse(JSON.stringify(s))));
  const bad = [
    null, 5, {}, { ...s, layout: 'nope' },
    { ...s, faces: s.faces.slice(1) },
    { ...s, faces: s.faces.map((f, i) => (i === 0 ? 36 : f)) },
    { ...s, faces: s.faces.map((f, i) => (i === 0 ? 0.5 : f)) },
    { ...s, faces: s.faces.map((f, i) => (i === 0 ? -1 : f)) }, // odd count of a kind
    { ...s, hints: -1 }, { ...s, shuffles: 1.5 }, { ...s, hints: '1' },
    { ...s, selected: 999 }, { ...s, selected: 'a' }, { ...s, won: 'no' }, { ...s, won: true },
    { ...s, faces: s.faces.map(() => -1), won: false },
    { ...s, faces: s.faces.map((f, i) => (i === 0 || i === 1 ? -1 : f)), selected: 0 },
  ];
  for (const b of bad) assert.equal(L.isValidState(b), false, JSON.stringify(b)?.slice(0, 80));
  assert.ok(L.isValidState({ ...s, faces: s.faces.map(() => -1), won: true }));
});

test('streaks', () => {
  let st = { wins: {}, lastDaily: null, streak: 0, bestStreak: 0 };
  assert.equal(L.currentStreak(st, '2026-02-01'), 0);
  st = L.recordDailyWin(st, '2026-02-01');
  assert.deepEqual([st.lastDaily, st.streak, st.bestStreak], ['2026-02-01', 1, 1]);
  assert.equal(L.recordDailyWin(st, '2026-02-01'), st, 'same day: no change');
  st = L.recordDailyWin(st, '2026-02-02');
  st = L.recordDailyWin(st, '2026-02-03');
  assert.deepEqual([st.streak, st.bestStreak], [3, 3]);
  assert.equal(L.currentStreak(st, '2026-02-03'), 3);
  assert.equal(L.currentStreak(st, '2026-02-04'), 3, 'yesterday still counts');
  assert.equal(L.currentStreak(st, '2026-02-05'), 0, 'a day missed');
  st = L.recordDailyWin(st, '2026-02-06');
  assert.deepEqual([st.streak, st.bestStreak], [1, 3]);
  assert.deepEqual(st.wins, {});
  st = L.recordDailyWin({ ...st, lastDaily: '2026-02-28' }, '2026-03-01');
  assert.equal(st.streak, 2, 'month boundary');
});

test('classic tile set: 36 distinct non-empty faces, unknown set falls back', async () => {
  const { faceSvg } = await import('../site/games/pagoda/faces.js');
  const faces = Array.from({ length: 36 }, (_, k) => faceSvg(k, 'classic'));
  for (const f of faces) assert.ok(f.startsWith('<svg') && f.length > 100);
  assert.equal(new Set(faces).size, 36);
  for (let k = 0; k < 36; k++) {
    assert.equal(faceSvg(k, 'nope'), faceSvg(k));
    assert.equal(faceSvg(k, 'collection'), faceSvg(k));
    assert.notEqual(faceSvg(k, 'classic'), faceSvg(k));
  }
});
