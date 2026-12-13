// Calendula: rules (site/games/calendula/logic.js). Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../site/games/calendula/logic.js';

test('the board: 53 cells, every label once, ten pentominoes cover all but the date', () => {
  const labels = L.LABELS.filter((x) => x !== null);
  assert.equal(labels.length, 53);
  for (const x of ['Jan', 'Mars', 'Déc', 'Lun', 'Mar', 'Dim', '1', '30', '31']) assert.equal(labels.filter((l) => l === x).length, 1, x);
  assert.equal(L.PIECES.length, 10);
  for (const p of L.PIECES) assert.equal(p.cells.length, 5, p.id);
  assert.equal(labels.length - 3, 50);
});

test('a date leaves its month, day and weekday showing', () => {
  const [m, d, w] = L.targets('2026-12-12'); // a Saturday
  assert.deepEqual([L.LABELS[m], L.LABELS[d], L.LABELS[w]], ['Déc', '12', 'Sam']);
  assert.equal(L.label('2026-12-12'), 'Sam 12 déc');
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.parseKey('2026-02-30'), null);
});

test('rotating four times or flipping twice gives the piece back', () => {
  for (let i = 0; i < L.PIECES.length; i++) {
    let s = L.place(L.newPuzzle('2026-12-12'), i, 2, 2);
    const start = JSON.stringify(L.cellsOf(s, i));
    for (let k = 0; k < 4; k++) s = L.rotate(s, i);
    assert.equal(JSON.stringify(L.cellsOf(s, i)), start, `rotate ${L.PIECES[i].id}`);
    s = L.flip(L.flip(s, i), i);
    assert.equal(JSON.stringify(L.cellsOf(s, i)), start, `flip ${L.PIECES[i].id}`);
  }
});

test('flip mirrors the current shape, also after a turn', () => {
  const s = L.rotate(L.newPuzzle('2026-12-12'), 1); // L piece, turned once
  const before = L.shape(1, s.pieces[1].rot, s.pieces[1].flip);
  const f = L.flip(s, 1);
  const after = L.shape(1, f.pieces[1].rot, f.pieces[1].flip);
  const w = L.size(before).w;
  const mirrored = before.map(([r, c]) => [r, w - 1 - c]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  assert.deepEqual(after, mirrored);
});

test('cells off the board or overlapping are bad; covering the date is noted', () => {
  let s = L.newPuzzle('2026-12-12');
  s = L.place(s, 0, -1, 0); // I piece, flat, above the board: all 5 off
  assert.deepEqual(L.analyze(s).bad[0], [0, 1, 2, 3, 4]);
  s = L.place(s, 0, 7, 0); // on the last row: 31 ✿ ✿ ✿ then off the board
  assert.deepEqual(L.analyze(s).bad[0], [4]);
  s = L.place(s, 1, 7, 2); // L over two of the I's cells
  const { bad } = L.analyze(s);
  assert.ok(bad[0].includes(2) && bad[0].includes(3));
  s = L.place(L.newPuzzle('2026-12-12'), 0, 1, 1); // row 2: Aug..Dec, Dec is the date
  assert.deepEqual(L.analyze(s).covers[0], [4]);
});

test('a solver solution solves the puzzle', () => {
  const date = '2026-12-12';
  const sol = L.solve(date);
  assert.ok(sol);
  let s = L.newPuzzle(date);
  sol.forEach((p, i) => {
    s = { ...s, pieces: s.pieces.map((q, k) => (k === i ? { ...q, rot: p.rot, flip: p.flip } : q)) };
    s = L.place(s, i, ...p.at);
  });
  assert.equal(s.solved, true);
  assert.ok(L.isSolved(s));
  assert.ok(L.isValidState(JSON.parse(JSON.stringify(s))), 'state survives a save');
});

test('the solver keeps pieces it is told to keep', () => {
  const date = '2026-12-12';
  const sol = L.solve(date);
  let s = L.newPuzzle(date);
  s = { ...s, pieces: s.pieces.map((q, k) => (k === 3 ? { ...q, ...sol[3] } : q)) };
  const again = L.solve(date, s, [3]);
  assert.deepEqual(again[3].at, sol[3].at);
});

test('most dates have a solution', () => {
  let ok = 0;
  for (let k = 0, d = '2026-01-01'; k < 60; k++, d = L.addDays(d, 7)) if (L.solve(d)) ok++;
  assert.ok(ok >= 55, `${ok}/60`);
});

test('isValidState rejects broken saves', () => {
  const s = L.newPuzzle('2026-12-12');
  assert.ok(L.isValidState(s));
  assert.ok(!L.isValidState(null));
  assert.ok(!L.isValidState({ ...s, date: 'nope' }));
  assert.ok(!L.isValidState({ ...s, pieces: s.pieces.slice(1) }));
  assert.ok(!L.isValidState({ ...s, pieces: s.pieces.map((p) => ({ ...p, rot: 5 })) }));
});
