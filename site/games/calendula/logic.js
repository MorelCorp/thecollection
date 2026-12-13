// Calendula: the rules. No DOM in this file: pure functions on a plain, JSON-safe state
// object (it is saved as is).
//
// A calendar board of 53 cells (12 months, 31 days, 7 weekdays, 3 flowers) and ten
// pentominoes (50 cells). Cover every cell except today's month, day and weekday.
// Pieces can be rotated and flipped, and dragged anywhere: a piece may hang off the board
// or overlap another one while you think; those cells are "bad" until fixed.

export const W = 7;
export const H = 8;

// Shown on the board, so in French. Every label must be unique (mars is 'Mars', not 'Mar'
// which is mardi).
const MONTHS = ['Jan', 'Fév', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];
const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
export const FLOWER = '✿';

/**
 * The board, row by row: months on top, days 1–30 in rows of six, weekdays down the right
 * edge, and a short last row (31 and three flowers). null = no cell.
 *   Jan Feb Mar Apr May Jun Mon
 *   Jul Aug Sep Oct Nov Dec Tue
 *    1   2   3   4   5   6  Wed
 *    7  ...                 Thu
 *   13  ...                 Fri
 *   19  ...                 Sat
 *   25  ...  30             Sun
 *   31   ✿   ✿   ✿
 */
export const LABELS = (() => {
  const g = new Array(W * H).fill(null);
  for (let m = 0; m < 12; m++) g[(m < 6 ? 0 : W) + (m % 6)] = MONTHS[m];
  for (let d = 1; d <= 30; d++) g[(2 + Math.floor((d - 1) / 6)) * W + ((d - 1) % 6)] = String(d);
  for (let w = 0; w < 7; w++) g[w * W + 6] = WEEKDAYS[w];
  g[7 * W] = '31';
  for (let c = 1; c <= 3; c++) g[7 * W + c] = FLOWER;
  return g;
})();
export const isCell = (r, c) => r >= 0 && r < H && c >= 0 && c < W && LABELS[r * W + c] !== null;

/** The ten pieces, as drawn in their home orientation (rot 0, not flipped). */
export const PIECES = [
  { id: 'I', color: '#ff8a3d', rows: ['#####'] },
  { id: 'L', color: '#ffc93c', rows: ['####', '#...'] },
  { id: 'N', color: '#7ed957', rows: ['##..', '.###'] },
  { id: 'P', color: '#3ccfb4', rows: ['##', '##', '#.'] },
  { id: 'T', color: '#4cb0ff', rows: ['###', '.#.', '.#.'] },
  { id: 'U', color: '#8b7bff', rows: ['#.#', '###'] },
  { id: 'V', color: '#d77bff', rows: ['#..', '#..', '###'] },
  { id: 'W', color: '#ff6fae', rows: ['#..', '##.', '.##'] },
  { id: 'Y', color: '#ff5d5d', rows: ['####', '.#..'] },
  { id: 'Z', color: '#c9a27c', rows: ['##.', '.#.', '.##'] },
].map((p) => ({ ...p, cells: parseRows(p.rows) }));

function parseRows(rows) {
  const out = [];
  rows.forEach((row, r) => [...row].forEach((ch, c) => ch === '#' && out.push([r, c])));
  return out;
}

function normalize(cells) {
  const r0 = Math.min(...cells.map((x) => x[0]));
  const c0 = Math.min(...cells.map((x) => x[1]));
  return cells.map(([r, c]) => [r - r0, c - c0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/** A piece's cells for an orientation: flip (mirror left-right) first, then rotate a quarter turn clockwise `rot` times. */
export function shape(index, rot = 0, flip = false) {
  let cells = PIECES[index].cells.map(([r, c]) => [r, flip ? -c : c]);
  for (let k = 0; k < rot; k++) cells = cells.map(([r, c]) => [c, -r]);
  return normalize(cells);
}

export function size(cells) {
  return { h: 1 + Math.max(...cells.map((x) => x[0])), w: 1 + Math.max(...cells.map((x) => x[1])) };
}

// ---- Dates ---------------------------------------------------------------------

/** 'YYYY-MM-DD' of a Date, in local time. */
export function dateKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function parseKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key ?? '');
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return dateKey(d) === key ? d : null;
}

export function addDays(key, n) {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

/** The three cells a date leaves uncovered: month, day, weekday. */
export function targets(key) {
  const d = parseKey(key);
  const find = (label) => LABELS.indexOf(label);
  return [find(MONTHS[d.getMonth()]), find(String(d.getDate())), find(WEEKDAYS[(d.getDay() + 6) % 7])];
}

export function label(key) {
  const d = parseKey(key);
  return `${WEEKDAYS[(d.getDay() + 6) % 7]} ${d.getDate()} ${MONTHS[d.getMonth()].toLowerCase()}`;
}

// ---- State ---------------------------------------------------------------------
//
// { date, pieces: [{ rot, flip, at: null | [row, col] }], ms, hints, moves, solved }
// `at` is where the top-left of the piece's bounding box sits (it may be off the board).
// at = null: the piece is in the tray.

export function newPuzzle(date) {
  return {
    date,
    pieces: PIECES.map(() => ({ rot: 0, flip: false, at: null })),
    ms: 0,
    hints: 0,
    moves: 0,
    solved: false,
  };
}

const setPiece = (s, i, change) => ({
  ...s,
  pieces: s.pieces.map((p, k) => (k === i ? { ...p, ...change } : p)),
  moves: s.moves + 1,
});

/** Put piece i with its bounding box's top-left at (r, c). */
export const place = (s, i, r, c) => check(setPiece(s, i, { at: [r, c] }));
export const unplace = (s, i) => check(setPiece(s, i, { at: null }));

/** Turn piece i a quarter clockwise; on the board it turns around its middle. */
export function rotate(s, i) {
  const p = s.pieces[i];
  return reorient(s, i, (p.rot + 1) % 4, p.flip);
}

/** Mirror piece i left-right, in place. */
export function flip(s, i) {
  const p = s.pieces[i];
  // Mirroring after the rotation = flip the home shape and turn the other way.
  return reorient(s, i, (4 - p.rot) % 4, !p.flip);
}

function reorient(s, i, rot, fl) {
  const p = s.pieces[i];
  if (!p.at) return check(setPiece(s, i, { rot, flip: fl }));
  const a = size(shape(i, p.rot, p.flip));
  const b = size(shape(i, rot, fl));
  // Keep the middle where it was (trunc rounds both ways alike, so four turns come back).
  const r = p.at[0] + Math.trunc((a.h - b.h) / 2);
  const c = p.at[1] + Math.trunc((a.w - b.w) / 2);
  return check(setPiece(s, i, { rot, flip: fl, at: [r, c] }));
}

/** Board cells of piece i as [row, col] pairs (some maybe off the board), or null in the tray. */
export function cellsOf(s, i) {
  const p = s.pieces[i];
  if (!p.at) return null;
  return shape(i, p.rot, p.flip).map(([r, c]) => [r + p.at[0], c + p.at[1]]);
}

/**
 * Which cells are wrong, per piece: bad[i] = indexes into shape(i, ...) of cells that are
 * off the board or overlap another piece. covers[i] = indexes that cover one of the date's
 * cells (allowed while playing, but not in a solution).
 */
export function analyze(s) {
  const owners = new Map();
  const all = s.pieces.map((_, i) => cellsOf(s, i));
  all.forEach((cells, i) =>
    cells?.forEach(([r, c]) => {
      const k = `${r},${c}`;
      owners.set(k, (owners.get(k) ?? 0) + 1);
    }),
  );
  const tg = new Set(targets(s.date));
  const bad = [];
  const covers = [];
  all.forEach((cells, i) => {
    bad[i] = [];
    covers[i] = [];
    cells?.forEach(([r, c], j) => {
      if (!isCell(r, c) || owners.get(`${r},${c}`) > 1) bad[i].push(j);
      else if (tg.has(r * W + c)) covers[i].push(j);
    });
  });
  return { bad, covers };
}

/** Solved: every piece on the board, nothing off the board or overlapping, the date showing. */
export function isSolved(s) {
  if (s.pieces.some((p) => !p.at)) return false;
  const { bad, covers } = analyze(s);
  return bad.every((b) => !b.length) && covers.every((c) => !c.length);
}

function check(s) {
  return !s.solved && isSolved(s) ? { ...s, solved: true } : s;
}

export function isValidState(s) {
  return (
    !!s &&
    !!parseKey(s.date) &&
    Array.isArray(s.pieces) &&
    s.pieces.length === PIECES.length &&
    s.pieces.every(
      (p) =>
        p &&
        Number.isInteger(p.rot) && p.rot >= 0 && p.rot < 4 &&
        typeof p.flip === 'boolean' &&
        (p.at === null ||
          (Array.isArray(p.at) && p.at.length === 2 && p.at.every((n) => Number.isInteger(n) && Math.abs(n) < 50))),
    ) &&
    Number.isFinite(s.ms) && Number.isInteger(s.hints) && Number.isInteger(s.moves) &&
    typeof s.solved === 'boolean'
  );
}

// ---- Solver --------------------------------------------------------------------

/** Every distinct orientation of each piece: [{ rot, flip, cells }]. */
const ORIENTS = PIECES.map((_, i) => {
  const seen = new Set();
  const out = [];
  for (const fl of [false, true])
    for (let rot = 0; rot < 4; rot++) {
      const cells = shape(i, rot, fl);
      const key = JSON.stringify(cells);
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ rot, flip: fl, cells });
      }
    }
  return out;
});

/**
 * Find a solution for `date`, keeping the pieces listed in `keep` (indexes) where they
 * are in `s`. Returns the pieces array of a solved state, or null when there is none.
 * Fills the first empty cell each time; empty areas must stay a multiple of 5 cells.
 */
export function solve(date, s = null, keep = []) {
  const N = W * H;
  const full = LABELS.map((l) => l === null);
  for (const t of targets(date)) full[t] = true;
  const pieces = PIECES.map(() => null);
  for (const i of keep) {
    for (const [r, c] of cellsOf(s, i)) {
      if (!isCell(r, c) || full[r * W + c]) return null;
      full[r * W + c] = true;
    }
    pieces[i] = { ...s.pieces[i], at: [...s.pieces[i].at] };
  }

  const seen = new Int32Array(N);
  let stamp = 0;
  const stack = [];
  const areasOk = () => {
    stamp++;
    for (let i = 0; i < N; i++) {
      if (full[i] || seen[i] === stamp) continue;
      let n = 0;
      seen[i] = stamp;
      stack.push(i);
      while (stack.length) {
        const k = stack.pop();
        n++;
        const r = (k / W) | 0;
        const c = k % W;
        for (const [ok, j] of [[c > 0, k - 1], [c < W - 1, k + 1], [r > 0, k - W], [r < H - 1, k + W]]) {
          if (ok && !full[j] && seen[j] !== stamp) {
            seen[j] = stamp;
            stack.push(j);
          }
        }
      }
      if (n % 5) return false;
    }
    return true;
  };

  const rec = () => {
    const at = full.indexOf(false);
    if (at < 0) return true;
    const r0 = (at / W) | 0;
    const c0 = at % W;
    for (let i = 0; i < PIECES.length; i++) {
      if (pieces[i]) continue;
      for (const o of ORIENTS[i]) {
        const [ar, ac] = o.cells[0]; // the first cell (top row, leftmost) goes on `at`
        const ks = [];
        for (const [r, c] of o.cells) {
          const rr = r0 + r - ar;
          const cc = c0 + c - ac;
          if (rr < 0 || rr >= H || cc < 0 || cc >= W || full[rr * W + cc]) break;
          ks.push(rr * W + cc);
        }
        if (ks.length !== o.cells.length) continue;
        for (const k of ks) full[k] = true;
        pieces[i] = { rot: o.rot, flip: o.flip, at: [r0 - ar, c0 - ac] };
        if (areasOk() && rec()) return true;
        for (const k of ks) full[k] = false;
        pieces[i] = null;
      }
    }
    return false;
  };

  return areasOk() && rec() ? pieces : null;
}
