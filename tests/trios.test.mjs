// Trios: rules (site/games/trios/logic.js). Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../site/games/trios/logic.js';

const rng = () => 0; // new stacks are all kind 1
const { COLS, ROWS } = L;

/** A board from its bottom rows: digits are gem kinds, '.' empty. */
function board(bottom) {
  const b = Array(COLS * ROWS).fill(0);
  bottom.forEach((line, i) => {
    const r = ROWS - bottom.length + i;
    [...line].forEach((ch, c) => (b[r * COLS + c] = ch === '.' ? 0 : Number(ch)));
  });
  return b;
}
const game = (bottom, piece) => ({ ...L.newGame(rng), board: board(bottom), piece });
const idx = (c, rowFromBottom) => (ROWS - 1 - rowFromBottom) * COLS + c;

test('a new game is valid and resumable', () => {
  const s = L.newGame(rng);
  assert.ok(L.isValidState(s));
  assert.ok(L.isValidState(JSON.parse(JSON.stringify(s))));
  assert.ok(!L.isValidState({ ...s, next: [1, 2] }));
  assert.ok(!L.isValidState(undefined));
});

test('finds lines of three or more across, down and on both diagonals', () => {
  assert.deepEqual(L.findMatches(board(['111...'])), [idx(0, 0), idx(1, 0), idx(2, 0)]);
  assert.deepEqual(L.findMatches(board(['11.1..'])), []);
  assert.equal(L.findMatches(board(['2.....', '2.....', '2.....'])).length, 3);
  assert.equal(L.findMatches(board(['3.....', '.3....', '..3...'])).length, 3);
  assert.equal(L.findMatches(board(['..4...', '.4....', '4.....'])).length, 3);
  assert.equal(L.findMatches(board(['5555..'])).length, 4, 'four in a row all go');
  // A cross of two lines shares its middle gem.
  assert.equal(L.findMatches(board(['.6....', '666...', '.6....'])).length, 5);
});

test('gems fall into gaps', () => {
  const b = L.settle(board(['1.....', '......', '2.....']));
  assert.equal(b[idx(0, 0)], 2);
  assert.equal(b[idx(0, 1)], 1);
  assert.equal(b[idx(0, 2)], 0);
});

test('shuffle moves the bottom gem to the top', () => {
  const s = game([], { x: 2, y: 0, gems: [1, 2, 3] });
  assert.deepEqual(L.cycle(s).piece.gems, [3, 1, 2]);
});

test('shifts stop at the walls and at other gems', () => {
  let s = game(['......', '.2....', '.3....'], { x: 2, y: ROWS - 3, gems: [4, 5, 6] });
  assert.equal(L.shift(s, -1), s, 'blocked by the gems in column 1');
  s = { ...s, piece: { ...s.piece, x: 5 } };
  assert.equal(L.shift(s, 1), s, 'blocked by the wall');
});

test('a drop that makes a line clears it, then the next stack comes', () => {
  // Row: 2 2 . — drop a stack ending in 2 into column 2.
  let s = game(['22....'], { x: 2, y: 0, gems: [4, 5, 2] });
  s = L.hardDrop(s, rng);
  assert.deepEqual(s.clearing.cells, [idx(0, 0), idx(1, 0), idx(2, 0)]);
  assert.equal(s.clearing.chain, 1);
  assert.equal(s.cleared, 3);
  const before = s.score;
  s = L.tick(s, L.CLEAR_MS, rng);
  assert.equal(s.clearing, null);
  assert.equal(s.score, before);
  assert.equal(s.board[idx(2, 0)], 5, 'the stack fell into the gap');
  assert.equal(s.board[idx(2, 1)], 4);
  assert.ok(s.piece, 'next stack');
});

test('chains: gems that fall into a new line clear too, for more points', () => {
  // The stack [5, 1, 2] lands in column 2: its 2 completes 2 2 2 on the bottom row.
  // Those go, columns 0-2 fall one row, and 1 1 1 lines up with the 1 in column 3.
  let s = game(['.1....', '22.1..'], { x: 2, y: 0, gems: [5, 1, 2] });
  s = L.hardDrop(s, rng);
  assert.deepEqual(s.clearing, { cells: [idx(0, 0), idx(1, 0), idx(2, 0)], ms: 0, chain: 1 });
  const afterFirst = s.score;
  s = L.tick(s, L.CLEAR_MS, rng);
  assert.deepEqual(s.clearing?.cells, [idx(1, 0), idx(2, 0), idx(3, 0)]);
  assert.equal(s.clearing.chain, 2);
  assert.equal(s.score - afterFirst, L.points(3, 2, 1), 'the second step scores double');
  s = L.tick(s, L.CLEAR_MS, rng);
  assert.equal(s.clearing, null);
  assert.equal(s.board[idx(2, 0)], 5, 'only the 5 is left');
  assert.equal(s.bestChain, 2);
  assert.equal(s.cleared, 6);
});

test('levels every 30 gems, and faster falls', () => {
  assert.equal(L.levelOf(29), 1);
  assert.equal(L.levelOf(30), 2);
  assert.ok(L.fallMs(4) < L.fallMs(1));
});

test('a stack that locks sticking out of the well ends the game', () => {
  const full = Array(ROWS).fill('..2...').map((r, i) => (i % 2 ? '..3...' : r)); // column 2 full, no lines
  let s = game([], null);
  s = { ...s, board: board(full.slice(1)), piece: { x: 2, y: -3, gems: [4, 5, 6] } };
  s = L.hardDrop(s, rng);
  assert.equal(s.over, true);
});

test('a paused game does not fall', () => {
  const s = L.setPaused(game([], { x: 2, y: 0, gems: [1, 2, 3] }), true);
  assert.equal(L.tick(s, 5000, rng), s);
});
