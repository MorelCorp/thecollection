// Shapes: rules (site/games/shapes/logic.js). Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../site/games/shapes/logic.js';

const rng = () => 0;
const { COLS, ROWS } = L;

/** A game with given bottom rows ('#' filled, '.' empty) and a chosen falling shape. */
function withBoard(bottom, piece) {
  const s = L.newGame(rng);
  const board = Array(COLS * ROWS).fill(0);
  bottom.forEach((line, i) => {
    const r = ROWS - bottom.length + i;
    [...line].forEach((ch, c) => (board[r * COLS + c] = ch === '#' ? 3 : 0));
  });
  return { ...s, board, piece: piece ?? s.piece };
}
const filledRows = (s) =>
  Array.from({ length: ROWS }, (_, r) => s.board.slice(r * COLS, (r + 1) * COLS).filter(Boolean).length);

test('a new game is valid, resumable, and shows three shapes to come', () => {
  const s = L.newGame(rng);
  assert.ok(L.isValidState(s));
  assert.ok(L.isValidState(JSON.parse(JSON.stringify(s))));
  assert.equal(L.upcoming(s).length, 3);
  assert.ok(!L.isValidState(null));
  assert.ok(!L.isValidState({ ...s, board: [] }));
});

test('every kind has four distinct rotations of four squares (the block turns in place)', () => {
  for (let k = 1; k <= 7; k++) {
    for (const rot of L.SHAPES[k]) assert.equal(new Set(rot.map(String)).size, 4);
  }
});

test('shapes come in sets of seven: each kind once per set', () => {
  let s = L.newGame(Math.random);
  const seen = [s.piece.k];
  while (seen.length < 7) {
    s = L.hardDrop({ ...s, board: Array(COLS * ROWS).fill(0) }, Math.random);
    seen.push(s.piece.k);
  }
  assert.deepEqual([...seen].sort(), [1, 2, 3, 4, 5, 6, 7]);
});

test('shifts stop at the walls', () => {
  let s = withBoard([], { k: 2, r: 0, x: 4, y: 0 });
  for (let i = 0; i < 10; i++) s = L.shift(s, -1);
  assert.equal(s.piece.x, 0);
  for (let i = 0; i < 10; i++) s = L.shift(s, 1);
  assert.equal(s.piece.x, COLS - 2);
});

test('a bar turned against the wall is nudged back inside', () => {
  let s = withBoard([], { k: 1, r: 1, x: -2, y: 5 }); // upright bar in column 0
  assert.ok(L.cellsOf(s.piece).every(([c]) => c === 0));
  s = L.rotate(s, 1);
  assert.equal(s.piece.r, 2);
  assert.ok(L.cellsOf(s.piece).every(([c]) => c >= 0 && c < COLS));
});

test('gravity: one row per fall time, faster at higher levels', () => {
  const s = withBoard([], { k: 2, r: 0, x: 4, y: 0 });
  assert.equal(L.tick(s, L.fallMs(1) - 1, rng).piece.y, 0);
  assert.equal(L.tick(s, L.fallMs(1), rng).piece.y, 1);
  assert.ok(L.fallMs(5) < L.fallMs(1));
  assert.ok(L.fallMs(99) >= 45);
});

test('a landed shape locks after LOCK_MS, and moving it buys time', () => {
  let s = withBoard([], { k: 2, r: 0, x: 4, y: ROWS - 2 });
  s = L.tick(s, L.LOCK_MS - 100, rng);
  assert.equal(s.piece.y, ROWS - 2);
  s = L.shift(s, 1); // timer restarts
  s = L.tick(s, L.LOCK_MS - 100, rng);
  assert.equal(s.piece.x, 5, 'still the same shape');
  s = L.tick(s, 100, rng);
  assert.equal(s.board[(ROWS - 1) * COLS + 5], 2, 'locked');
  assert.equal(s.pieces, 2, 'the next shape came');
});

test('hard drop lands at the shadow, scores 2 a row, and locks', () => {
  const s = withBoard([], { k: 2, r: 0, x: 0, y: 0 });
  assert.equal(L.landingY(s), ROWS - 2);
  const d = L.hardDrop(s, rng);
  assert.equal(d.score, 2 * (ROWS - 2));
  assert.equal(d.board[(ROWS - 1) * COLS], 2);
});

test('full rows flash, then go; points times the level', () => {
  // Two rows full but for columns 8-9: the block fills both.
  let s = withBoard(['########..', '########..'], { k: 2, r: 0, x: 8, y: 0 });
  s = { ...s, level: 2, lines: 10 };
  s = L.hardDrop(s, rng);
  assert.deepEqual(s.clearing.rows, [ROWS - 2, ROWS - 1]);
  assert.equal(s.score, 2 * (ROWS - 2) + L.LINE_POINTS[2] * 2);
  assert.equal(s.lines, 12);
  assert.equal(s.piece, null);
  assert.ok(L.isValidState(s));
  s = L.tick(s, L.CLEAR_MS, rng);
  assert.equal(s.clearing, null);
  assert.ok(filledRows(s).every((n) => n === 0), 'the board is empty again');
  assert.ok(s.piece);
});

test('ten rows make a level', () => {
  assert.equal(L.levelOf(9), 1);
  assert.equal(L.levelOf(10), 2);
});

test('the game ends when a new shape has no room', () => {
  let s = L.newGame(rng);
  const board = Array(COLS * ROWS).fill(0);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS - 1; c++) board[r * COLS + c] = 1; // no full rows
  s = L.hardDrop({ ...s, board, piece: { k: 2, r: 0, x: 4, y: -4 } }, rng);
  assert.equal(s.over, true);
  assert.equal(L.shift(s, 1), s, 'nothing moves after the end');
});

test('a paused game does not fall', () => {
  const s = L.setPaused(withBoard([], { k: 2, r: 0, x: 4, y: 0 }), true);
  assert.equal(L.tick(s, 5000, rng), s);
  assert.equal(L.shift(s, 1), s);
});
