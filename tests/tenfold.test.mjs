// Tenfold: rules (site/games/tenfold/logic.js). Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../site/games/tenfold/logic.js';

const rng = () => 0; // always the first piece: the single square
const N = L.SIZE;
const at = (r, c) => r * N + c;

/** A state with this grid and tray (ids). */
function make(tray, filled = [], extra = {}) {
  const grid = Array(N * N).fill(0);
  for (const i of filled) grid[i] = 1;
  return { grid, tray, score: 0, moves: 0, over: false, ...extra };
}

const id = (cells) => L.PIECES.findIndex((p) => JSON.stringify(p.cells) === JSON.stringify(cells));
const MONO = id([[0, 0]]);
const H5 = id([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]]);
const SQ3 = id([[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]]);

test('a new game is valid and resumable', () => {
  const s = L.newGame(rng);
  assert.ok(L.isValidState(s));
  assert.ok(L.isValidState(JSON.parse(JSON.stringify(s))), 'state survives a save');
  assert.equal(s.tray.length, L.TRAY);
  assert.ok(!L.isValidState(null));
  assert.ok(!L.isValidState({ ...s, grid: s.grid.slice(1) }));
  assert.ok(!L.isValidState({ ...s, tray: [null, null, null] }));
  assert.ok(!L.isValidState({ ...s, tray: [99, 0, 0] }));
});

test('every piece is anchored at row 0 and col 0, with no duplicate cells', () => {
  for (const p of L.PIECES) {
    assert.equal(Math.min(...p.cells.map(([r]) => r)), 0);
    assert.equal(Math.min(...p.cells.map(([, c]) => c)), 0);
    assert.equal(new Set(p.cells.map(String)).size, p.cells.length);
    assert.ok(p.colour >= 1 && p.colour <= L.COLOURS);
  }
  assert.deepEqual(L.pieceSize(SQ3), { rows: 3, cols: 3 });
  assert.deepEqual(L.pieceSize(H5), { rows: 1, cols: 5 });
});

test('a piece goes only inside the grid and on empty cells', () => {
  const s = make([H5, MONO, MONO], [at(0, 2)]);
  assert.equal(L.preview(s, 0, 0, 0).ok, false, 'overlaps a filled cell');
  assert.equal(L.preview(s, 0, 1, 6).ok, false, 'sticks out on the right');
  assert.equal(L.preview(s, 0, -1, 0).ok, false);
  assert.equal(L.place(s, 0, 0, 0, rng), s, 'a bad drop changes nothing');
  const t = L.place(s, 0, 1, 5, rng);
  assert.deepEqual([5, 6, 7, 8, 9].map((c) => t.grid[at(1, c)] > 0), [true, true, true, true, true]);
  assert.deepEqual(t.tray, [null, MONO, MONO]);
  assert.equal(t.score, 5, 'one point per cell');
  assert.equal(t.moves, 1);
});

test('a full row and a full column clear together, with a bonus', () => {
  // Row 4 full except (4,4); column 4 full except (4,4). One square fills both.
  const filled = [];
  for (let k = 0; k < N; k++) if (k !== 4) filled.push(at(4, k), at(k, 4));
  const s = make([MONO, MONO, MONO], filled);
  const p = L.preview(s, 0, 4, 4);
  assert.deepEqual([p.rows, p.cols], [[4], [4]]);
  const t = L.place(s, 0, 4, 4, rng);
  assert.ok(t.grid.every((v) => v === 0), 'both lines are gone');
  assert.equal(t.score, 1 + L.lineBonus(2));
  assert.deepEqual([L.lineBonus(1), L.lineBonus(2), L.lineBonus(3)], [10, 30, 60]);
});

test('placing the last piece of the tray deals three new ones', () => {
  const s = make([null, null, MONO]);
  const t = L.place(s, 2, 0, 0, rng);
  assert.deepEqual(t.tray, [MONO, MONO, MONO]);
  assert.equal(t.over, false);
});

test('the game ends when nothing in the tray fits', () => {
  // Fill everything but a checkerboard of holes: no 3×3 square fits, single squares do.
  const filled = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if ((r + c) % 2) filled.push(at(r, c));
  const s = make([MONO, SQ3, null], filled);
  assert.equal(L.fitsAnywhere(s.grid, MONO), true);
  assert.equal(L.fitsAnywhere(s.grid, SQ3), false);
  const t = L.place(s, 0, 0, 0, rng);
  assert.equal(t.over, true, 'only the 3×3 square is left and it fits nowhere');
  assert.equal(L.place(t, 1, 0, 0, rng), t, 'nothing happens after the end');
});
