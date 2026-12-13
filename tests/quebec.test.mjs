// Vieux-Québec: rules (site/games/quebec/logic.js). Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../site/games/quebec/logic.js';

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A hand-made position: tiles as [x, y, type, rot], habitants as [player, x, y, feature]. */
function scene({ tiles, habs = [], hand = null, stack = [], turn = 0, mode = 'cpu', phase = hand ? 'place' : 'habitant' }) {
  const left = [7, 7];
  for (const h of habs) left[h[0]] -= 1;
  return {
    ...L.newGame(mode, () => 0),
    mode, stack, hand, turn, phase, left,
    placed: tiles.map(([x, y, t, rot]) => ({ x, y, t, rot })),
    habitants: habs.map(([player, x, y, feature]) => ({ player, x, y, feature })),
  };
}
/** Place the tile in hand and (optionally) a habitant. */
const play = (st, x, y, rot, feature = null) => L.placeHabitant(L.placeTile(st, x, y, rot), feature);

// ---- Tiles as data ---------------------------------------------------------------------

test('tile counts: 72 tiles, 71 in the stack', () => {
  assert.equal(L.TOTAL_TILES, 72);
  assert.equal(Object.keys(L.TILES).length, 24);
  const s = L.newGame('solo', seeded(1));
  assert.equal(s.stack.length + (s.hand ? 1 : 0) + s.discarded.length, 71);
  assert.deepEqual(s.placed, [{ x: 0, y: 0, t: 'D', rot: 0 }]);
  assert.ok(L.isValidState(s));
});

test('every tile type is consistent in all four rotations', () => {
  for (const t of L.TILE_IDS) {
    for (let rot = 0; rot < 4; rot++) {
      const r = L.rotateTile(t, rot);
      const sideCover = [0, 0, 0, 0];
      const halfCover = Array(8).fill(0);
      r.features.forEach((f) => {
        if (f.type === 'field') f.slots.forEach((h) => halfCover[L.HALVES.indexOf(h)]++);
        else f.slots.forEach((n) => sideCover[L.SIDES.indexOf(n)]++);
        for (const ti of f.touches) assert.equal(r.features[ti].type, 'city', `${t}: touches a city`);
        if (f.type === 'church') assert.equal(f.slots.length, 0);
      });
      for (let s = 0; s < 4; s++) {
        const e = r.edges[s];
        const feat = r.features.find((f) => f.type !== 'field' && f.slots.includes(L.SIDES[s]));
        if (e === 'F') {
          assert.equal(sideCover[s], 0, `${t} r${rot} side ${s}`);
          assert.deepEqual([halfCover[2 * s], halfCover[2 * s + 1]], [1, 1], `${t} r${rot} side ${s} halves`);
        } else {
          assert.equal(sideCover[s], 1, `${t} r${rot} side ${s} covered once`);
          assert.equal(feat.type, e === 'C' ? 'city' : 'road');
          const halves = [halfCover[2 * s], halfCover[2 * s + 1]];
          assert.deepEqual(halves, e === 'C' ? [0, 0] : [1, 1], `${t} r${rot} side ${s} halves`);
        }
      }
    }
    assert.ok(L.TILES[t].features.filter((f) => f.shield).length <= 1);
  }
});

test('rotation remaps slots', () => {
  const d1 = L.rotateTile('D', 1);
  assert.equal(d1.edges, 'RCRF');
  assert.deepEqual(d1.features[0].slots, ['E']);
  assert.deepEqual(d1.features[1].slots, ['S', 'N']);
  // half-edges move two places per quarter turn: En (above the road) -> Se
  assert.deepEqual(d1.features[2].slots, ['Se', 'Ne']);
  assert.deepEqual(L.rotateTile('D', 4), L.rotateTile('D', 0));
  assert.equal(L.rotateTile('V', 3).features[0].slots.join(), 'E,S');
  // symmetric tiles list one rotation
  const st = scene({ tiles: [[0, 0, 'D', 0]], hand: 'C' });
  assert.equal(L.legalPlacements(st, 'C').filter((p) => p.x === 0 && p.y === -1).length, 1);
});

// ---- Placement -----------------------------------------------------------------------------

test('placement legality', () => {
  const st = scene({ tiles: [[0, 0, 'D', 0]], hand: 'E' });
  // D has a city on N: E (city N) needs city S to sit above it.
  assert.ok(L.canPlace(st, 0, -1, 2));
  assert.ok(!L.canPlace(st, 0, -1, 0), 'edge mismatch');
  assert.ok(!L.canPlace(st, 5, 5, 0), 'must touch the map');
  assert.ok(!L.canPlace(st, 0, 0, 0), 'occupied');
  assert.equal(L.placeTile(st, 0, -1, 0), st, 'illegal placement changes nothing');
  assert.ok(L.legalPlacements(st).every((p) => L.canPlace(st, p.x, p.y, p.rot)));
  const placed = L.placeTile(st, 0, -1, 2);
  assert.equal(placed.phase, 'habitant');
  assert.equal(placed.hand, null);
  assert.equal(st.placed.length, 1, 'no mutation');
});

// ---- Scoring -------------------------------------------------------------------------------

test('a road loop scores 1 per tile and sends the habitant home', () => {
  let st = scene({
    tiles: [[0, 0, 'V', 3], [1, 0, 'V', 0], [0, 1, 'V', 2]],
    habs: [[0, 0, 0, 0]], hand: 'V', stack: ['B'], turn: 0,
  });
  st = play(st, 1, 1, 1);
  assert.equal(st.scores[0], 4);
  assert.equal(st.tally[0].roads, 4);
  assert.equal(st.habitants.length, 0);
  assert.equal(st.left[0], 7);
  assert.equal(st.events[0].kind, 'road');
});

test('roads end at crossings: X - U - X is a 3-tile road', () => {
  let st = scene({
    tiles: [[0, 0, 'X', 0], [2, 0, 'X', 0]], habs: [[0, 0, 0, 1]], hand: 'U', stack: ['B'],
  });
  st = play(st, 1, 0, 1);
  assert.equal(st.scores[0], 3);
  assert.equal(st.left[0], 7);
  // a loop-free open road does not score
  const open = scene({ tiles: [[0, 0, 'X', 0]], habs: [[0, 0, 0, 1]], hand: 'U', stack: ['B'] });
  assert.equal(play(open, 1, 0, 1).scores[0], 0);
});

test('a 2-tile quartier is worth 4', () => {
  let st = scene({ tiles: [[0, 0, 'E', 0]], hand: 'E', stack: ['B'] });
  st = L.placeTile(st, 0, -1, 2);
  st = L.placeHabitant(st, 0);
  assert.equal(st.scores[0], 4);
  assert.equal(st.habitants.length, 0);
});

test('a quartier with a fleur de lys: 3 tiles, 1 shield = 8', () => {
  let st = scene({
    tiles: [[0, 0, 'M', 0], [0, -1, 'E', 2]], habs: [[0, 0, 0, 0]], hand: 'E', stack: ['B'],
  });
  st = play(st, -1, 0, 1);
  assert.equal(st.scores[0], 8);
  assert.equal(st.tally[0].cities, 8);
});

test('a church is worth 9 when its 8 neighbours are filled', () => {
  const around = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1]];
  let st = scene({
    tiles: [[0, 0, 'B', 0], ...around.map(([x, y]) => [x, y, 'B', 0])],
    habs: [[0, 0, 0, 0]], hand: 'B', stack: ['B'],
  });
  assert.equal(L.analyze(st).at(0, 0, 0).neighbours, 7);
  st = play(st, 1, 1, 0);
  assert.equal(st.scores[0], 9);
  assert.equal(st.tally[0].churches, 9);
  assert.equal(st.left[0], 7);
});

test('a connected feature that is taken cannot be claimed', () => {
  const st = scene({ tiles: [[0, 0, 'U', 0]], habs: [[0, 0, 0, 0]], hand: 'U', stack: ['B'], turn: 1 });
  const p = L.placeTile(st, 0, 1, 0);
  assert.deepEqual(L.habitantOptions(p), [1, 2], 'road is taken, the two fields are free');
  assert.equal(L.placeHabitant(p, 0), p, 'claiming it is refused');
  // a field next to a taken field of the same tile run
  const q = scene({ tiles: [[0, 0, 'U', 0]], habs: [[0, 0, 0, 1]], hand: 'U', stack: ['B'], turn: 1 });
  assert.deepEqual(L.habitantOptions(L.placeTile(q, 0, 1, 0)), [0, 2]);
});

test('no habitant left: no options', () => {
  const st = scene({ tiles: [[0, 0, 'D', 0]], hand: 'E', stack: ['B'] });
  st.left = [0, 7];
  assert.deepEqual(L.habitantOptions(L.placeTile(st, 0, -1, 2)), []);
});

test('two separate claims can merge: a tie scores for both', () => {
  let st = scene({
    tiles: [[0, 0, 'X', 0], [0, 2, 'X', 0]],
    habs: [[0, 0, 0, 2], [1, 0, 2, 0]], hand: 'U', stack: ['B'], turn: 0,
  });
  st = play(st, 0, 1, 0);
  assert.equal(st.scores[0], 3);
  assert.equal(st.scores[1], 3);
  assert.deepEqual(st.left, [7, 7]);
  assert.deepEqual(st.events[0].players, [0, 1]);
});

test('majority wins when claims merge', () => {
  let st = scene({
    tiles: [[0, 0, 'X', 0], [0, 2, 'U', 0], [0, 4, 'X', 0]],
    habs: [[0, 0, 0, 2], [1, 0, 2, 0], [0, 0, 4, 0]], hand: 'U', stack: ['U', 'B'], turn: 0,
  });
  st = play(st, 0, 1, 0);
  assert.deepEqual(st.scores, [0, 0], 'still open');
  assert.equal(st.turn, 1);
  st = play(st, 0, 3, 0);
  assert.deepEqual(st.scores, [5, 0]);
  assert.deepEqual(st.left, [7, 7]);
  assert.equal(st.habitants.length, 0);
});

// ---- Fields ------------------------------------------------------------------------------

const comps = (t, rot = 0) => L.analyze(scene({ tiles: [[0, 0, t, rot]] })).comps;
const ofType = (cs, type) => cs.filter((c) => c.type === type);

test('field separation on single tiles', () => {
  // F: a quartier through the middle splits the fields, both touch it
  const f = comps('F');
  assert.equal(ofType(f, 'field').length, 2);
  assert.ok(ofType(f, 'field').every((c) => c.touches.length === 1));
  // H and I: two caps do not separate the field, which touches both
  for (const t of ['H', 'I']) {
    const c = comps(t);
    assert.equal(ofType(c, 'city').length, 2, t);
    assert.equal(ofType(c, 'field').length, 1, t);
    assert.equal(ofType(c, 'field')[0].touches.length, 2, t);
  }
  // L, W, X: roads that end at a crossing split the fields
  assert.equal(ofType(comps('L'), 'field').length, 3);
  assert.equal(ofType(comps('L'), 'road').length, 3);
  assert.equal(ofType(comps('W'), 'field').length, 3);
  assert.equal(ofType(comps('X'), 'field').length, 4);
  assert.equal(ofType(comps('X'), 'road').length, 4);
  // A: church + a road that ends at it, one field all around
  const a = comps('A');
  assert.deepEqual(a.map((c) => c.type).sort(), ['church', 'field', 'road']);
  assert.equal(ofType(comps('U'), 'field').length, 2);
  assert.equal(ofType(comps('D'), 'field').length, 2);
});

test('fields join across tiles but not across a city or a road', () => {
  // two U side by side: the east field of the left one is the west field of the right one
  const a = L.analyze(scene({ tiles: [[0, 0, 'U', 0], [1, 0, 'U', 0]] }));
  assert.equal(a.at(0, 0, 1), a.at(1, 0, 2));
  assert.notEqual(a.at(0, 0, 1), a.at(0, 0, 2));
  assert.notEqual(a.at(0, 0, 2), a.at(1, 0, 1));
  assert.notEqual(a.at(0, 0, 0), a.at(1, 0, 0), 'roads run N-S: side by side they stay apart');
});

test('roads run through joined tiles as one feature', () => {
  const a = L.analyze(scene({ tiles: [[0, 0, 'U', 0], [0, 1, 'U', 0]] }));
  assert.equal(a.at(0, 0, 0), a.at(0, 1, 0));
  assert.equal(a.at(0, 0, 0).tiles, 2);
  assert.equal(a.at(0, 0, 0).open, 2);
});

// ---- End scoring -----------------------------------------------------------------------------

/** Last tile placed with the stack empty: the habitant ends the game. */
function ending(tiles, habs, feature) {
  const st = scene({ tiles, habs, turn: 0, mode: 'solo', stack: [] });
  return L.placeHabitant(st, feature);
}

test('end: an open road scores 1 per tile', () => {
  const s = ending([[0, 0, 'U', 0], [0, 1, 'U', 0]], [[0, 0, 0, 0]], null);
  assert.equal(s.phase, 'over');
  assert.equal(s.final[0].roads, 0 + 2);
  assert.equal(s.final[0].total, 2);
  assert.equal(s.scores[0], 2);
});

test('end: an open quartier scores 1 per tile and per fleur de lys', () => {
  const s = ending([[0, 0, 'M', 0]], [], 0);
  assert.equal(s.final[0].cities, 2);
  const two = ending([[0, 0, 'M', 0], [0, -1, 'E', 2]], [], 0);
  assert.equal(two.final[0].cities, 3);
});

test('end: an unfinished church scores 1 + neighbours', () => {
  const s = ending([[0, 0, 'B', 0], [1, 0, 'B', 0], [0, 1, 'B', 0], [1, 1, 'B', 0]], [[0, 0, 0, 0]], null);
  assert.equal(s.final[0].churches, 4);
});

test('farms: 3 per completed quartier the field touches', () => {
  // E above E (a complete 2-tile quartier): the field of the lower tile touches it.
  const done = [[0, 0, 'E', 0], [0, -1, 'E', 2]];
  const s = ending(done, [], 1);
  assert.equal(s.final[0].farms, 3);
  assert.equal(s.final[0].total, 3);
  // an incomplete quartier is not counted
  const open = ending([[0, 0, 'E', 0]], [], 1);
  assert.equal(open.final[0].farms, 0);
  // the other tile's field is a different field, also touching the same quartier: both score
  const both = scene({
    tiles: done, habs: [[1, 0, 0, 1]], turn: 0, mode: 'cpu', stack: [],
  });
  const r = L.placeHabitant(both, 1);
  assert.deepEqual([r.final[0].farms, r.final[1].farms], [3, 3]);
  assert.deepEqual(r.scores, [3, 3]);
});

test('farms: one field touching two completed quartiers scores both', () => {
  const tiles = [[0, 0, 'H', 0], [1, 0, 'E', 3], [-1, 0, 'E', 1]];
  const t = scene({ tiles, habs: [[0, 0, 0, 2]], turn: 0, mode: 'solo', stack: [] });
  const r = L.placeHabitant(t, null);
  assert.equal(r.final[0].farms, 6);
});

test('the final breakdown adds up to the score', () => {
  const t = scene({
    tiles: [[0, 0, 'H', 0], [1, 0, 'E', 3], [-1, 0, 'E', 1]], habs: [[0, 0, 0, 2]], mode: 'solo', stack: [],
  });
  const r = L.placeHabitant(t, null);
  const f = r.final[0];
  assert.equal(f.roads + f.cities + f.churches + f.farms, f.total);
  assert.equal(f.total, r.scores[0]);
  assert.equal(L.finalScore(r), r.final);
  // projection on a game in progress equals what would be scored at the end
  const mid = scene({ tiles: t.placed.map((p) => [p.x, p.y, p.t, p.rot]), habs: [[0, 0, 0, 2]], hand: 'B', stack: ['B'], mode: 'solo' });
  assert.equal(L.finalScore(mid)[0].farms, 6);
});

// ---- Computer player ---------------------------------------------------------------------------

test('cpu takes an immediate completion with a habitant', () => {
  const st = scene({
    tiles: [[0, 0, 'X', 0], [2, 0, 'X', 0]], habs: [[1, 0, 0, 1]], hand: 'U', stack: ['B'], turn: 1,
  });
  const m = L.cpuMove(st, () => 0.5);
  assert.deepEqual([m.x, m.y], [1, 0]);
  const after = L.placeHabitant(L.placeTile(st, m.x, m.y, m.rot), m.feature);
  assert.equal(after.scores[1], 3);
});

test('cpu does not hand points to the opponent when it can avoid it', () => {
  // closing the opponent's road would give them 3; placing elsewhere is better
  const st = scene({
    tiles: [[0, 0, 'X', 0], [2, 0, 'X', 0]], habs: [[0, 0, 0, 1]], hand: 'U', stack: ['B'], turn: 1,
  });
  const m = L.cpuMove(st, () => 0.5);
  assert.ok(!(m.x === 1 && m.y === 0), JSON.stringify(m));
});

// ---- Whole games ------------------------------------------------------------------------------

for (const mode of ['cpu', 'solo']) {
  test(`a whole ${mode} game of cpu moves runs to the end, valid and JSON-safe throughout`, () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const rng = seeded(seed);
      let st = L.newGame(mode, rng);
      let guard = 0;
      let slowest = 0;
      while (st.phase !== 'over') {
        assert.ok(L.isValidState(st), `valid before move, seed ${seed}`);
        assert.equal(st.phase, 'place');
        const t0 = performance.now();
        const m = L.cpuMove(st, rng);
        slowest = Math.max(slowest, performance.now() - t0);
        assert.ok(m, 'a move exists');
        const placed = L.placeTile(st, m.x, m.y, m.rot);
        assert.notEqual(placed, st, 'cpu placement is legal');
        assert.ok(L.isValidState(placed));
        st = L.placeHabitant(placed, m.feature);
        assert.ok(L.isValidState(st), `valid after move, seed ${seed}`);
        const rt = JSON.parse(JSON.stringify(st));
        assert.deepEqual(rt, st);
        assert.ok(L.isValidState(rt));
        if (++guard > 100) assert.fail('game does not end');
      }
      assert.ok(L.isValidState(st));
      assert.equal(st.stack.length, 0);
      assert.equal(st.placed.length + st.discarded.length, 72);
      const n = mode === 'cpu' ? 2 : 1;
      assert.equal(st.final.length, n);
      for (let p = 0; p < n; p++) {
        const f = st.final[p];
        assert.equal(f.roads + f.cities + f.churches + f.farms, f.total);
        assert.equal(f.total, st.scores[p]);
      }
      assert.ok(st.scores[0] > 0);
      assert.ok(slowest < 50, `cpuMove took ${slowest.toFixed(1)} ms (seed ${seed})`);
    }
  });
}

test('cpuMove is fast mid-game', () => {
  const rng = seeded(42);
  let st = L.newGame('cpu', rng);
  let worst = 0;
  while (st.phase !== 'over') {
    const t0 = performance.now();
    const m = L.cpuMove(st, rng);
    worst = Math.max(worst, performance.now() - t0);
    st = L.placeHabitant(L.placeTile(st, m.x, m.y, m.rot), m.feature);
  }
  console.log(`  cpuMove worst case: ${worst.toFixed(1)} ms`);
  assert.ok(worst < 50);
});

test('isValidState rejects broken saves', () => {
  const good = L.newGame('cpu', seeded(7));
  assert.ok(L.isValidState(good));
  assert.ok(!L.isValidState(null));
  assert.ok(!L.isValidState({}));
  assert.ok(!L.isValidState({ ...good, mode: 'x' }));
  assert.ok(!L.isValidState({ ...good, stack: good.stack.slice(1) }), 'a tile is missing');
  assert.ok(!L.isValidState({ ...good, scores: [3, 0] }), 'score does not match tally');
  assert.ok(!L.isValidState({ ...good, left: [6, 7] }), 'a habitant is lost');
  assert.ok(!L.isValidState({ ...good, phase: 'over' }));
  assert.ok(!L.isValidState({ ...good, placed: [{ x: 0, y: 0, t: 'E', rot: 0 }] }));
  assert.ok(!L.isValidState({ ...good, hand: null }));
  assert.ok(!L.isValidState({ placed: 'x' }));
});

// ---- Info card ----------------------------------------------------------------------------

test('featureInfo: a quartier with a fleur de lys, open then complete; its field', () => {
  // M (city N W with shield) + E above (city S): open city of 2 tiles, 1 shield.
  const st = scene({ tiles: [[0, 0, 'M', 0], [0, -1, 'E', 2]], habs: [[0, 0, 0, 0]], hand: 'E', stack: ['B'] });
  const info = L.featureInfo(st, 0, 0);
  assert.deepEqual(info.map((e) => e.type), ['city', 'field']);
  const c = info[0];
  assert.equal(c.complete, false);
  assert.equal(c.tiles, 2);
  assert.equal(c.shields, 1);
  assert.equal(c.now, 3); // open: 1 per tile and per shield
  assert.equal(c.ifComplete, 6);
  assert.deepEqual(c.owners, [1, 0]);
  assert.equal(info[1].citiesDone, 0);
  assert.equal(info[1].now, 0);
  // Only the habitant's feature.
  assert.deepEqual(L.featureInfo(st, 0, 0, 0).map((e) => e.type), ['city']);
  // Close it: complete, the field now touches a done quartier.
  const done = L.placeTile(st, -1, 0, 1);
  const d = L.featureInfo(done, 0, 0);
  assert.equal(d[0].complete, true);
  assert.equal(d[0].now, 8);
  assert.equal(d[1].citiesDone, 1);
  assert.equal(d[1].now, 3);
  assert.deepEqual(L.featureInfo(done, 5, 5), []);
});

test('featureInfo: a church counts its neighbours; one entry per distinct feature', () => {
  const st = scene({ tiles: [[0, 0, 'B', 0], [1, 0, 'B', 0]], hand: 'B', stack: ['B'] });
  const info = L.featureInfo(st, 0, 0);
  assert.equal(info[0].type, 'church');
  assert.equal(info[0].neighbours, 1);
  assert.equal(info[0].now, 2);
  assert.equal(info[0].ifComplete, 9);
  // U: one road and two fields; X: four roads, four fields (all distinct).
  assert.equal(L.featureInfo(scene({ tiles: [[0, 0, 'U', 0]], hand: 'B' }), 0, 0).length, 3);
  assert.equal(L.featureInfo(scene({ tiles: [[0, 0, 'X', 0]], hand: 'B' }), 0, 0).length, 8);
});

// ---- Two-tile variant ---------------------------------------------------------------------

test('two tiles: the player holds a second tile and can swap it; counts stay exact', () => {
  const st = L.newGame('solo', seeded(7), { twoTiles: true });
  assert.equal(st.twoTiles, true);
  assert.ok(st.hand && st.spare[0]);
  assert.equal(st.spare[1], null);
  assert.equal(st.stack.length + st.discarded.length, L.TOTAL_TILES - 3);
  assert.ok(L.isValidState(st));
  const sw = L.swapTile(st);
  assert.equal(sw.hand, st.spare[0]);
  assert.equal(sw.spare[0], st.hand);
  assert.ok(L.isValidState(sw));
  const one = L.newGame('solo', seeded(7));
  assert.equal(L.swapTile(one), one); // not in the variant: nothing to swap
});

test('two tiles: a whole game vs the computer stays valid and ends with no spare', () => {
  for (const seed of [1, 2, 3]) {
    let st = L.newGame('cpu', seeded(seed), { twoTiles: true });
    const rng = seeded(seed + 100);
    let swaps = 0;
    while (st.phase !== 'over') {
      const m = L.cpuMove(st, rng);
      if (m.swap) {
        st = L.swapTile(st);
        swaps++;
      }
      st = L.placeTile(st, m.x, m.y, m.rot);
      assert.notEqual(st.phase, 'place', 'the move was legal');
      st = L.placeHabitant(st, L.habitantOptions(st).includes(m.feature) ? m.feature : null);
      assert.ok(L.isValidState(st), `seed ${seed}`);
    }
    assert.deepEqual(st.spare, [null, null]);
    assert.ok(swaps > 0, 'the computer uses its second tile sometimes');
    assert.equal(st.placed.length + st.discarded.length, L.TOTAL_TILES);
  }
});

test('two tiles: a version-1 save upgrades to a valid one-tile game', () => {
  const st = L.newGame('cpu', seeded(4));
  const { twoTiles, spare, ...v1 } = st;
  assert.equal(L.isValidState(v1), false);
  const up = L.upgradeV1(v1);
  assert.ok(L.isValidState(up));
  assert.equal(up.twoTiles, false);
  assert.equal(L.upgradeV1(null), null);
});
