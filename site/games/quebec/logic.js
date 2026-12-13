// Vieux-Québec: the rules. No DOM in this file: pure functions on a plain, JSON-safe state
// object (it is saved as is). Pass `rng` in, so tests can fix the random choices.
//
// Geometry: x grows east, y grows SOUTH. Sides are indexed 0..3 = N E S W. A tile's edge is
// 'C' (quartier fortifié = city), 'R' (rue = road) or 'F' (ferme = field).
//
// Feature model. A tile is a list of features, each { type, slots, shield, touches }:
//   city / road : slots are side names ('N','E','S','W') the feature leaves the tile through.
//                 A road ending at a church or a crossing simply has fewer slots.
//   church      : no slots (it sits in the middle; "neighbours" are the 8 surrounding cells).
//   field       : slots are HALF-EDGES. Each side has two halves, listed clockwise around the
//                 tile: Nw Ne | En Es | Se Sw | Ws Wn (index 0..7, side = floor(index/2)).
//                 A city side has no field half-edges (the city takes both). A road side keeps
//                 both halves, one on each bank of the road, and they may be different fields.
//                 `touches` lists the indexes of the city features of the SAME tile the field
//                 borders (used for farm scoring).
// Rotating one quarter turn clockwise: side i -> i+1, half-edge i -> i+2 (mod 4 / mod 8).
// Across an edge, my half-edge h meets the neighbour's half-edge PARTNER[h].
// A feature index never changes under rotation, so a saved habitant {x, y, feature} stays valid.

export const SIDES = ['N', 'E', 'S', 'W'];
export const HALVES = ['Nw', 'Ne', 'En', 'Es', 'Se', 'Sw', 'Ws', 'Wn'];
const PARTNER = [5, 4, 7, 6, 1, 0, 3, 2];
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const ALL8 = HALVES.join(' ');

export const HABITANTS = 7;
export const START_TILE = 'D';

const city = (slots, shield = false) => ({ type: 'city', slots: slots.split(' '), shield, touches: [] });
const road = (slots) => ({ type: 'road', slots: slots.split(' '), shield: false, touches: [] });
const church = () => ({ type: 'church', slots: [], shield: false, touches: [] });
const field = (slots, touches = []) => ({ type: 'field', slots: slots.split(' '), shield: false, touches });

/** The 24 tile types: edges (N E S W), features (rotation 0) and how many exist. */
export const TILES = {
  A: { count: 2, edges: 'FFRF', features: [church(), road('S'), field(ALL8)] },
  B: { count: 4, edges: 'FFFF', features: [church(), field(ALL8)] },
  C: { count: 1, edges: 'CCCC', features: [city('N E S W', true)] },
  D: { count: 4, edges: 'CRFR', features: [city('N'), road('E W'), field('En Wn', [0]), field('Es Se Sw Ws')] },
  E: { count: 5, edges: 'CFFF', features: [city('N'), field('En Es Se Sw Ws Wn', [0])] },
  F: { count: 2, edges: 'FCFC', features: [city('E W', true), field('Nw Ne', [0]), field('Se Sw', [0])] },
  G: { count: 1, edges: 'CFCF', features: [city('N S'), field('En Es', [0]), field('Ws Wn', [0])] },
  H: { count: 3, edges: 'FCFC', features: [city('E'), city('W'), field('Nw Ne Se Sw', [0, 1])] },
  I: { count: 2, edges: 'CCFF', features: [city('N'), city('E'), field('Se Sw Ws Wn', [0, 1])] },
  J: { count: 3, edges: 'CRRF', features: [city('N'), road('E S'), field('En Wn Ws Sw', [0]), field('Es Se')] },
  K: { count: 3, edges: 'CFRR', features: [city('N'), road('S W'), field('En Es Se Wn', [0]), field('Sw Ws')] },
  L: {
    count: 3, edges: 'CRRR',
    features: [city('N'), road('E'), road('S'), road('W'), field('En Wn', [0]), field('Es Se'), field('Sw Ws')],
  },
  M: { count: 2, edges: 'CFFC', features: [city('N W', true), field('En Es Se Sw', [0])] },
  N: { count: 3, edges: 'CFFC', features: [city('N W'), field('En Es Se Sw', [0])] },
  O: { count: 2, edges: 'CRRC', features: [city('N W', true), road('E S'), field('En Sw', [0]), field('Es Se')] },
  P: { count: 3, edges: 'CRRC', features: [city('N W'), road('E S'), field('En Sw', [0]), field('Es Se')] },
  Q: { count: 1, edges: 'CCFC', features: [city('N E W', true), field('Se Sw', [0])] },
  R: { count: 3, edges: 'CCFC', features: [city('N E W'), field('Se Sw', [0])] },
  S: { count: 2, edges: 'CCRC', features: [city('N E W', true), road('S'), field('Se', [0]), field('Sw', [0])] },
  T: { count: 1, edges: 'CCRC', features: [city('N E W'), road('S'), field('Se', [0]), field('Sw', [0])] },
  U: { count: 8, edges: 'RFRF', features: [road('N S'), field('Ne En Es Se'), field('Sw Ws Wn Nw')] },
  V: { count: 9, edges: 'FFRR', features: [road('S W'), field('Sw Ws'), field('Se Es En Ne Nw Wn')] },
  W: {
    count: 4, edges: 'FRRR',
    features: [road('E'), road('S'), road('W'), field('Wn Nw Ne En'), field('Es Se'), field('Sw Ws')],
  },
  X: {
    count: 1, edges: 'RRRR',
    features: [road('N'), road('E'), road('S'), road('W'), field('Ne En'), field('Es Se'), field('Sw Ws'), field('Wn Nw')],
  },
};
export const TILE_IDS = Object.keys(TILES);
export const TOTAL_TILES = TILE_IDS.reduce((n, t) => n + TILES[t].count, 0); // 72

// ---- Rotation ------------------------------------------------------------------------

function rotateDef(def, rot) {
  let edges = '';
  for (let s = 0; s < 4; s++) edges += def.edges[(s - rot + 4) % 4];
  const features = def.features.map((f) => ({
    type: f.type,
    slots:
      f.type === 'field'
        ? f.slots.map((h) => HALVES[(HALVES.indexOf(h) + 2 * rot) % 8])
        : f.slots.map((n) => SIDES[(SIDES.indexOf(n) + rot) % 4]),
    shield: f.shield,
    touches: f.touches.slice(),
  }));
  const sideFeat = [-1, -1, -1, -1];
  const halfFeat = [-1, -1, -1, -1, -1, -1, -1, -1];
  features.forEach((f, i) => {
    if (f.type === 'field') f.slots.forEach((h) => (halfFeat[HALVES.indexOf(h)] = i));
    else f.slots.forEach((n) => (sideFeat[SIDES.indexOf(n)] = i));
  });
  return { edges, features, sideFeat, halfFeat };
}

/** Canonical text of a rotated tile: equal for rotations that look identical. */
function canon(r) {
  const order = (f) => (f.type === 'field' ? HALVES : SIDES);
  const key = (f) => f.slots.slice().sort((a, b) => order(f).indexOf(a) - order(f).indexOf(b)).join('.');
  const parts = r.features.map(
    (f) => `${f.type}${f.shield ? '*' : ''}:${key(f)}>${f.touches.map((t) => key(r.features[t])).sort().join('|')}`,
  );
  return r.edges + '/' + parts.sort().join(';');
}

const ROT = {};
const DISTINCT_ROTS = {};
for (const t of TILE_IDS) {
  ROT[t] = [0, 1, 2, 3].map((r) => rotateDef(TILES[t], r));
  const seen = new Set();
  DISTINCT_ROTS[t] = [0, 1, 2, 3].filter((r) => {
    const c = canon(ROT[t][r]);
    if (seen.has(c)) return false;
    seen.add(c);
    return true;
  });
}

/** Tile `type` turned `rot` quarter turns clockwise: { edges, features } (a fresh copy). */
export function rotateTile(type, rot) {
  const r = ROT[type][((rot % 4) + 4) % 4];
  return {
    edges: r.edges,
    features: r.features.map((f) => ({ ...f, slots: f.slots.slice(), touches: f.touches.slice() })),
  };
}

// ---- Placement -----------------------------------------------------------------------

const ck = (x, y) => (x + 512) * 1024 + (y + 512);

function cellMap(placed) {
  const m = new Map();
  placed.forEach((p, i) => m.set(ck(p.x, p.y), i));
  return m;
}

function fits(placed, cells, x, y, t, rot) {
  const edges = ROT[t][rot].edges;
  let touching = false;
  for (let s = 0; s < 4; s++) {
    const j = cells.get(ck(x + DX[s], y + DY[s]));
    if (j === undefined) continue;
    touching = true;
    if (ROT[placed[j].t][placed[j].rot].edges[(s + 2) % 4] !== edges[s]) return false;
  }
  return touching;
}

function legalFor(placed, tileId) {
  const cells = cellMap(placed);
  const seen = new Set();
  const out = [];
  for (const p of placed) {
    for (let s = 0; s < 4; s++) {
      const x = p.x + DX[s];
      const y = p.y + DY[s];
      const k = ck(x, y);
      if (cells.has(k) || seen.has(k)) continue;
      seen.add(k);
      for (const rot of DISTINCT_ROTS[tileId]) if (fits(placed, cells, x, y, tileId, rot)) out.push({ x, y, rot });
    }
  }
  return out;
}

/** Every legal { x, y, rot } for tile `tileId` (rotations that look the same are listed once). */
export function legalPlacements(state, tileId = state.hand) {
  return tileId ? legalFor(state.placed, tileId) : [];
}

export function canPlace(state, x, y, rot, tileId = state.hand) {
  if (!tileId || !(rot >= 0 && rot < 4)) return false;
  const cells = cellMap(state.placed);
  return !cells.has(ck(x, y)) && fits(state.placed, cells, x, y, tileId, rot);
}

// ---- Feature graph (computed from `placed`, never saved) ---------------------------------

/**
 * Union-find over the features of every placed tile, joined across matching edges (cities and
 * roads by side, fields by half-edge). Returns { comps, at(x, y, feature) }.
 * A comp: { id, type, tiles (count), cells [{x,y}], shields, open (open edges; for a church the
 * missing neighbours), complete, neighbours (church), owners [n0, n1] (habitants), habs (indexes
 * in state.habitants), touches (field: ids of the city comps it borders) }.
 */
function build(placed, habitants) {
  const n = placed.length;
  const cells = cellMap(placed);
  const rt = placed.map((p) => ROT[p.t][p.rot]);
  const base = new Array(n + 1);
  base[0] = 0;
  for (let i = 0; i < n; i++) base[i + 1] = base[i] + rt[i].features.length;
  const parent = new Int32Array(base[n]);
  for (let i = 0; i < parent.length; i++) parent[i] = i;
  const find = (a) => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };
  const union = (a, b) => {
    a = find(a);
    b = find(b);
    if (a !== b) parent[a] = b;
  };

  for (let i = 0; i < n; i++) {
    for (let s = 1; s <= 2; s++) {
      const j = cells.get(ck(placed[i].x + DX[s], placed[i].y + DY[s]));
      if (j === undefined) continue;
      const a = rt[i].sideFeat[s];
      const b = rt[j].sideFeat[(s + 2) % 4];
      if (a >= 0 && b >= 0 && rt[i].features[a].type === rt[j].features[b].type) union(base[i] + a, base[j] + b);
      for (let h = 2 * s; h <= 2 * s + 1; h++) {
        const fa = rt[i].halfFeat[h];
        const fb = rt[j].halfFeat[PARTNER[h]];
        if (fa >= 0 && fb >= 0) union(base[i] + fa, base[j] + fb);
      }
    }
  }

  const comps = [];
  const compOfRoot = new Map();
  const compOfNode = (node) => compOfRoot.get(find(node));
  for (let i = 0; i < n; i++) {
    const p = placed[i];
    rt[i].features.forEach((f, fi) => {
      const root = find(base[i] + fi);
      let c = compOfRoot.get(root);
      if (!c) {
        c = {
          id: comps.length, type: f.type, tiles: 0, cells: [], shields: 0, open: 0, complete: false,
          neighbours: 0, owners: [0, 0], habs: [], touches: [], _last: -1,
        };
        comps.push(c);
        compOfRoot.set(root, c);
      }
      if (c._last !== i) {
        c._last = i;
        c.tiles += 1;
        c.cells.push({ x: p.x, y: p.y });
      }
      if (f.shield) c.shields += 1;
      if (f.type === 'city' || f.type === 'road') {
        for (const name of f.slots) {
          const s = SIDES.indexOf(name);
          if (!cells.has(ck(p.x + DX[s], p.y + DY[s]))) c.open += 1;
        }
      } else if (f.type === 'church') {
        let k = 0;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          if ((dx || dy) && cells.has(ck(p.x + dx, p.y + dy))) k += 1;
        }
        c.neighbours = k;
        c.open = 8 - k;
      }
    });
  }
  for (const c of comps) {
    if (c.type !== 'field') c.complete = c.open === 0;
    delete c._last;
  }
  for (let i = 0; i < n; i++) {
    rt[i].features.forEach((f, fi) => {
      if (f.type !== 'field') return;
      const fc = compOfNode(base[i] + fi);
      for (const t of f.touches) {
        const cc = compOfNode(base[i] + t);
        if (!fc.touches.includes(cc.id)) fc.touches.push(cc.id);
      }
    });
  }
  habitants.forEach((h, hi) => {
    const i = cells.get(ck(h.x, h.y));
    if (i === undefined) return;
    const c = compOfNode(base[i] + h.feature);
    if (!c) return;
    c.owners[h.player] += 1;
    c.habs.push(hi);
  });
  return { comps, cells, base, rt, at: (x, y, f) => {
      const i = cells.get(ck(x, y));
      return i === undefined || f >= rt[i].features.length ? null : compOfNode(base[i] + f);
    } };
}

/** The feature graph of a game: { comps, at(x, y, feature) }. See `build` for a comp's fields. */
export function analyze(state) {
  const a = build(state.placed, state.habitants);
  return { comps: a.comps, at: a.at };
}

// ---- Scoring -------------------------------------------------------------------------

/**
 * What the features of tile (x, y) are and what they are worth, for the info card: one entry
 * per distinct feature (two features of the tile in the same comp share one entry), cities
 * first, then roads, church, fields. Pass `feature` to get only that feature's entry.
 * Entry: { type, features [indexes on this tile], complete, tiles, shields, neighbours,
 *   citiesDone, citiesOpen (field), owners [n0, n1], cells, now, ifComplete }
 * `now` = what it is worth today (complete: its points; open: its end-of-game points);
 * `ifComplete` = what it would be worth complete (null for fields).
 */
export function featureInfo(state, x, y, feature = null) {
  const a = build(state.placed, state.habitants);
  const i = a.cells.get(ck(x, y));
  if (i === undefined) return [];
  const fs = a.rt[i].features;
  const byComp = new Map();
  fs.forEach((_, f) => {
    if (feature !== null && f !== feature) return;
    const c = a.at(x, y, f);
    if (!byComp.has(c)) byComp.set(c, []);
    byComp.get(c).push(f);
  });
  const ORDER = { city: 0, road: 1, church: 2, field: 3 };
  return [...byComp]
    .map(([c, features]) => {
      const done = c.type === 'field' ? c.touches.filter((id) => a.comps[id].complete).length : 0;
      let ifComplete = null;
      if (c.type === 'road') ifComplete = c.tiles;
      else if (c.type === 'city') ifComplete = 2 * (c.tiles + c.shields);
      else if (c.type === 'church') ifComplete = 9;
      return {
        type: c.type,
        features,
        complete: c.complete,
        tiles: c.tiles,
        shields: c.shields,
        neighbours: c.neighbours,
        citiesDone: done,
        citiesOpen: c.type === 'field' ? c.touches.length - done : 0,
        owners: c.owners.slice(),
        cells: c.cells.map((p) => ({ ...p })),
        now: value(c, a.comps),
        ifComplete,
      };
    })
    .sort((p, q) => ORDER[p.type] - ORDER[q.type] || p.features[0] - q.features[0]);
}

/** What a feature is worth now: complete = full points, open = end-of-game points. */
function value(comp, comps) {
  switch (comp.type) {
    case 'road': return comp.tiles;
    case 'city': return (comp.complete ? 2 : 1) * (comp.tiles + comp.shields);
    case 'church': return 1 + comp.neighbours;
    default: return 3 * comp.touches.filter((id) => comps[id].complete).length;
  }
}

/** Players with the most habitants on a feature (ties: all of them); [] if nobody. */
function winners(comp) {
  const m = Math.max(comp.owners[0], comp.owners[1]);
  if (m === 0) return [];
  return [0, 1].filter((p) => comp.owners[p] === m);
}

const CATEGORY = { road: 'roads', city: 'cities', church: 'churches', field: 'farms' };
const emptyTally = () => ({ roads: 0, cities: 0, churches: 0, farms: 0 });
const total = (t) => t.roads + t.cities + t.churches + t.farms;
const playersOf = (mode) => (mode === 'cpu' ? 2 : 1);

// ---- New game / draw ---------------------------------------------------------------------

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Next tile of the stack that can be laid somewhere (the others are thrown away), or null. */
function nextPlayable(st) {
  while (st.stack.length) {
    const t = st.stack.shift();
    if (legalFor(st.placed, t).length) return t;
    st.discarded.push(t);
    st.lastDiscarded.push(t);
  }
  return null;
}

/**
 * Draw the next playable tile into `st.hand` (a fresh, mutable copy), or finish the game.
 * Two-tile variant: the player whose turn it is also keeps `spare[turn]`, a second playable
 * tile; a spare that no longer fits anywhere is thrown away and replaced.
 */
function draw(st) {
  st.hand = null;
  st.lastDiscarded = [];
  const p = st.turn;
  if (st.twoTiles && st.spare[p] !== null && !legalFor(st.placed, st.spare[p]).length) {
    st.discarded.push(st.spare[p]);
    st.lastDiscarded.push(st.spare[p]);
    st.spare[p] = null;
  }
  st.hand = nextPlayable(st);
  if (st.twoTiles) {
    if (st.hand === null) {
      st.hand = st.spare[p];
      st.spare[p] = null;
    } else if (st.spare[p] === null) st.spare[p] = nextPlayable(st);
  }
  if (st.hand !== null) {
    st.phase = 'place';
    return;
  }
  finish(st);
}

/**
 * Start a game. mode: 'solo' | 'cpu'; `twoTiles`: the two-tile variant (each player holds a
 * second tile and picks which one to lay). State (all JSON-safe):
 * { mode, twoTiles, spare [tile id | null x2] (the second tile of each player; null when not in
 *   the variant or none left), stack (top first), placed [{x,y,t,rot}], habitants [{player,x,y,feature}],
 *   scores [n,n], tally [{roads,cities,churches,farms} x2] (scores split by source; the sum of a
 *   tally is that player's score), left [n,n] (habitants in hand), turn, phase
 *   'place'|'habitant'|'over', hand (tile id | null), final (breakdown per player | null),
 *   discarded [all tiles thrown away], lastDiscarded [thrown away by the last draw],
 *   events [what the last move scored] }.
 */
export function newGame(mode = 'solo', rng = Math.random, { twoTiles = false } = {}) {
  const ids = [];
  for (const t of TILE_IDS) {
    const n = TILES[t].count - (t === START_TILE ? 1 : 0);
    for (let i = 0; i < n; i++) ids.push(t);
  }
  const st = {
    mode,
    twoTiles: !!twoTiles,
    spare: [null, null],
    stack: shuffle(ids, rng),
    placed: [{ x: 0, y: 0, t: START_TILE, rot: 0 }],
    habitants: [],
    scores: [0, 0],
    tally: [emptyTally(), emptyTally()],
    left: [HABITANTS, HABITANTS],
    turn: 0,
    phase: 'place',
    hand: null,
    final: null,
    discarded: [],
    lastDiscarded: [],
    events: [],
  };
  draw(st);
  return st;
}

const clone = (s) => ({
  ...s,
  stack: s.stack.slice(),
  placed: s.placed.slice(),
  habitants: s.habitants.slice(),
  scores: s.scores.slice(),
  tally: s.tally.map((t) => ({ ...t })),
  left: s.left.slice(),
  spare: s.spare.slice(),
  discarded: s.discarded.slice(),
  lastDiscarded: s.lastDiscarded.slice(),
  events: [],
});

// ---- Turn ----------------------------------------------------------------------------------

/** Lay the tile in hand at (x, y), `rot` quarter turns. Phase becomes 'habitant'. */
export function placeTile(state, x, y, rot) {
  if (state.phase !== 'place' || !canPlace(state, x, y, rot)) return state;
  const st = clone(state);
  st.placed.push({ x, y, t: state.hand, rot });
  st.hand = null;
  st.lastDiscarded = [];
  st.phase = 'habitant';
  return st;
}

/** Two-tile variant: swap the tile in hand with the player's second tile (phase 'place'). */
export function swapTile(state) {
  const p = state.turn;
  const other = state.spare?.[p];
  if (state.phase !== 'place' || !state.twoTiles || other == null) return state;
  if (!legalFor(state.placed, other).length) return state;
  const st = clone(state);
  st.spare[p] = state.hand;
  st.hand = other;
  return st;
}

/** A version-1 save of a game (before the two-tile variant): add its fields. */
export function upgradeV1(game) {
  if (!game || typeof game !== 'object') return game;
  return { ...game, twoTiles: false, spare: [null, null] };
}

/** Feature indexes of the tile just placed that can take a habitant (`phase` 'habitant'). */
export function habitantOptions(state) {
  if (state.phase !== 'habitant' || state.left[state.turn] <= 0) return [];
  const last = state.placed[state.placed.length - 1];
  const a = build(state.placed, state.habitants);
  const out = [];
  ROT[last.t][last.rot].features.forEach((_, f) => {
    const c = a.at(last.x, last.y, f);
    if (c.owners[0] + c.owners[1] === 0) out.push(f);
  });
  return out;
}

function award(st, comp, comps, a, final) {
  const w = winners(comp);
  if (!w.length) return;
  const pts = value(comp, comps);
  if (!pts) return;
  for (const p of w) {
    st.tally[p][CATEGORY[comp.type]] += pts;
    st.scores[p] += pts;
  }
  st.events.push({ kind: comp.type, players: w, points: pts, cells: comp.cells.map((c) => ({ ...c })), final });
}

function finish(st) {
  for (let p = 0; p < 2; p++) {
    if (st.spare[p] !== null) st.discarded.push(st.spare[p]); // never laid: thrown away
    st.spare[p] = null;
  }
  const a = build(st.placed, st.habitants);
  for (const comp of a.comps) if (comp.type !== 'field' && !comp.complete) award(st, comp, a.comps, a, true);
  for (const comp of a.comps) if (comp.type === 'field') award(st, comp, a.comps, a, true);
  st.phase = 'over';
  st.hand = null;
  const n = playersOf(st.mode);
  st.final = st.tally.slice(0, n).map((t) => ({ ...t, total: total(t) }));
}

/**
 * Put a habitant on `feature` of the tile just placed (or null to pass), score what the tile
 * completed (the habitants on it go home), then pass the turn and draw the next playable tile,
 * or end the game (final scoring) when the stack is empty.
 */
export function placeHabitant(state, feature = null) {
  if (state.phase !== 'habitant') return state;
  if (feature !== null && !habitantOptions(state).includes(feature)) return state;
  const st = clone(state);
  const last = st.placed[st.placed.length - 1];
  if (feature !== null) {
    st.habitants.push({ player: st.turn, x: last.x, y: last.y, feature });
    st.left[st.turn] -= 1;
  }
  // Features the new tile may have completed: its own, and any church in the 3x3 around it.
  const a = build(st.placed, st.habitants);
  const cand = new Set();
  ROT[last.t][last.rot].features.forEach((_, f) => cand.add(a.at(last.x, last.y, f)));
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const c = a.at(last.x + dx, last.y + dy, 0); // a church is always feature 0
    if (c && c.type === 'church') cand.add(c);
  }
  const home = new Set();
  for (const comp of [...cand].sort((p, q) => p.id - q.id)) {
    if (comp.type === 'field' || !comp.complete || !comp.habs.length) continue;
    award(st, comp, a.comps, a, false);
    for (const hi of comp.habs) {
      home.add(hi);
      st.left[st.habitants[hi].player] += 1;
    }
  }
  if (home.size) st.habitants = st.habitants.filter((_, i) => !home.has(i));
  st.turn = st.mode === 'cpu' ? 1 - st.turn : 0;
  draw(st);
  return st;
}

/**
 * Final breakdown per player: [{ roads, cities, churches, farms, total }].
 * It is the points already scored during the game (by source) plus the end-of-game points of
 * everything still on the board (open roads/cities/churches, then farms), so total = score.
 * On a finished game this is `state.final`; on a game in progress it is a projection.
 */
export function finalScore(state) {
  if (state.final) return state.final;
  const st = clone(state);
  finish(st);
  return st.final;
}

// ---- Computer player -----------------------------------------------------------------------

/** What an open feature is expected to be worth to whoever claims it (a guess, not a promise). */
function claimEstimate(comp, comps) {
  if (comp.type === 'church') return 0.5 * (1 + comp.neighbours) + (comp.neighbours >= 6 ? 2 : 0);
  if (comp.type === 'field') {
    let done = 0;
    let open = 0;
    for (const id of comp.touches) comps[id].complete ? done++ : open++;
    return 1.5 * done + 0.5 * open;
  }
  return 0.5 * value(comp, comps);
}

/**
 * Greedy move for the player whose turn it is (phase 'place'): tries every legal place x
 * rotation x habitant choice (x tile, in the two-tile variant) and keeps the best.
 * Returns { x, y, rot, feature | null, swap } (swap: lay the second tile; call swapTile first).
 * Score = points it makes now - points the other player makes now (completions) + guessed
 * value of a claimed open feature - the cost of a habitant (higher when few are left).
 * `rng` only breaks ties. It does not look at the stack.
 */
export function cpuMove(state, rng = Math.random) {
  const me = state.turn;
  const opp = 1 - me;
  const left = state.left[me];
  let best = null;
  let bestScore = -Infinity;
  // Two-tile variant: it weighs both tiles; `swap` says it lays its second tile.
  const tiles = [{ t: state.hand, swap: false }];
  const other = state.twoTiles ? state.spare[me] : null;
  if (other != null && legalFor(state.placed, other).length) tiles.push({ t: other, swap: true });
  for (const { t, swap } of tiles) for (const pl of legalFor(state.placed, t)) {
    const placed = [...state.placed, { x: pl.x, y: pl.y, t, rot: pl.rot }];
    const a = build(placed, state.habitants);
    const featureCount = ROT[t][pl.rot].features.length;
    const cand = new Set();
    for (let f = 0; f < featureCount; f++) cand.add(a.at(pl.x, pl.y, f));
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const c = a.at(pl.x + dx, pl.y + dy, 0); // a church is always feature 0
      if (c && c.type === 'church') cand.add(c);
    }
    let baseScore = 0;
    for (const c of cand) {
      if (c.type === 'field' || !c.complete) continue;
      const w = winners(c);
      const v = value(c, a.comps);
      if (w.includes(me)) baseScore += v;
      if (w.includes(opp)) baseScore -= v;
    }
    const consider = (feature, score) => {
      const s = score + rng() * 1e-3;
      if (s > bestScore) {
        bestScore = s;
        best = { x: pl.x, y: pl.y, rot: pl.rot, feature, swap };
      }
    };
    consider(null, baseScore);
    if (left <= 0) continue;
    const cost = 1 + (HABITANTS - left) * 0.5;
    for (let f = 0; f < featureCount; f++) {
      const c = a.at(pl.x, pl.y, f);
      if (c.owners[0] + c.owners[1] > 0) continue;
      if (c.type !== 'field' && c.complete) consider(f, baseScore + value(c, a.comps));
      else consider(f, baseScore + claimEstimate(c, a.comps) - cost - (c.type === 'field' ? 1.5 : 0));
    }
  }
  return best;
}

// ---- Validation ----------------------------------------------------------------------------

const isInt = (n) => Number.isInteger(n);

/** Is `s` a game this version can resume? Strict: a save from a bug or an old shape is not. */
export function isValidState(s) {
  try {
    if (!s || typeof s !== 'object') return false;
    if (s.mode !== 'solo' && s.mode !== 'cpu') return false;
    const players = playersOf(s.mode);
    if (typeof s.twoTiles !== 'boolean' || !Array.isArray(s.spare) || s.spare.length !== 2) return false;
    if (!s.spare.every((t) => t === null || TILES[t])) return false;
    if (!s.twoTiles && s.spare.some((t) => t !== null)) return false;
    if (players === 1 && s.spare[1] !== null) return false;
    if (s.phase === 'over' && s.spare.some((t) => t !== null)) return false;
    if (!['place', 'habitant', 'over'].includes(s.phase)) return false;
    for (const k of ['stack', 'placed', 'habitants', 'discarded', 'lastDiscarded', 'events']) if (!Array.isArray(s[k])) return false;
    if (!s.stack.every((t) => TILES[t]) || !s.discarded.every((t) => TILES[t]) || !s.lastDiscarded.every((t) => TILES[t])) return false;
    if (s.hand !== null && !TILES[s.hand]) return false;
    if (!Array.isArray(s.scores) || s.scores.length !== 2 || !s.scores.every((n) => isInt(n) && n >= 0)) return false;
    if (!Array.isArray(s.left) || s.left.length !== 2 || !s.left.every((n) => isInt(n) && n >= 0 && n <= HABITANTS)) return false;
    if (!Array.isArray(s.tally) || s.tally.length !== 2) return false;
    for (let p = 0; p < 2; p++) {
      const t = s.tally[p];
      if (!t || !['roads', 'cities', 'churches', 'farms'].every((k) => isInt(t[k]) && t[k] >= 0)) return false;
      if (total(t) !== s.scores[p]) return false;
    }
    if (!isInt(s.turn) || s.turn < 0 || s.turn >= players) return false;

    // Tiles: every tile exactly once overall.
    const counts = {};
    const add = (t) => (counts[t] = (counts[t] || 0) + 1);
    s.stack.forEach(add);
    s.discarded.forEach(add);
    if (s.hand) add(s.hand);
    s.spare.forEach((t) => t && add(t));
    if (!s.placed.length) return false;
    const seen = new Set();
    for (const p of s.placed) {
      if (!p || !TILES[p.t] || !isInt(p.x) || !isInt(p.y) || !isInt(p.rot) || p.rot < 0 || p.rot > 3) return false;
      if (seen.has(ck(p.x, p.y))) return false;
      seen.add(ck(p.x, p.y));
      add(p.t);
    }
    for (const t of TILE_IDS) if ((counts[t] || 0) !== TILES[t].count) return false;
    const p0 = s.placed[0];
    if (p0.t !== START_TILE || p0.x !== 0 || p0.y !== 0 || p0.rot !== 0) return false;

    // Map: edges match, everything is connected.
    const cells = cellMap(s.placed);
    for (let i = 0; i < s.placed.length; i++) {
      const p = s.placed[i];
      for (let side = 1; side <= 2; side++) {
        const j = cells.get(ck(p.x + DX[side], p.y + DY[side]));
        if (j !== undefined && ROT[p.t][p.rot].edges[side] !== ROT[s.placed[j].t][s.placed[j].rot].edges[(side + 2) % 4]) return false;
      }
    }
    const reach = new Set([0]);
    const queue = [0];
    while (queue.length) {
      const p = s.placed[queue.pop()];
      for (let side = 0; side < 4; side++) {
        const j = cells.get(ck(p.x + DX[side], p.y + DY[side]));
        if (j !== undefined && !reach.has(j)) { reach.add(j); queue.push(j); }
      }
    }
    if (reach.size !== s.placed.length) return false;

    // Habitants.
    const mine = [0, 0];
    for (const h of s.habitants) {
      if (!h || !isInt(h.player) || h.player < 0 || h.player >= players) return false;
      const i = cells.get(ck(h.x, h.y));
      if (i === undefined || !isInt(h.feature) || h.feature < 0 || h.feature >= ROT[s.placed[i].t][s.placed[i].rot].features.length) return false;
      mine[h.player] += 1;
    }
    for (let p = 0; p < 2; p++) if (s.left[p] + mine[p] !== HABITANTS) return false;
    // (Several habitants may share a feature: separate claims can merge later. That is legal.)

    // Phase.
    if (s.phase === 'place') {
      if (!s.hand || s.final !== null || !legalFor(s.placed, s.hand).length) return false;
    } else if (s.phase === 'habitant') {
      if (s.hand !== null || s.final !== null || s.placed.length < 2) return false;
    } else {
      if (s.hand !== null || s.stack.length || !Array.isArray(s.final) || s.final.length !== players) return false;
      for (let p = 0; p < players; p++) {
        const f = s.final[p];
        if (!f || f.total !== s.scores[p] || total(f) !== f.total) return false;
        for (const k of ['roads', 'cities', 'churches', 'farms']) if (f[k] !== s.tally[p][k]) return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}
