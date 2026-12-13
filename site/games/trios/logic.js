// Trios: the rules. No DOM in this file: pure functions on a plain, JSON-safe state
// object (it is saved as is). Randomness comes in as `rng`, time as `dt` (ms).
//
// A 6×13 well. A stack of three gems falls; steer it and shuffle its order. Three or more
// gems of a kind in a line (across, down or diagonal) clear; the gems above fall, and new
// lines they make clear too, for more points each step of the chain.

export const COLS = 6;
export const ROWS = 13;
export const KINDS = 6; // gem kinds 1..6 (0 = empty)
export const CLEAR_MS = 330; // matched gems glow this long before they go
export const LOCK_MS = 400;
const LOCK_RESETS = 12;
const START_COL = 2;
export const GEMS_PER_LEVEL = 30;

export const levelOf = (cleared) => Math.floor(cleared / GEMS_PER_LEVEL) + 1;
export const fallMs = (level) => Math.max(60, Math.round(900 * 0.86 ** (level - 1)));
/** Points for clearing n gems at a step of a chain (1 = first) and a level. */
export const points = (n, chain, level) => n * 10 * chain * level;

const randomTrio = (rng) => Array.from({ length: 3 }, () => 1 + Math.floor(rng() * KINDS));

/** Board cells of the falling stack: [[col, row, kind], ...], top first. */
export function cellsOf(p) {
  return p.gems.map((k, i) => [p.x, p.y + i, k]);
}

function fits(board, p) {
  if (p.x < 0 || p.x >= COLS) return false;
  return cellsOf(p).every(([c, r]) => r < ROWS && (r < 0 || board[r * COLS + c] === 0));
}

function spawn(s, rng) {
  const piece = { x: START_COL, y: -2, gems: s.next };
  const next = { ...s, piece, next: randomTrio(rng), dropMs: 0, lockMs: 0, lockResets: 0, pieces: s.pieces + 1 };
  return fits(s.board, piece) ? next : { ...next, over: true };
}

export function newGame(rng = Math.random) {
  return spawn(
    {
      board: Array(COLS * ROWS).fill(0),
      piece: null,
      next: randomTrio(rng),
      score: 0,
      cleared: 0,
      level: 1,
      pieces: 0,
      dropMs: 0,
      lockMs: 0,
      lockResets: 0,
      clearing: null, // { cells: [index, ...], ms, chain } while matched gems glow
      bestChain: 0,
      over: false,
      paused: false,
    },
    rng,
  );
}

const active = (s) => !s.over && !s.paused && !s.clearing && s.piece;
const grounded = (s) => !fits(s.board, { ...s.piece, y: s.piece.y + 1 });

function moved(s, piece) {
  const next = { ...s, piece };
  if (next.lockResets < LOCK_RESETS && (grounded(next) || s.lockMs > 0)) {
    next.lockMs = 0;
    next.lockResets += 1;
  }
  return next;
}

/** Slide sideways by dx (±1). */
export function shift(s, dx) {
  if (!active(s)) return s;
  const p = { ...s.piece, x: s.piece.x + dx };
  return fits(s.board, p) ? moved(s, p) : s;
}

/** Shuffle the stack: the bottom gem goes to the top. */
export function cycle(s) {
  if (!active(s)) return s;
  const [a, b, c] = s.piece.gems;
  return moved(s, { ...s.piece, gems: [c, a, b] });
}

/** Push down one row (1 point). */
export function softDrop(s) {
  if (!active(s) || grounded(s)) return s;
  return { ...s, piece: { ...s.piece, y: s.piece.y + 1 }, dropMs: 0, score: s.score + 1 };
}

export function landingY(s) {
  let y = s.piece.y;
  while (fits(s.board, { ...s.piece, y: y + 1 })) y++;
  return y;
}

/** Drop straight down and lock at once (1 point a row). */
export function hardDrop(s, rng = Math.random) {
  if (!active(s)) return s;
  const y = landingY(s);
  return lock({ ...s, piece: { ...s.piece, y }, score: s.score + (y - s.piece.y) }, rng);
}

/** Every cell in a line of 3+ equal gems: across, down, or either diagonal. Sorted indexes. */
export function findMatches(board) {
  const hit = new Set();
  const at = (c, r) => (c >= 0 && c < COLS && r >= 0 && r < ROWS ? board[r * COLS + c] : 0);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const k = at(c, r);
      if (!k) continue;
      for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        if (at(c - dc, r - dr) === k) continue; // not the start of this line
        let n = 1;
        while (at(c + n * dc, r + n * dr) === k) n++;
        if (n >= 3) for (let i = 0; i < n; i++) hit.add((r + i * dr) * COLS + c + i * dc);
      }
    }
  }
  return [...hit].sort((a, b) => a - b);
}

/** Gems fall straight down into the gaps. */
export function settle(board) {
  const out = Array(COLS * ROWS).fill(0);
  for (let c = 0; c < COLS; c++) {
    let r2 = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      const k = board[r * COLS + c];
      if (k) out[r2-- * COLS + c] = k;
    }
  }
  return out;
}

/** Start clearing what matches on `board` (chain step `chain`), or bring the next stack. */
function resolve(s, board, chain, rng) {
  const cells = findMatches(board);
  if (!cells.length) return spawn({ ...s, board, piece: null, clearing: null }, rng);
  const cleared = s.cleared + cells.length;
  return {
    ...s,
    board,
    piece: null,
    clearing: { cells, ms: 0, chain },
    score: s.score + points(cells.length, chain, s.level),
    cleared,
    level: levelOf(cleared),
    bestChain: Math.max(s.bestChain, chain),
  };
}

function lock(s, rng) {
  const board = [...s.board];
  let above = false;
  for (const [c, r, k] of cellsOf(s.piece)) {
    if (r < 0) above = true;
    else board[r * COLS + c] = k;
  }
  if (above) return { ...s, board, piece: null, over: true }; // the stack sticks out of the well
  return resolve(s, board, 1, rng);
}

/** Let `dt` ms pass: the stack falls and locks; matched gems glow, go, and the rest fall. */
export function tick(s, dt, rng = Math.random) {
  if (s.over || s.paused) return s;
  if (s.clearing) {
    const ms = s.clearing.ms + dt;
    if (ms < CLEAR_MS) return { ...s, clearing: { ...s.clearing, ms } };
    const board = [...s.board];
    for (const i of s.clearing.cells) board[i] = 0;
    return resolve(s, settle(board), s.clearing.chain + 1, rng);
  }
  if (!s.piece) return spawn(s, rng);
  if (grounded(s)) {
    const lockMs = s.lockMs + dt;
    return lockMs >= LOCK_MS ? lock(s, rng) : { ...s, lockMs, dropMs: 0 };
  }
  let dropMs = s.dropMs + dt;
  let piece = s.piece;
  const step = fallMs(s.level);
  while (dropMs >= step && fits(s.board, { ...piece, y: piece.y + 1 })) {
    dropMs -= step;
    piece = { ...piece, y: piece.y + 1 };
  }
  return { ...s, piece, dropMs: Math.min(dropMs, step), lockMs: 0 };
}

export const setPaused = (s, paused) => (s.over ? s : { ...s, paused });

/** Is `s` a game this version can resume? */
export function isValidState(s) {
  const int = (n) => Number.isInteger(n);
  const gem = (k) => int(k) && k >= 1 && k <= KINDS;
  const trio = (g) => Array.isArray(g) && g.length === 3 && g.every(gem);
  if (!s || typeof s !== 'object') return false;
  if (!Array.isArray(s.board) || s.board.length !== COLS * ROWS) return false;
  if (!s.board.every((v) => v === 0 || gem(v))) return false;
  if (!trio(s.next)) return false;
  if (![s.score, s.cleared, s.level, s.pieces, s.lockResets, s.bestChain].every(int)) return false;
  if (typeof s.dropMs !== 'number' || typeof s.lockMs !== 'number') return false;
  if (typeof s.over !== 'boolean' || typeof s.paused !== 'boolean') return false;
  if (s.clearing !== null) {
    const c = s.clearing;
    if (!c || !Array.isArray(c.cells) || typeof c.ms !== 'number' || !int(c.chain)) return false;
  }
  if (s.piece === null) return s.over || s.clearing !== null;
  const p = s.piece;
  return int(p.x) && p.x >= 0 && p.x < COLS && int(p.y) && trio(p.gems);
}
