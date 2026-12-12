// Doubles: pure game logic (no DOM). Slide tiles on a 4x4 grid; two equal tiles
// that collide merge into their sum. Reach the goal tile to win, keep going for
// a higher score.
//
// State (plain JSON, saved as is):
//   { tiles: [{id, v, r, c}], score, nextId, moves, won, keepPlaying, over }
// Tiles carry ids so the renderer can animate each one from its old position.

export const SIZE = 4;
export const GOAL = 2048;

const DIRS = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1],
};

const inside = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

function gridOf(tiles) {
  const g = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  for (const t of tiles) g[t.r][t.c] = t;
  return g;
}

export function emptyCells(tiles) {
  const g = gridOf(tiles);
  const cells = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (!g[r][c]) cells.push([r, c]);
  return cells;
}

/** Add a 2 (90%) or a 4 (10%) on a random empty cell. Returns {state, tile}. */
export function spawn(state, rng = Math.random) {
  const cells = emptyCells(state.tiles);
  if (!cells.length) return { state, tile: null };
  const [r, c] = cells[Math.floor(rng() * cells.length)];
  const tile = { id: state.nextId, v: rng() < 0.9 ? 2 : 4, r, c };
  return { state: { ...state, tiles: [...state.tiles, tile], nextId: state.nextId + 1 }, tile };
}

export function newGame(rng = Math.random) {
  let state = { tiles: [], score: 0, nextId: 1, moves: 0, won: false, keepPlaying: false, over: false };
  state = spawn(state, rng).state;
  return spawn(state, rng).state;
}

export function canMove(tiles) {
  if (tiles.length < SIZE * SIZE) return true;
  const g = gridOf(tiles);
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      const v = g[r][c].v;
      if ((c + 1 < SIZE && g[r][c + 1].v === v) || (r + 1 < SIZE && g[r + 1][c].v === v)) return true;
    }
  return false;
}

export function maxTile(tiles) {
  return tiles.reduce((m, t) => Math.max(m, t.v), 0);
}

/** True when the game waits for the player to choose (won) or cannot continue (over). */
export function isPaused(state) {
  return state.over || (state.won && !state.keepPlaying);
}

/**
 * Slide every tile in a direction, without spawning.
 * Returns { state, moved, gained, ghosts, merged, pairs }:
 *   ghosts: [{id, r, c}] tiles that disappeared into a merge, with the cell they slid to
 *   merged: ids of the tiles created by merges
 *   pairs:  [{id, v, r, c, a, b}] one per merge: the new tile (id, value, cell), and the
 *           two tiles that fuse into it: `b` is the one ahead, `a` the one sliding into it
 */
export function slide(state, dir) {
  const [dr, dc] = DIRS[dir];
  const g = gridOf(state.tiles.map((t) => ({ ...t })));
  const order = [0, 1, 2, 3];
  const rows = dr === 1 ? [...order].reverse() : order;
  const cols = dc === 1 ? [...order].reverse() : order;
  const fresh = new Set(); // tiles created this move cannot merge again
  const ghosts = [];
  const merged = [];
  const pairs = [];
  let nextId = state.nextId;
  let gained = 0;
  let moved = false;

  for (const r of rows)
    for (const c of cols) {
      const t = g[r][c];
      if (!t) continue;
      let pr = r;
      let pc = c;
      while (inside(pr + dr, pc + dc) && !g[pr + dr][pc + dc]) {
        pr += dr;
        pc += dc;
      }
      const nr = pr + dr;
      const nc = pc + dc;
      const other = inside(nr, nc) ? g[nr][nc] : null;
      if (other && other.v === t.v && !fresh.has(other)) {
        const m = { id: nextId++, v: t.v * 2, r: nr, c: nc };
        fresh.add(m);
        ghosts.push({ id: t.id, r: nr, c: nc }, { id: other.id, r: nr, c: nc });
        merged.push(m.id);
        pairs.push({ id: m.id, v: m.v, r: nr, c: nc, a: t.id, b: other.id });
        g[r][c] = null;
        g[nr][nc] = m;
        gained += m.v;
        moved = true;
      } else if (pr !== r || pc !== c) {
        g[r][c] = null;
        t.r = pr;
        t.c = pc;
        g[pr][pc] = t;
        moved = true;
      }
    }

  const tiles = g.flat().filter(Boolean).sort((a, b) => a.id - b.id);
  return {
    state: { ...state, tiles, nextId, score: state.score + gained },
    moved,
    gained,
    ghosts,
    merged,
    pairs,
  };
}

/**
 * One player move: slide, then spawn a tile and update won/over.
 * Returns the slide result plus { spawned: id|null, wonNow: boolean }.
 */
export function play(state, dir, rng = Math.random) {
  const none = { state, moved: false, gained: 0, ghosts: [], merged: [], pairs: [], spawned: null, wonNow: false };
  if (isPaused(state)) return none;
  const res = slide(state, dir);
  if (!res.moved) return none;
  const { state: s, tile } = spawn(res.state, rng);
  const reachedGoal = maxTile(s.tiles) >= GOAL;
  const wonNow = reachedGoal && !state.won;
  const next = { ...s, moves: s.moves + 1, won: state.won || reachedGoal, over: !canMove(s.tiles) };
  return { ...res, state: next, spawned: tile?.id ?? null, wonNow };
}

/** Sanity check for a saved state before trusting it. */
export function isValidState(s) {
  if (!s || !Array.isArray(s.tiles) || typeof s.score !== 'number' || typeof s.nextId !== 'number')
    return false;
  const seen = new Set();
  return s.tiles.every((t) => {
    const ok =
      Number.isInteger(t.r) && Number.isInteger(t.c) && inside(t.r, t.c) &&
      Number.isInteger(t.v) && t.v >= 2 && !seen.has(`${t.r},${t.c}`);
    seen.add(`${t.r},${t.c}`);
    return ok;
  });
}
