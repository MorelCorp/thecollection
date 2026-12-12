import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../site/games/doubles/logic.js';

// Build a state from a 4x4 matrix of values (0 = empty).
function from(rows, extra = {}) {
  const tiles = [];
  let id = 1;
  rows.forEach((row, r) => row.forEach((v, c) => v && tiles.push({ id: id++, v, r, c })));
  return { tiles, score: 0, nextId: id, moves: 0, won: false, keepPlaying: false, over: false, ...extra };
}
function matrix(state) {
  const m = Array.from({ length: 4 }, () => Array(4).fill(0));
  for (const t of state.tiles) m[t.r][t.c] = t.v;
  return m;
}
const rng = () => 0; // first empty cell, value 2

test('slides left and merges each pair once', () => {
  const res = G.slide(from([[2, 2, 2, 2], [4, 0, 4, 8], [2, 0, 0, 2], [8, 4, 2, 0]]), 'left');
  assert.deepEqual(matrix(res.state), [[4, 4, 0, 0], [8, 8, 0, 0], [4, 0, 0, 0], [8, 4, 2, 0]]);
  assert.equal(res.gained, 4 + 4 + 8 + 4);
  assert.equal(res.state.score, 20);
  assert.equal(res.moved, true);
});

test('a merged tile does not merge again in the same move', () => {
  const res = G.slide(from([[4, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left');
  assert.deepEqual(matrix(res.state)[0], [4, 4, 0, 0]);
});

test('the tiles nearest the wall merge first', () => {
  const res = G.slide(from([[2, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'right');
  assert.deepEqual(matrix(res.state)[0], [0, 0, 2, 4]);
});

test('up and down', () => {
  const s = from([[2, 0, 0, 0], [2, 0, 0, 0], [4, 0, 0, 0], [4, 0, 0, 0]]);
  assert.deepEqual(matrix(G.slide(s, 'up').state).map((r) => r[0]), [4, 8, 0, 0]);
  assert.deepEqual(matrix(G.slide(s, 'down').state).map((r) => r[0]), [0, 0, 4, 8]);
});

test('a move that changes nothing is not a move', () => {
  const s = from([[2, 4, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  const res = G.play(s, 'left', rng);
  assert.equal(res.moved, false);
  assert.equal(res.state, s);
});

test('play spawns one tile and reports ghosts and merges', () => {
  const s = from([[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  const res = G.play(s, 'left', rng);
  assert.equal(res.state.tiles.length, 2);
  assert.deepEqual(res.ghosts.map((g) => g.id).sort(), [1, 2]);
  assert.equal(res.merged.length, 1);
  assert.ok(res.spawned);
  assert.equal(res.state.moves, 1);
});

test('reaching the goal wins once, then pauses until keepPlaying', () => {
  const s = from([[1024, 1024, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  const res = G.play(s, 'left', rng);
  assert.equal(res.wonNow, true);
  assert.equal(res.state.won, true);
  assert.equal(G.isPaused(res.state), true);
  assert.equal(G.play(res.state, 'right', rng).moved, false);
  const after = G.play({ ...res.state, keepPlaying: true }, 'right', rng);
  assert.equal(after.moved, true);
  assert.equal(after.wonNow, false);
});

test('game over when the board is full with no pairs', () => {
  const s = from([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 0]]);
  // Last row slides to [_, 4, 2, 4]; a 4 spawns in the gap, next to a 4: still playable.
  const res = G.play(s, 'right', () => 0.95);
  assert.deepEqual(matrix(res.state)[3], [4, 4, 2, 4]);
  assert.equal(res.state.over, false);
  // Last row slides to [4, 2, 4, _] and a 2 fills the gap: a full board with no pair.
  const end = G.play(from([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [0, 4, 2, 4]]), 'left', () => 0);
  assert.deepEqual(matrix(end.state)[3], [4, 2, 4, 2]);
  assert.equal(end.state.over, true);
  assert.equal(G.play(end.state, 'up', () => 0).moved, false);
  assert.equal(G.canMove(from([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]]).tiles), false);
  assert.equal(G.canMove(from([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 4]]).tiles), true);
});

test('new game has two tiles and validates', () => {
  const s = G.newGame();
  assert.equal(s.tiles.length, 2);
  assert.equal(G.isValidState(s), true);
  assert.equal(G.isValidState(null), false);
  assert.equal(G.isValidState({ ...s, tiles: [{ r: 0, c: 0, v: 2 }, { r: 0, c: 0, v: 2 }] }), false);
});

test('each merge is reported as a pair: b ahead, a sliding into it', () => {
  // ids: row 0 = 1 (col 1), 2 (col 3); both 2s go left into column 0
  const res = G.slide(from([[0, 2, 0, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left');
  assert.equal(res.pairs.length, 1);
  const [p] = res.pairs;
  assert.deepEqual({ v: p.v, r: p.r, c: p.c, a: p.a, b: p.b }, { v: 4, r: 0, c: 0, a: 2, b: 1 });
  assert.equal(res.state.tiles.find((t) => t.id === p.id).v, 4);
});
