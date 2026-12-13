// Pagode: the 36 tile faces, drawn in SVG (viewBox 60 × 80, a tile is 3:4). DOM-free:
// `faceSvg(kind)` returns a markup string. Four families of nine, told apart by the kind of
// symbol and not only by colour:
//   0-8   Nombres  big red numerals 1-9
//   9-17  Formes   blue shapes (ring, square, triangle, diamond, star, hexagon, heart, arrow, cross)
//   18-26 Points   green pips in domino patterns, 1-9
//   27-35 Ciel     gold: sun, moon, rainbow, cloud, lightning, snowflake, drop, leaf, flower

const FAMILIES = {
  nombres: { fill: '#c8312f', stroke: '#7d1414' },
  formes: { fill: '#2a62c9', stroke: '#112f6b' },
  points: { fill: '#1f9447', stroke: '#0d4f24' },
  ciel: { fill: '#f2a400', stroke: '#8a5200' },
};

const f1 = (n) => Math.round(n * 100) / 100;

/** Points of a regular star / polygon: alternating radii `rs`, first point straight up. */
function ring(cx, cy, rs, count, rotate = -90) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const r = rs[i % rs.length];
    const a = ((rotate + (360 / count) * i) * Math.PI) / 180;
    pts.push(`${f1(cx + r * Math.cos(a))},${f1(cy + r * Math.sin(a))}`);
  }
  return pts.join(' ');
}

const poly = (pts) => `<polygon points="${pts}"/>`;

// ---- Nombres ---------------------------------------------------------------

const numeral = (n) =>
  `<text x="30" y="58" text-anchor="middle" font-size="66" font-weight="900" stroke-width="1.5"
    font-family="'Arial Black', 'Helvetica Neue', Arial, sans-serif">${n}</text>`;

// ---- Formes ----------------------------------------------------------------

const SHAPES = [
  '<circle cx="30" cy="40" r="17" fill="none" stroke="#2a62c9" stroke-width="9"/>',
  '<rect x="11" y="21" width="38" height="38" rx="4"/>',
  poly('30,17 51,60 9,60'),
  poly('30,12 50,40 30,68 10,40'),
  poly(ring(30, 42, [24, 10], 10)),
  poly(ring(30, 40, [22], 6)),
  '<path d="M30 62C6 45 8 21 21 21c5 0 8 3 9 7 1-4 4-7 9-7 13 0 15 24-9 41z"/>',
  poly('30,12 54,38 40,38 40,66 20,66 20,38 6,38'),
  '<path d="M23 15h14v18h17v14H37v18H23V47H6V33h17z"/>',
];

// ---- Points ----------------------------------------------------------------

const L3 = [16, 30, 44]; // 3 columns
const R3 = [18, 40, 62]; // 3 rows
const PIPS = [
  [[30, 40]],
  [[18, 22], [42, 58]],
  [[16, 20], [30, 40], [44, 60]],
  [[18, 24], [42, 24], [18, 56], [42, 56]],
  [[18, 24], [42, 24], [30, 40], [18, 56], [42, 56]],
  [[18, 18], [42, 18], [18, 40], [42, 40], [18, 62], [42, 62]],
  [[16, 18], [44, 18], [14, 40], [30, 40], [46, 40], [16, 62], [44, 62]],
  [[18, 14], [42, 14], [18, 32], [42, 32], [18, 48], [42, 48], [18, 66], [42, 66]],
  R3.flatMap((y) => L3.map((x) => [x, y])),
];

function pips(n) {
  const list = PIPS[n - 1];
  const r = n === 1 ? 15 : n <= 6 ? 8.5 : 6.5;
  return list
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.25}" fill="#fff" stroke="none" opacity=".55"/>`)
    .join('');
}

// ---- Ciel ------------------------------------------------------------------

function sun() {
  let rays = '';
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    rays += `<line x1="${f1(30 + 17 * Math.cos(a))}" y1="${f1(40 + 17 * Math.sin(a))}" x2="${f1(30 + 25 * Math.cos(a))}" y2="${f1(40 + 25 * Math.sin(a))}" stroke-width="5" stroke-linecap="round"/>`;
  }
  return `${rays}<circle cx="30" cy="40" r="12"/>`;
}

function snowflake() {
  let s = '';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const p = (r, da = 0) => `${f1(30 + r * Math.cos(a + da))} ${f1(40 + r * Math.sin(a + da))}`;
    s += `<path d="M30 40L${p(25)}M${p(14)}L${p(22, 0.3)}M${p(14)}L${p(22, -0.3)}" fill="none" stroke-width="4" stroke-linecap="round"/>`;
  }
  return s;
}

const SKY = [
  sun,
  () => '<g transform="rotate(28 30 40)"><path d="M39 20A21 21 0 1 0 39 60A18 18 0 1 1 39 20z"/></g><polygon transform="translate(46 22) scale(.28)" points="0,-24 6,-8 24,-8 10,2 15,20 0,10 -15,20 -10,2 -24,-8 -6,-8"/>',
  () => [24, 17, 10].map((r) => `<path d="M${30 - r} 56A${r} ${r} 0 0 1 ${30 + r} 56" fill="none" stroke-width="5.5"/>`).join(''),
  () => '<g><circle cx="19" cy="46" r="11"/><circle cx="31" cy="37" r="14"/><circle cx="43" cy="46" r="10"/><rect x="12" y="44" width="38" height="13" rx="6"/></g>',
  () => poly('37,12 14,44 28,44 21,68 46,32 32,32'),
  snowflake,
  () => '<path d="M30 12C30 12 13 34 13 48a17 17 0 0 0 34 0C47 34 30 12 30 12z"/><path d="M22 50a9 9 0 0 0 7 8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>',
  () => '<path d="M12 64C8 32 28 14 50 16C54 42 38 64 12 64z"/><path d="M14 62L40 30" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>',
  () => {
    let p = '';
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      p += `<circle cx="${f1(30 + 14 * Math.cos(a))}" cy="${f1(40 + 14 * Math.sin(a))}" r="9"/>`;
    }
    return `${p}<circle cx="30" cy="40" r="7" fill="#8a5200" stroke="none"/>`;
  },
];

/** Family 0..3 and index 0..8 of a kind. */
export const KIND_FAMILY = (kind) => ['nombres', 'formes', 'points', 'ciel'][Math.floor(kind / 9)];

// ---- Classiques: traditional mahjong symbols, drawn by us ------------------------------

const CJK = `font-family="'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Noto Serif CJK SC','Microsoft YaHei',serif"`;
const INK = '#16213e';
const RED = '#c8201e';
const GREEN = '#17803a';
const BLUE = '#1f4fb0';

const glyph = (ch, x, y, size, color) =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="900" fill="${color}" stroke="${color}" stroke-width="1.4" ${CJK}>${ch}</text>`;

const NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const WINDS = ['東', '南', '西', '北'];

const classicCharacter = (i) => glyph(NUMS[i], 30, 34, 30, INK) + glyph('萬', 30, 70, 34, RED);

/** One circle pip: coloured ring, white gap, coloured centre. */
const cpip = (x, y, r, c) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x}" cy="${y}" r="${f1(r * 0.62)}" fill="#fff"/><circle cx="${x}" cy="${y}" r="${f1(r * 0.34)}" fill="${c}"/>`;

function classicCircle(n) {
  if (n === 1) {
    let petals = '';
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      petals += `<circle cx="${f1(30 + 17 * Math.cos(a))}" cy="${f1(40 + 17 * Math.sin(a))}" r="3" fill="${GREEN}"/>`;
    }
    return `<circle cx="30" cy="40" r="25" fill="${BLUE}"/><circle cx="30" cy="40" r="20" fill="#fff"/>${petals}<circle cx="30" cy="40" r="11" fill="${RED}"/><circle cx="30" cy="40" r="7" fill="#fff"/><circle cx="30" cy="40" r="3.6" fill="${BLUE}"/>`;
  }
  const r = n <= 6 ? 8.5 : 6.5;
  const cols = [BLUE, GREEN];
  return PIPS[n - 1]
    .map(([x, y], i) => cpip(x, y, r, x === 30 && y === 40 ? RED : cols[i % 2]))
    .join('');
}

/** A bamboo stick (vertical), with nodes. */
function stick(x, y, h, c) {
  const w = 8;
  const top = y - h / 2;
  const dark = c === RED ? '#7d1414' : '#0d4f24';
  const nodes = [0.33, 0.67].map((t) => `<line x1="${x - w / 2}" y1="${f1(top + h * t)}" x2="${x + w / 2}" y2="${f1(top + h * t)}" stroke="#fff" stroke-width="1.4"/>`).join('');
  return `<rect x="${x - w / 2}" y="${top}" width="${w}" height="${h}" rx="3.5" fill="${c}" stroke="${dark}" stroke-width="1.2"/>${nodes}`;
}

const BAMBOO = [
  [[30, 22], [30, 58]].map(([x, y], i) => [x, y, 30, i ? BLUE : GREEN]),
  [[30, 20, 28, GREEN], [20, 58, 28, GREEN], [40, 58, 28, GREEN]],
  [[20, 22], [40, 22], [20, 58], [40, 58]].map(([x, y], i) => [x, y, 30, i % 3 ? BLUE : GREEN]),
  [[20, 22], [40, 22], [20, 58], [40, 58]].map(([x, y]) => [x, y, 30, GREEN]).concat([[30, 40, 30, RED]]),
  [[14, 22], [30, 22], [46, 22], [14, 58], [30, 58], [46, 58]].map(([x, y]) => [x, y, 30, x === 30 ? BLUE : GREEN]),
  [[30, 17, 22, RED], [14, 44, 22, GREEN], [30, 44, 22, GREEN], [46, 44, 22, GREEN], [14, 67, 22, GREEN], [30, 67, 22, GREEN], [46, 67, 22, GREEN]],
  [12, 24, 36, 48].flatMap((x) => [22, 58].map((y) => [x, y, 30, x < 30 ? GREEN : BLUE])),
  [14, 30, 46].flatMap((x) => [15, 40, 65].map((y) => [x, y, 21, x === 30 ? RED : GREEN])),
];

function classicBamboo(n) {
  if (n === 1) {
    return `<path d="M44 44C52 50 50 62 40 64L22 64C26 58 34 56 44 44z" fill="${RED}"/><ellipse cx="28" cy="46" rx="17" ry="13" fill="${GREEN}"/><path d="M16 46C22 38 32 38 36 46C30 54 22 54 16 46z" fill="${BLUE}"/><circle cx="20" cy="30" r="8" fill="${GREEN}"/><path d="M13 29L5 32L13 34z" fill="#e8a200"/><circle cx="19" cy="28" r="1.8" fill="#fff"/><circle cx="19" cy="28" r=".8" fill="${INK}"/><path d="M26 58L24 70M32 58L34 70" stroke="#e8a200" stroke-width="2.4" stroke-linecap="round"/><path d="M14 72L44 72" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`;
  }
  return BAMBOO[n - 2].map(([x, y, h, c]) => stick(x, y, h, c)).join('');
}

function classicFlower() {
  let p = '';
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    p += `<circle cx="${f1(30 + 14 * Math.cos(a))}" cy="${f1(40 + 14 * Math.sin(a))}" r="11" fill="#f48fb1" stroke="#c2185b" stroke-width="1.6"/>`;
  }
  let st = '';
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    st += `<line x1="30" y1="40" x2="${f1(30 + 8 * Math.cos(a))}" y2="${f1(40 + 8 * Math.sin(a))}" stroke="#c2185b" stroke-width="1.6"/><circle cx="${f1(30 + 8 * Math.cos(a))}" cy="${f1(40 + 8 * Math.sin(a))}" r="1.8" fill="#c2185b"/>`;
  }
  return `${p}<circle cx="30" cy="40" r="4" fill="#ffd54f" stroke="#c2185b" stroke-width="1.2"/>${st}`;
}

function classicSeason() {
  let p = '';
  for (let i = 0; i < 16; i++) {
    p += `<ellipse cx="30" cy="22" rx="3.6" ry="11" fill="${i % 2 ? '#f9a825' : '#ef6c00'}" stroke="#8a3b00" stroke-width="1" transform="rotate(${i * 22.5} 30 40)"/>`;
  }
  return `${p}<circle cx="30" cy="40" r="7" fill="#ffd54f" stroke="#8a3b00" stroke-width="1.4"/>`;
}

const CLASSIC = (kind) => {
  const i = kind % 9;
  if (kind < 9) return classicCharacter(i);
  if (kind < 18) return classicCircle(i + 1);
  if (kind < 27) return classicBamboo(i + 1);
  if (kind < 31) return glyph(WINDS[kind - 27], 30, 60, 52, INK);
  if (kind === 31) return glyph('中', 30, 61, 54, RED);
  if (kind === 32) return glyph('發', 30, 60, 50, GREEN);
  if (kind === 33) return `<rect x="9" y="11" width="42" height="58" rx="4" fill="none" stroke="${BLUE}" stroke-width="4.5"/><rect x="16" y="18" width="28" height="44" rx="2" fill="none" stroke="${BLUE}" stroke-width="1.8"/>`;
  return kind === 34 ? classicFlower() : classicSeason();
};

export const TILE_SETS = ['collection', 'classic'];

/** The face of kind 0..35 as an `<svg>` string, in tile set `set` (unknown = 'collection'). */
export function faceSvg(kind, set = 'collection') {
  if (!Number.isInteger(kind) || kind < 0 || kind > 35) return '';
  if (set === 'classic') return `<svg viewBox="0 0 60 80" aria-hidden="true" focusable="false">${CLASSIC(kind)}</svg>`;
  const fam = KIND_FAMILY(kind);
  const i = kind % 9;
  const { fill, stroke } = FAMILIES[fam];
  const body = fam === 'nombres' ? numeral(i + 1) : fam === 'formes' ? SHAPES[i] : fam === 'points' ? pips(i + 1) : SKY[i]();
  return `<svg viewBox="0 0 60 80" aria-hidden="true" focusable="false"><g fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round">${body}</g></svg>`;
}
