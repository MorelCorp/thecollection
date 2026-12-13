import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Minimal localStorage for Node.
class MemoryStorage {
  #m = new Map();
  get length() { return this.#m.size; }
  key(i) { return [...this.#m.keys()][i] ?? null; }
  getItem(k) { return this.#m.has(k) ? this.#m.get(k) : null; }
  setItem(k, v) { this.#m.set(k, String(v)); }
  removeItem(k) { this.#m.delete(k); }
  clear() { this.#m.clear(); }
}
globalThis.localStorage = new MemoryStorage();
const S = await import('../site/js/store.js');

beforeEach(() => localStorage.clear());

test('a record returns defaults, then what was saved', () => {
  const rec = S.gameStore('t', { version: 1, defaults: { n: 0 } });
  assert.deepEqual(rec.load(), { n: 0 });
  rec.save({ n: 5 });
  assert.deepEqual(rec.load(), { n: 5 });
  assert.equal(JSON.parse(localStorage.getItem('tc:game:t')).v, 1);
});

test('an old save is migrated step by step and rewritten', () => {
  S.gameStore('t', { version: 1, defaults: {} }).save({ points: 7 });
  const v3 = S.gameStore('t', {
    version: 3,
    defaults: {},
    migrations: {
      1: (d) => ({ score: d.points }),
      2: (d) => ({ ...d, best: d.score }),
    },
  });
  assert.deepEqual(v3.load(), { score: 7, best: 7 });
  assert.equal(JSON.parse(localStorage.getItem('tc:game:t')).v, 3);
});

test('a failed migration backs the save up instead of losing it', () => {
  S.gameStore('t', { version: 1, defaults: {} }).save({ points: 7 });
  const v2 = S.gameStore('t', { version: 2, defaults: { fresh: true }, migrations: { 1: () => { throw new Error('boom'); } } });
  assert.deepEqual(v2.load(), { fresh: true });
  const backups = Object.keys(S.exportAll().entries).filter((k) => k.startsWith('tc:backup:game:t:'));
  assert.equal(backups.length, 1);
  assert.deepEqual(JSON.parse(localStorage.getItem(backups[0])).data, { points: 7 });
});

test('corrupt JSON is backed up', () => {
  localStorage.setItem('tc:game:t', '{oops');
  assert.deepEqual(S.gameStore('t', { version: 1, defaults: { a: 1 } }).load(), { a: 1 });
  assert.ok(Object.keys(S.exportAll().entries).some((k) => k.startsWith('tc:backup:')));
});

test('a save from a newer app version is never overwritten', () => {
  localStorage.setItem('tc:game:t', JSON.stringify({ v: 9, data: { future: true } }));
  const rec = S.gameStore('t', { version: 1, defaults: {} });
  rec.load();
  assert.equal(rec.readOnly, true);
  assert.equal(rec.save({ past: true }), false);
  assert.deepEqual(JSON.parse(localStorage.getItem('tc:game:t')).data, { future: true });
});

test('meta counts plays and time, and ranks games', () => {
  S.meta.recordPlay('a');
  S.meta.recordPlay('b');
  S.meta.recordPlay('b');
  S.meta.addTime('b', 1500);
  assert.equal(S.meta.stats('b').plays, 2);
  assert.equal(S.meta.stats('b').timeMs, 1500);
  assert.equal(S.meta.stats('zzz').plays, 0);
  const games = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  assert.deepEqual(S.rankGames(games, S.meta.all()).map((g) => g.id), ['b', 'a', 'c', 'd']);
});

test('export then import restores every save', () => {
  S.meta.recordPlay('a');
  S.gameStore('a', { version: 1, defaults: {} }).save({ x: 1 });
  const file = JSON.parse(JSON.stringify(S.exportAll()));
  localStorage.clear();
  assert.equal(S.importAll(file), 2);
  assert.deepEqual(S.gameStore('a', { version: 1, defaults: {} }).load(), { x: 1 });
  assert.throws(() => S.importAll({ entries: {} }));
});

test('prefs: favourites default to empty, toggle on and off, keep their order', () => {
  assert.deepEqual(S.prefs.favorites(), []);
  assert.equal(S.prefs.toggleFavorite('b'), true);
  assert.equal(S.prefs.toggleFavorite('a'), true);
  assert.deepEqual(S.prefs.favorites(), ['b', 'a']);
  assert.equal(S.prefs.isFavorite('a'), true);
  assert.equal(S.prefs.toggleFavorite('b'), false);
  assert.deepEqual(S.prefs.favorites(), ['a']);
  assert.equal(S.prefs.isFavorite('b'), false);
});

test('prefs: saved at once as {v:1, data:{favorites}} and included in the backup', () => {
  S.prefs.toggleFavorite('a');
  const rec = JSON.parse(localStorage.getItem('tc:prefs'));
  assert.equal(rec.v, 1);
  assert.deepEqual(rec.data, { favorites: ['a'] });
  const file = JSON.parse(JSON.stringify(S.exportAll()));
  assert.ok('tc:prefs' in file.entries);
  localStorage.clear();
  S.importAll(file);
  assert.deepEqual(S.prefs.favorites(), ['a']);
});

test('prefs: a broken favourites list never crashes (unknown ids are filtered by the menu)', () => {
  localStorage.setItem('tc:prefs', JSON.stringify({ v: 1, data: { favorites: ['gone', 5, 'a'] }, savedAt: 1 }));
  assert.deepEqual(S.prefs.favorites(), ['gone', 'a']);
  localStorage.setItem('tc:prefs', JSON.stringify({ v: 1, data: { favorites: 'x' }, savedAt: 1 }));
  assert.deepEqual(S.prefs.favorites(), []);
});
