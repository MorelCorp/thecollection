// __TITLE__: rules (site/games/__ID__/logic.js). Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../site/games/__ID__/logic.js';

const rng = () => 0; // always the first choice

test('a new game is valid and resumable', () => {
  const s = L.newGame(rng);
  assert.ok(L.isValidState(s));
  assert.ok(L.isValidState(JSON.parse(JSON.stringify(s))), 'state survives a save');
  assert.ok(!L.isValidState(null));
});

// TEMPLATE: replace with tests of the real rules.
test('tapping the lit cell scores, any other ends the game', () => {
  const s = L.newGame(rng);
  const hit = L.tap(s, s.lit, rng);
  assert.equal(hit.score, 1);
  assert.notEqual(hit.lit, s.lit);
  const miss = L.tap(hit, (hit.lit + 1) % (L.SIZE * L.SIZE), rng);
  assert.equal(miss.over, true);
  assert.equal(L.tap(miss, miss.lit, rng), miss, 'nothing happens after the end');
});
