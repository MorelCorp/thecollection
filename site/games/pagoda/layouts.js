// Pagode: the layouts. DOM-free plain data, in half-tile units: a tile at [x, y, z]
// covers [x, x+2) × [y, y+2) on layer z. A released layout is frozen: changing one voids
// the games in progress (their faces are saved per position).

/** A grid of tiles: `cols` × `rows` starting at (x0, y0) on layer z, one tile apart. */
function rect(x0, y0, z, cols, rows) {
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push([x0 + 2 * c, y0 + 2 * r, z]);
  return out;
}

/** The same tiles in the same layer, from a list of [x, y] (z added). */
const at = (z, list) => list.map(([x, y]) => [x, y, z]);

const pagode = [
  ...rect(0, 0, 0, 8, 6),
  ...rect(2, 2, 1, 6, 4),
  ...rect(4, 4, 2, 4, 2),
  ...rect(6, 4, 3, 2, 2),
];

const pont = [
  ...rect(0, 0, 0, 8, 5),
  ...rect(0, 0, 1, 2, 4), // left pier
  ...rect(12, 0, 1, 2, 4), // right pier
  ...rect(4, 2, 1, 4, 2), // deck
  ...rect(0, 2, 2, 2, 2),
  ...rect(12, 2, 2, 2, 2),
];

// A butterfly seen from above: digits are stack heights (layers 0..h-1), one tile per cell.
const papillon = [
  '2 2 1 . . 1 2 2',
  '2 3 2 1 1 2 3 2',
  '1 2 2 2 2 2 2 1',
  '. 1 1 3 3 1 1 .',
  '. . 1 3 3 1 . .',
  '. 1 2 2 2 2 1 .',
  '. 1 2 2 2 2 1 .',
  '. . 1 . . 1 . .',
].flatMap((line, row) =>
  line.split(' ').flatMap((h, col) =>
    h === '.' ? [] : Array.from({ length: Number(h) }, (_, z) => [2 * col, 2 * row, z]),
  ),
);

// Four towers of 3 × 3 (stepped up to one tile) around a central street.
const tower = (x0, y0) => [
  ...rect(x0, y0, 0, 3, 3),
  ...rect(x0 + 1, y0 + 1, 1, 2, 2),
  ...at(2, [[x0 + 2, y0 + 2]]),
];
const tours = [
  ...tower(0, 0),
  ...tower(10, 0),
  ...tower(0, 10),
  ...tower(10, 10),
  ...rect(6, 2, 0, 2, 6),
  ...rect(6, 6, 1, 2, 2),
];

const grandePagode = [
  ...rect(0, 0, 0, 14, 6),
  ...rect(4, 2, 1, 10, 4),
  ...rect(8, 4, 2, 6, 2),
  ...rect(12, 4, 3, 2, 2),
];

const forteresse = (() => {
  const t = [];
  t.push(...rect(0, 0, 0, 15, 1), ...rect(0, 14, 0, 15, 1)); // walls, top and bottom
  t.push(...rect(0, 2, 0, 1, 6), ...rect(28, 2, 0, 1, 6)); // walls, sides
  t.push(...rect(10, 4, 0, 5, 4)); // keep
  t.push(...rect(0, 0, 1, 15, 1), ...rect(0, 14, 1, 15, 1));
  t.push(...rect(0, 2, 1, 1, 6), ...rect(28, 2, 1, 1, 6));
  t.push(...rect(12, 6, 1, 3, 2));
  t.push(...at(2, [[0, 0], [28, 0], [0, 14], [28, 14]]));
  t.push(...at(2, [[14, 6], [14, 8]]));
  return t;
})();

export const LAYOUTS = [
  { id: 'pagode', name: 'Pagode', big: false, positions: pagode },
  { id: 'pont', name: 'Pont', big: false, positions: pont },
  { id: 'papillon', name: 'Papillon', big: false, positions: papillon },
  { id: 'tours', name: 'Tours', big: false, positions: tours },
  { id: 'grande-pagode', name: 'Grande pagode', big: true, positions: grandePagode },
  { id: 'forteresse', name: 'Forteresse', big: true, positions: forteresse },
];
