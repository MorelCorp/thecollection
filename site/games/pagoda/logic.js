// Pagode: the rules. No DOM in this file: pure functions on a plain, JSON-safe state
// object (it is saved as is). Randomness is a parameter (`rng`), so tests can fix it.
//
// A layout is { id, name, big, positions: [[x, y, z], ...] } (half-tile units, see
// layouts.js). A game's `faces` array has one entry per position: a kind 0..35, or -1 when
// the tile has been removed.

import { LAYOUTS } from './layouts.js';

export { LAYOUTS };
export const KINDS = 36;
export const FIRST_DAY = '2026-01-01';
const DAY_MS = 86_400_000;
const PHONE_LAYOUTS = LAYOUTS.filter((l) => !l.big);

export const layoutById = (id) => LAYOUTS.find((l) => l.id === id) ?? null;

// ---- Random -------------------------------------------------------------------

/** A seeded generator (mulberry32) from a string. Same string, same sequence. */
export function rngFrom(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, rng) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---- Calendar -----------------------------------------------------------------

const pad = (n) => String(n).padStart(2, '0');

/** The local calendar day of a Date, as 'YYYY-MM-DD'. */
export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const utcOf = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const keyOfUtc = (ms) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/** The day `n` days after `key` (n may be negative). */
export function addDays(key, n) {
  return keyOfUtc(utcOf(key) + n * DAY_MS);
}

/** Puzzle number of a day: 1 for 2026-01-01. */
export function puzzleNumber(key) {
  return Math.round((utcOf(key) - utcOf(FIRST_DAY)) / DAY_MS) + 1;
}

// ---- Free tiles ---------------------------------------------------------------

// Neighbour lists per layout, computed once: above[i] = tiles on the next layer that
// overlap tile i; left[i] / right[i] = tiles on the same layer at x-2 / x+2, y within ±1.
const indexCache = new WeakMap();
function indexOf(layout) {
  let ix = indexCache.get(layout);
  if (ix) return ix;
  const p = layout.positions;
  ix = { above: [], left: [], right: [] };
  for (let i = 0; i < p.length; i++) {
    const [x, y, z] = p[i];
    const above = [], left = [], right = [];
    for (let j = 0; j < p.length; j++) {
      const [a, b, c] = p[j];
      if (c === z + 1 && Math.abs(a - x) < 2 && Math.abs(b - y) < 2) above.push(j);
      if (c === z && Math.abs(b - y) <= 1) {
        if (a === x - 2) left.push(j);
        else if (a === x + 2) right.push(j);
      }
    }
    ix.above.push(above);
    ix.left.push(left);
    ix.right.push(right);
  }
  indexCache.set(layout, ix);
  return ix;
}

/** `alive(j)` says whether tile j is still on the board. */
function freeWith(ix, alive, i) {
  if (!alive(i)) return false;
  if (ix.above[i].some(alive)) return false;
  return !ix.left[i].some(alive) || !ix.right[i].some(alive);
}

/** Can tile `i` be picked? Nothing on top, and its left or right side is open. */
export function isFree(layout, faces, i) {
  return freeWith(indexOf(layout), (j) => faces[j] >= 0, i);
}

/** Every pair [i, j] (i < j) of free tiles with the same face. */
export function freePairs(layout, faces) {
  const ix = indexOf(layout);
  const alive = (j) => faces[j] >= 0;
  const byKind = new Map();
  for (let i = 0; i < faces.length; i++) {
    if (!freeWith(ix, alive, i)) continue;
    if (!byKind.has(faces[i])) byKind.set(faces[i], []);
    byKind.get(faces[i]).push(i);
  }
  const pairs = [];
  for (const list of byKind.values()) {
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) pairs.push([list[a], list[b]]);
  }
  return pairs;
}

// ---- Dealing ------------------------------------------------------------------

const MAX_TRIES = 500;

/**
 * Give the tiles `idx` (positions still on the board) the faces in `pairKinds`, one kind
 * per pair, so that the board can be cleared. Built by playing the board empty: take out two free tiles
 * (free among those left), give them one kind, repeat. A dead end retries.
 */
function generate(layout, idx, pairKinds, rng) {
  const ix = indexOf(layout);
  const n = layout.positions.length;
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const left = new Uint8Array(n);
    for (const i of idx) left[i] = 1;
    const faces = new Array(n).fill(-1);
    const order = [];
    const alive = (j) => left[j] === 1;
    const kinds = shuffled(pairKinds, rng);
    let ok = true;
    for (let p = 0; p < kinds.length; p++) {
      const free = [];
      for (const i of idx) if (left[i] && freeWith(ix, alive, i)) free.push(i);
      if (free.length < 2) { ok = false; break; }
      const a = free.splice(Math.floor(rng() * free.length), 1)[0];
      const b = free[Math.floor(rng() * free.length)];
      left[a] = left[b] = 0;
      faces[a] = faces[b] = kinds[p];
      order.push([a, b]);
    }
    // Pairs come out in play order: replaying `order` clears the board.
    if (ok) return { faces, order };
  }
  throw new Error('pagoda: no solvable deal found');
}

/**
 * A solvable deal of a layout: N/4 kinds picked by the rng, 4 tiles each. With
 * `{ withOrder: true }` returns `{ faces, order }`, `order` being a winning sequence of
 * pairs [i, j] (each free and equal at its turn).
 */
export function deal(layout, rng = Math.random, { withOrder = false } = {}) {
  const n = layout.positions.length;
  const kinds = shuffled([...Array(KINDS).keys()], rng).slice(0, n / 4);
  const pairKinds = kinds.flatMap((k) => [k, k]);
  const res = generate(layout, [...Array(n).keys()], pairKinds, rng);
  return withOrder ? res : res.faces;
}

// ---- Game ---------------------------------------------------------------------

export function newGame(layoutId, rng = Math.random) {
  const layout = layoutById(layoutId);
  if (!layout) throw new Error(`pagoda: unknown layout ${layoutId}`);
  return { layout: layout.id, faces: deal(layout, rng), selected: null, hints: 0, shuffles: 0, won: false };
}

/** The game of a day: same layout and deal for everyone. */
export function dailyGame(key) {
  const layout = PHONE_LAYOUTS[(((puzzleNumber(key) - 1) % 4) + 4) % 4];
  return newGame(layout.id, rngFrom('pagoda:' + key));
}

/** Tap tile `i`. event: 'select' | 'deselect' | 'match' | 'blocked' | 'none'. */
export function tap(state, i) {
  const layout = layoutById(state.layout);
  if (state.won || !(i >= 0 && i < state.faces.length) || state.faces[i] < 0) return { state, event: 'none' };
  if (!isFree(layout, state.faces, i)) return { state, event: 'blocked' };
  if (state.selected === i) return { state: { ...state, selected: null }, event: 'deselect' };
  const sel = state.selected;
  if (sel === null || state.faces[sel] !== state.faces[i]) return { state: { ...state, selected: i }, event: 'select' };
  const faces = state.faces.slice();
  faces[sel] = faces[i] = -1;
  const won = faces.every((f) => f < 0);
  return { state: { ...state, faces, selected: null, won }, event: 'match' };
}

/** Light up one free pair (counted). `pair` is null when there is none. */
export function hint(state) {
  const pairs = freePairs(layoutById(state.layout), state.faces);
  if (!pairs.length) return { state, pair: null };
  return { state: { ...state, hints: state.hints + 1 }, pair: pairs[0] };
}

/** Tiles left but no move. */
export function isStuck(state) {
  return !state.won && state.faces.some((f) => f >= 0) && freePairs(layoutById(state.layout), state.faces).length === 0;
}

/** Re-deal the remaining faces (same multiset) on the remaining positions, solvably. */
export function shuffle(state, rng = Math.random) {
  const layout = layoutById(state.layout);
  const idx = [];
  const count = new Map();
  state.faces.forEach((f, i) => {
    if (f < 0) return;
    idx.push(i);
    count.set(f, (count.get(f) ?? 0) + 1);
  });
  const pairKinds = [];
  for (const [k, c] of count) for (let n = 0; n < c / 2; n++) pairKinds.push(k);
  const { faces } = generate(layout, idx, pairKinds, rng);
  return { ...state, faces, selected: null, shuffles: state.shuffles + 1 };
}

const isCount = (n) => Number.isInteger(n) && n >= 0;

/** Is `s` a game this version can resume? */
export function isValidState(s) {
  if (!s || typeof s !== 'object') return false;
  const layout = layoutById(s.layout);
  if (!layout || !Array.isArray(s.faces) || s.faces.length !== layout.positions.length) return false;
  const count = new Map();
  for (const f of s.faces) {
    if (!Number.isInteger(f) || f < -1 || f >= KINDS) return false;
    if (f >= 0) count.set(f, (count.get(f) ?? 0) + 1);
  }
  for (const c of count.values()) if (c % 2) return false;
  if (!isCount(s.hints) || !isCount(s.shuffles) || typeof s.won !== 'boolean') return false;
  if (s.won !== (count.size === 0)) return false;
  if (s.selected !== null && !(Number.isInteger(s.selected) && s.selected >= 0 && s.faces[s.selected] >= 0)) return false;
  return true;
}

// ---- Daily stats --------------------------------------------------------------

/** Stats after winning the daily of `key`: { lastDaily, streak, bestStreak, ...rest }. */
export function recordDailyWin(stats, key) {
  if (stats.lastDaily === key) return stats;
  const streak = stats.lastDaily && addDays(stats.lastDaily, 1) === key ? (stats.streak || 0) + 1 : 1;
  return { ...stats, lastDaily: key, streak, bestStreak: Math.max(stats.bestStreak || 0, streak) };
}

/** The streak still alive on `today` (0 once a day was missed). */
export function currentStreak(stats, today) {
  if (!stats.lastDaily) return 0;
  return stats.lastDaily === today || addDays(stats.lastDaily, 1) === today ? stats.streak || 0 : 0;
}
