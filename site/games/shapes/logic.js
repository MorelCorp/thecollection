// Shapes: the rules. No DOM in this file: pure functions on a plain, JSON-safe state
// object (it is saved as is). Randomness comes in as `rng`, time as `dt` (ms).
//
// A 10×20 well. Shapes of four squares fall one at a time; steer and turn them so they
// fill whole rows. Full rows clear and score; every 10 rows the level, and the speed, go up.
// A shape that locks with a square above the well ends the game.

export const COLS = 10;
export const ROWS = 20;
export const KINDS = 7; // shape kinds, numbered 1..7 (0 = empty cell)
export const CLEAR_MS = 260; // full rows flash this long before they go
export const LOCK_MS = 500; // a landed shape can still slide this long
const LOCK_RESETS = 15; // moves that restart the lock timer, per shape
const PREVIEW = 3; // upcoming shapes shown

// Each kind: its squares in rotation 0, inside a size×size box.
const BASE = {
  1: { size: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] }, // bar
  2: { size: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] }, // block
  3: { size: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] }, // tee
  4: { size: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] }, // step right
  5: { size: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] }, // step left
  6: { size: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] }, // hook left
  7: { size: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] }, // hook right
};

/** SHAPES[kind][rot] = [[x, y], ...] in the kind's box, rot 0..3 clockwise. */
export const SHAPES = {};
for (const [k, { size, cells }] of Object.entries(BASE)) {
  const rots = [cells];
  for (let r = 1; r < 4; r++) rots.push(rots[r - 1].map(([x, y]) => [size - 1 - y, x]));
  SHAPES[k] = rots;
}
export const boxSize = (kind) => BASE[kind].size;

// Where to try a turned shape when it does not fit where it is.
const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1]];

export const levelOf = (lines) => Math.floor(lines / 10) + 1;
/** Time for one row of fall at a level. */
export const fallMs = (level) => Math.max(45, Math.round(800 * 0.84 ** (level - 1)));
export const LINE_POINTS = [0, 100, 300, 500, 800];

/** The squares of a shape on the board: [[col, row], ...] (rows can be negative: above the well). */
export function cellsOf(p) {
  return SHAPES[p.k][p.r].map(([x, y]) => [p.x + x, p.y + y]);
}

function fits(board, p) {
  return cellsOf(p).every(
    ([c, r]) => c >= 0 && c < COLS && r < ROWS && (r < 0 || board[r * COLS + c] === 0),
  );
}

/** Shapes come in shuffled sets of all seven, so no kind is ever long missing. */
function refill(queue, rng) {
  const q = [...queue];
  while (q.length <= PREVIEW) {
    const bag = [1, 2, 3, 4, 5, 6, 7];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    q.push(...bag);
  }
  return q;
}

function spawn(state, rng) {
  const queue = refill(state.queue, rng);
  const k = queue.shift();
  const size = boxSize(k);
  const piece = { k, r: 0, x: Math.floor((COLS - size) / 2), y: k === 1 ? -1 : 0 };
  const s = { ...state, queue: refill(queue, rng), piece, dropMs: 0, lockMs: 0, lockResets: 0, pieces: state.pieces + 1 };
  return fits(s.board, piece) ? s : { ...s, over: true };
}

export function newGame(rng = Math.random) {
  return spawn(
    {
      board: Array(COLS * ROWS).fill(0),
      piece: null,
      queue: [],
      score: 0,
      lines: 0,
      level: 1,
      pieces: 0,
      dropMs: 0,
      lockMs: 0,
      lockResets: 0,
      clearing: null, // { rows: [row, ...], ms } while full rows flash
      over: false,
      paused: false,
    },
    rng,
  );
}

/** The next shapes to come, for the preview. */
export const upcoming = (state) => state.queue.slice(0, PREVIEW);

const active = (s) => !s.over && !s.paused && !s.clearing && s.piece;
const grounded = (s) => !fits(s.board, { ...s.piece, y: s.piece.y + 1 });

/** After a shape moved or turned: a landed shape gets a bit more time (a few times only). */
function moved(s, piece) {
  const next = { ...s, piece };
  if (next.lockResets < LOCK_RESETS && (grounded(next) || s.lockMs > 0)) {
    next.lockMs = 0;
    next.lockResets += 1;
  }
  return next;
}

/** Slide sideways by dx (±1). Returns the same state if it cannot. */
export function shift(s, dx) {
  if (!active(s)) return s;
  const p = { ...s.piece, x: s.piece.x + dx };
  return fits(s.board, p) ? moved(s, p) : s;
}

/** Turn clockwise (dir 1) or counter-clockwise (dir -1), nudging it free of walls if needed. */
export function rotate(s, dir = 1) {
  if (!active(s) || s.piece.k === 2) return s;
  const r = (s.piece.r + dir + 4) % 4;
  for (const [dx, dy] of KICKS) {
    const p = { ...s.piece, r, x: s.piece.x + dx, y: s.piece.y + dy };
    if (fits(s.board, p)) return moved(s, p);
  }
  return s;
}

/** Push down one row (1 point). On the ground it does nothing. */
export function softDrop(s) {
  if (!active(s) || grounded(s)) return s;
  return { ...s, piece: { ...s.piece, y: s.piece.y + 1 }, dropMs: 0, score: s.score + 1 };
}

/** Row the shape would land on: for the shadow under it. */
export function landingY(s) {
  let y = s.piece.y;
  while (fits(s.board, { ...s.piece, y: y + 1 })) y++;
  return y;
}

/** Drop straight down and lock at once (2 points a row). */
export function hardDrop(s, rng = Math.random) {
  if (!active(s)) return s;
  const y = landingY(s);
  return lock({ ...s, piece: { ...s.piece, y }, score: s.score + 2 * (y - s.piece.y) }, rng);
}

function lock(s, rng) {
  const board = [...s.board];
  let above = false;
  for (const [c, r] of cellsOf(s.piece)) {
    if (r < 0) above = true;
    else board[r * COLS + c] = s.piece.k;
  }
  if (above) return { ...s, board, piece: null, over: true };
  const rows = [];
  for (let r = 0; r < ROWS; r++) {
    if (board.slice(r * COLS, (r + 1) * COLS).every((v) => v)) rows.push(r);
  }
  if (!rows.length) return spawn({ ...s, board, piece: null }, rng);
  const lines = s.lines + rows.length;
  return {
    ...s,
    board,
    piece: null,
    clearing: { rows, ms: 0 },
    score: s.score + LINE_POINTS[rows.length] * s.level,
    lines,
    level: levelOf(lines),
  };
}

function removeRows(board, rows) {
  const keep = [];
  for (let r = 0; r < ROWS; r++) if (!rows.includes(r)) keep.push(...board.slice(r * COLS, (r + 1) * COLS));
  return [...Array(rows.length * COLS).fill(0), ...keep];
}

/** Let `dt` ms pass: the shape falls, locks when it has rested long enough; full rows go. */
export function tick(s, dt, rng = Math.random) {
  if (s.over || s.paused) return s;
  if (s.clearing) {
    const ms = s.clearing.ms + dt;
    if (ms < CLEAR_MS) return { ...s, clearing: { ...s.clearing, ms } };
    return spawn({ ...s, board: removeRows(s.board, s.clearing.rows), clearing: null }, rng);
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
  const kind = (k) => int(k) && k >= 1 && k <= KINDS;
  if (!s || typeof s !== 'object') return false;
  if (!Array.isArray(s.board) || s.board.length !== COLS * ROWS) return false;
  if (!s.board.every((v) => int(v) && v >= 0 && v <= KINDS)) return false;
  if (!Array.isArray(s.queue) || s.queue.length < PREVIEW || !s.queue.every(kind)) return false;
  if (![s.score, s.lines, s.level, s.pieces, s.lockResets].every(int)) return false;
  if (typeof s.dropMs !== 'number' || typeof s.lockMs !== 'number') return false;
  if (typeof s.over !== 'boolean' || typeof s.paused !== 'boolean') return false;
  if (s.clearing !== null && !(Array.isArray(s.clearing?.rows) && typeof s.clearing.ms === 'number'))
    return false;
  if (s.piece === null) return s.over || s.clearing !== null;
  const p = s.piece;
  return kind(p.k) && int(p.r) && p.r >= 0 && p.r < 4 && int(p.x) && int(p.y);
}
