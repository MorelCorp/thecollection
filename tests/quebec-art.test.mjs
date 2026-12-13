import test from 'node:test';
import assert from 'node:assert/strict';
import { TILE_IDS, TILES } from '../site/games/quebec/logic.js';
import { defsMarkup, anchors, shields, tileMarkup } from '../site/games/quebec/art.js';

test('defs: one symbol per tile type plus the start tile, unique ids, no NaN', () => {
  const d = defsMarkup();
  const ids = [...d.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const t of TILE_IDS) assert.ok(ids.includes(`t-${t}`));
  assert.ok(ids.includes('t-start'));
  assert.ok(!/NaN|undefined/.test(d));
});

test('anchors: one per feature, inside the tile, for every rotation', () => {
  for (const t of TILE_IDS) {
    for (let r = 0; r < 4; r++) {
      const a = anchors(t, r);
      assert.equal(a.length, TILES[t].features.length);
      for (const p of a) assert.ok(p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100, `${t}${r}`);
    }
  }
});

test('anchors: habitant spots on one tile never overlap', () => {
  for (const t of TILE_IDS) {
    for (let r = 0; r < 4; r++) {
      const a = anchors(t, r);
      for (let i = 0; i < a.length; i++)
        for (let j = i + 1; j < a.length; j++)
          assert.ok(Math.hypot(a[i].x - a[j].x, a[i].y - a[j].y) >= 28, `${t}${r}: ${i}/${j}`);
    }
  }
});

test('shields: one per shield feature; tile markup has no NaN', () => {
  for (const t of TILE_IDS) {
    const n = TILES[t].features.filter((f) => f.shield).length;
    for (let r = 0; r < 4; r++) {
      assert.equal(shields(t, r).length, n);
      assert.ok(!/NaN/.test(tileMarkup(t, r, 1, -2)));
    }
  }
});
