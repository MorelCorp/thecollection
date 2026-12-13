// Tenfold: the rules. No DOM in this file: pure functions on a plain, JSON-safe state
// object (it is saved as is). Pass `rng` in, so tests can fix the random choices.
//
// A 10×10 grid and a tray of three pieces. Place every piece of the tray (any order) to get
// three new ones. A full row or column clears. The game ends when no piece left in the
// tray fits anywhere. Pieces never rotate.
//
// State: { grid, tray, score, moves, over }
//   grid   SIZE*SIZE numbers, row by row: 0 = empty, else the colour (1..COLOURS) of what sits there
//   tray   TRAY entries: a piece id (index in PIECES), or null once placed
//   score, moves   integers;  over   true when no piece of the tray fits

export const SIZE = 10;
export const TRAY = 3;

/** Every piece: its cells as [row, col], its colour, and how often it is dealt. */
export const PIECES = [
  { cells: [[0, 0]], colour: 1, weight: 2 },
  { cells: [[0, 0], [0, 1]], colour: 2, weight: 3 },
  { cells: [[0, 0], [1, 0]], colour: 2, weight: 3 },
  { cells: [[0, 0], [0, 1], [0, 2]], colour: 3, weight: 3 },
  { cells: [[0, 0], [1, 0], [2, 0]], colour: 3, weight: 3 },
  { cells: [[0, 0], [0, 1], [0, 2], [0, 3]], colour: 4, weight: 2 },
  { cells: [[0, 0], [1, 0], [2, 0], [3, 0]], colour: 4, weight: 2 },
  { cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], colour: 5, weight: 1 },
  { cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], colour: 5, weight: 1 },
  { cells: [[0, 0], [0, 1], [1, 0], [1, 1]], colour: 6, weight: 3 },
  { cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]], colour: 7, weight: 1 },
  // corners of three
  { cells: [[0, 0], [0, 1], [1, 0]], colour: 8, weight: 2 },
  { cells: [[0, 0], [0, 1], [1, 1]], colour: 8, weight: 2 },
  { cells: [[0, 0], [1, 0], [1, 1]], colour: 8, weight: 2 },
  { cells: [[0, 1], [1, 0], [1, 1]], colour: 8, weight: 2 },
  // corners of five
  { cells: [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]], colour: 9, weight: 1 },
  { cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]], colour: 9, weight: 1 },
  { cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], colour: 9, weight: 1 },
  { cells: [[0, 2], [1, 2], [2, 0], [2, 1], [2, 2]], colour: 9, weight: 1 },
];
export const COLOURS = 9;

/** Width and height of a piece, in cells. */
export function pieceSize(id) {
  const cells = PIECES[id].cells;
  return {
    rows: 1 + Math.max(...cells.map(([r]) => r)),
    cols: 1 + Math.max(...cells.map(([, c]) => c)),
  };
}

const TOTAL_WEIGHT = PIECES.reduce((n, p) => n + p.weight, 0);

function deal(rng) {
  let x = rng() * TOTAL_WEIGHT;
  for (let id = 0; id < PIECES.length; id++) {
    x -= PIECES[id].weight;
    if (x < 0) return id;
  }
  return PIECES.length - 1;
}

function dealTray(rng) {
  return Array.from({ length: TRAY }, () => deal(rng));
}

/** Points for clearing `n` lines at once: 10, 30, 60, 100... */
export function lineBonus(n) {
  return (10 * n * (n + 1)) / 2;
}

export function newGame(rng = Math.random) {
  return { grid: Array(SIZE * SIZE).fill(0), tray: dealTray(rng), score: 0, moves: 0, over: false };
}

/**
 * What placing tray piece `slot` with its top-left corner on (row, col) would do.
 * ok: it fits (inside the grid, on empty cells). cells: the grid indexes it would cover
 * (only those inside the grid). rows, cols: the lines it would complete.
 */
export function preview(state, slot, row, col) {
  const id = state.tray[slot];
  if (id == null) return { ok: false, cells: [], rows: [], cols: [] };
  const cells = [];
  let ok = true;
  for (const [dr, dc] of PIECES[id].cells) {
    const r = row + dr;
    const c = col + dc;
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) {
      ok = false;
      continue;
    }
    if (state.grid[r * SIZE + c]) ok = false;
    cells.push(r * SIZE + c);
  }
  if (!ok) return { ok, cells, rows: [], cols: [] };
  const filled = new Set(cells);
  const full = (i) => state.grid[i] !== 0 || filled.has(i);
  const rows = [];
  const cols = [];
  for (let k = 0; k < SIZE; k++) {
    if (Array.from({ length: SIZE }, (_, j) => k * SIZE + j).every(full)) rows.push(k);
    if (Array.from({ length: SIZE }, (_, j) => j * SIZE + k).every(full)) cols.push(k);
  }
  return { ok, cells, rows, cols };
}

/** Does piece `id` fit somewhere on `grid`? */
export function fitsAnywhere(grid, id) {
  const probe = { grid, tray: [id] };
  const { rows, cols } = pieceSize(id);
  for (let r = 0; r + rows <= SIZE; r++) {
    for (let c = 0; c + cols <= SIZE; c++) if (preview(probe, 0, r, c).ok) return true;
  }
  return false;
}

/**
 * Place tray piece `slot` at (row, col). Returns the same state if it does not fit.
 * Scores one point per cell placed plus lineBonus(lines cleared). Refills an empty tray,
 * then ends the game if nothing left in the tray fits.
 */
export function place(state, slot, row, col, rng = Math.random) {
  if (state.over) return state;
  const p = preview(state, slot, row, col);
  if (!p.ok) return state;
  const id = state.tray[slot];
  const grid = state.grid.slice();
  for (const i of p.cells) grid[i] = PIECES[id].colour;
  for (const r of p.rows) for (let j = 0; j < SIZE; j++) grid[r * SIZE + j] = 0;
  for (const c of p.cols) for (let j = 0; j < SIZE; j++) grid[j * SIZE + c] = 0;
  let tray = state.tray.map((t, k) => (k === slot ? null : t));
  if (tray.every((t) => t == null)) tray = dealTray(rng);
  const over = !tray.some((t) => t != null && fitsAnywhere(grid, t));
  return {
    grid,
    tray,
    score: state.score + p.cells.length + lineBonus(p.rows.length + p.cols.length),
    moves: state.moves + 1,
    over,
  };
}

/** Is `s` a game this version can resume? (A save from a bug or an old shape is not.) */
export function isValidState(s) {
  return (
    !!s &&
    Array.isArray(s.grid) && s.grid.length === SIZE * SIZE &&
    s.grid.every((v) => Number.isInteger(v) && v >= 0 && v <= COLOURS) &&
    Array.isArray(s.tray) && s.tray.length === TRAY &&
    s.tray.every((t) => t === null || (Number.isInteger(t) && t >= 0 && t < PIECES.length)) &&
    s.tray.some((t) => t !== null) &&
    Number.isInteger(s.score) && s.score >= 0 &&
    Number.isInteger(s.moves) && s.moves >= 0 &&
    typeof s.over === 'boolean'
  );
}
