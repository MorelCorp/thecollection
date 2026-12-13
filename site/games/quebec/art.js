// Vieux-Québec: tile art. Every tile is drawn from its feature data (logic.js), not by hand:
// one <symbol> per tile type (rotation 0), rendered once into a hidden <svg>, then <use>d with
// a rotate transform. The church and the fleur-de-lys shield are NOT in the symbols: they are
// separate upright pieces placed on top, so they never end up upside down on a turned tile.
// Pure strings and numbers: no DOM, so tests can run it.

import { TILES, TILE_IDS, rotateTile } from './logic.js';

const SIDE_IDX = { N: 0, E: 1, S: 2, W: 3 };
const EDGE = { N: [50, 0], E: [100, 50], S: [50, 100], W: [0, 50] };
const INNER = { N: [50, 18], E: [82, 50], S: [50, 82], W: [18, 50] };
// Where a half-edge's habitant spot sits (pulled well inside the tile).
const HALF = { Nw: [35, 19], Ne: [65, 19], En: [81, 35], Es: [81, 65], Se: [65, 81], Sw: [35, 81], Ws: [19, 65], Wn: [19, 35] };

const COL = {
  grass: '#78ae60', stone: '#e0d6bf', wall: '#6f6552', merlon: '#cbc1a8',
  road: '#bcc0c8', roadDk: '#565b64', copper: '#4f9c86', red: '#b4503f', gold: '#f2c14e', blue: '#274a8f',
};

/** Rotate a point of the tile k quarter turns clockwise about its centre. */
export function rotPt([x, y], k) {
  let dx = x - 50;
  let dy = y - 50;
  for (let i = 0; i < ((k % 4) + 4) % 4; i++) [dx, dy] = [-dy, dx];
  return [50 + dx, 50 + dy];
}

/**
 * A quartier's shape from the sides it leaves through: { fill, borders [path d], rot, shield [x,y] }.
 * Drawn in a canonical pose, then turned `rot` quarter turns.
 */
export function cityShape(slots) {
  const idx = slots.map((s) => SIDE_IDX[s]).sort((a, b) => a - b);
  const n = idx.length;
  if (n === 1) {
    return { fill: 'M0,0H100V14Q50,38 0,14Z', borders: ['M0,14Q50,38 100,14'], rot: idx[0], shield: [50, 12] };
  }
  if (n === 2) {
    if (idx[1] - idx[0] === 2) {
      const e = idx[0] === 1; // E–W is canonical, N–S is turned once
      return {
        fill: 'M0,10Q50,34 100,10V90Q50,66 0,90Z',
        borders: ['M0,10Q50,34 100,10', 'M0,90Q50,66 100,90'],
        rot: e ? 0 : 1,
        shield: [50, 50],
      };
    }
    const a = idx.find((i) => idx.includes((i + 1) % 4));
    return { fill: 'M0,0H100Q52,52 0,100Z', borders: ['M100,0Q52,52 0,100'], rot: (a + 1) % 4, shield: [30, 30] };
  }
  if (n === 3) {
    const missing = [0, 1, 2, 3].find((i) => !idx.includes(i));
    return { fill: 'M0,0H100V100Q50,34 0,100Z', borders: ['M100,100Q50,34 0,100'], rot: (missing - 2 + 4) % 4, shield: [50, 30] };
  }
  return { fill: 'M0,0H100V100H0Z', borders: [], rot: 0, shield: [50, 50] };
}

const turn = (rot) => (rot ? ` transform="rotate(${rot * 90} 50 50)"` : '');

function houses(seed) {
  let out = '';
  for (let j = 0; j < 6; j++) {
    for (let i = 0; i < 6; i++) {
      const x = 8 + i * 17 + (j % 2) * 8;
      const y = 8 + j * 17;
      const c = (i * 5 + j * 3 + seed) % 5;
      const col = c < 2 ? COL.copper : c < 4 ? COL.red : '#8fb3a6';
      out += `<g transform="translate(${x} ${y})"><rect x="-6" y="-4.5" width="12" height="9" rx="1" fill="${col}"/>` +
        '<rect x="-6" y="-4.5" width="6" height="9" rx="1" fill="#000" opacity=".2"/></g>';
    }
  }
  return out;
}

function roadD(slots, end) {
  const pts = slots.map((s) => EDGE[s]);
  const lerp = ([x, y], t) => [50 + (x - 50) * (1 - t), 50 + (y - 50) * (1 - t)];
  if (pts.length === 1) {
    const [x, y] = lerp(pts[0], 1 - end);
    return `M${pts[0][0]},${pts[0][1]}L${x},${y}`;
  }
  const [a, b] = pts;
  if (Math.abs(SIDE_IDX[slots[0]] - SIDE_IDX[slots[1]]) === 2) return `M${a[0]},${a[1]}L${b[0]},${b[1]}`;
  return `M${a[0]},${a[1]}Q50,50 ${b[0]},${b[1]}`;
}

/** The symbol of tile `type` at rotation 0 (grass, furrows, rues, plaza, quartiers). */
function symbol(type, id, fort) {
  const def = TILES[type];
  const feats = def.features;
  const roads = feats.filter((f) => f.type === 'road');
  const hasChurch = feats.some((f) => f.type === 'church');
  let s = `<symbol id="${id}" viewBox="0 0 100 100">` +
    `<rect width="100" height="100" fill="${COL.grass}"/><rect width="100" height="100" fill="url(#furrows)"/>`;
  const end = roads.length >= 3 ? 0 : hasChurch ? 0.4 : 0.2;
  for (const r of roads) {
    const d = roadD(r.slots, end);
    s += `<path d="${d}" fill="none" stroke="${COL.roadDk}" stroke-width="17" stroke-linecap="butt"/>` +
      `<path d="${d}" fill="none" stroke="${COL.road}" stroke-width="12.5" stroke-linecap="butt"/>` +
      `<path d="${d}" fill="none" stroke="#8d929b" stroke-width="10" stroke-dasharray="1.6 3.4" stroke-linecap="butt"/>`;
  }
  if (roads.length >= 3) {
    s += `<rect x="40" y="40" width="20" height="20" rx="4" fill="${COL.stone}" stroke="${COL.roadDk}" stroke-width="2"/>` +
      '<circle cx="50" cy="50" r="5" fill="#6fb4dc" stroke="#35708f" stroke-width="1.5"/>';
  }
  let ci = 0;
  feats.forEach((f, fi) => {
    if (f.type !== 'city') return;
    const sh = cityShape(f.slots);
    const cid = `${id}-c${fi}`;
    s += `<g${turn(sh.rot)}><clipPath id="${cid}"><path d="${sh.fill}"/></clipPath>` +
      `<path d="${sh.fill}" fill="${COL.stone}"/><g clip-path="url(#${cid})">${houses(type.charCodeAt(0) + ci * 3)}</g>`;
    for (const b of sh.borders) {
      s += `<path d="${b}" fill="none" stroke="${COL.wall}" stroke-width="9"/>` +
        `<path d="${b}" fill="none" stroke="${COL.merlon}" stroke-width="5.5" stroke-dasharray="7 5"/>`;
    }
    s += '</g>';
    ci++;
  });
  if (fort) {
    const pts = [];
    for (let i = 0; i < 16; i++) {
      const r = i % 2 ? 13 : 23;
      const a = (i * Math.PI) / 8 - Math.PI / 2;
      pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(17 + r * Math.sin(a)).toFixed(1)}`);
    }
    s += `<polygon points="${pts.join(' ')}" fill="#cfc4aa" stroke="${COL.wall}" stroke-width="3.5" stroke-linejoin="round"/>` +
      '<circle cx="50" cy="17" r="8" fill="#a99f86" stroke="#6f6552" stroke-width="1.5"/>' +
      '<rect x="46" y="13" width="8" height="8" fill="#4f9c86"/><path d="M50,5V13" stroke="#6f6552" stroke-width="1.5"/>' +
      '<path d="M50,5L57,7.5L50,10Z" fill="#c9423a"/>';
  }
  return s + '</symbol>';
}

const SHIELD = `<g id="shield"><path d="M-10,-11H10V2Q10,11 0,15Q-10,11 -10,2Z" fill="${COL.blue}" stroke="${COL.gold}" stroke-width="1.8"/>` +
  `<g fill="${COL.gold}" transform="translate(0 0.5) scale(.9)"><path d="M0,-9C3.4,-5 3.4,-1 0,3C-3.4,-1 -3.4,-5 0,-9Z"/>` +
  '<path d="M-1,1.5C-3,-5 -10,-4 -8,0.5C-6.5,3.5 -3.5,3 -1.5,2Z"/><path d="M1,1.5C3,-5 10,-4 8,0.5C6.5,3.5 3.5,3 1.5,2Z"/>' +
  '<rect x="-4.5" y="3.5" width="9" height="2" rx=".8"/><path d="M-2,6.5L0,11L2,6.5Z"/></g></g>';

const CHURCH = '<symbol id="church" viewBox="0 0 100 100" overflow="visible">' +
  '<ellipse cx="50" cy="56" rx="31" ry="25" fill="#8fbb78" opacity=".55"/>' +
  `<rect x="33" y="50" width="34" height="19" fill="#eee4cb" stroke="${COL.wall}" stroke-width="1.6"/>` +
  `<path d="M30,51L50,38L70,51Z" fill="${COL.red}" stroke="#7b2f26" stroke-width="1.6" stroke-linejoin="round"/>` +
  `<rect x="44" y="30" width="12" height="22" fill="#eee4cb" stroke="${COL.wall}" stroke-width="1.6"/>` +
  '<path d="M42,31L50,10L58,31Z" fill="#d5dce6" stroke="#7a8696" stroke-width="1.6" stroke-linejoin="round"/>' +
  '<path d="M50,3V11M47,6H53" stroke="#7a8696" stroke-width="1.6"/>' +
  '<rect x="47" y="58" width="6" height="11" rx="3" fill="#6b4f3a"/></symbol>';

const FIG = (fill) => `<g fill="${fill}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round">` +
  '<path d="M-6.5,9Q-7,-1 0,-3Q7,-1 6.5,9Z"/><circle cx="0" cy="-7.5" r="4.6"/></g>';

/** Everything the page puts in its hidden <svg><defs>: furrows, tile symbols, church, shield, figures. */
export function defsMarkup() {
  let s = '<defs><pattern id="furrows" width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(17)">' +
    '<path d="M0,5.5H11" stroke="#1f4a1a" stroke-opacity=".13" stroke-width="1.5"/></pattern>';
  for (const t of TILE_IDS) s += symbol(t, `t-${t}`, false);
  s += symbol('D', 't-start', true);
  s += `${SHIELD}${CHURCH}`;
  s += `<g id="hab-0">${FIG('#3f7cff')}</g><g id="hab-1">${FIG('#e0483f')}</g></defs>`;
  return s;
}

/** Habitant spot of each feature of tile `type` turned `rot`, in the tile's 0–100 frame. */
export function anchors(type, rot) {
  const t = rotateTile(type, rot);
  const hasChurch = t.features.some((f) => f.type === 'church');
  const avg = (pts) => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  const out = t.features.map((f) => {
    let p;
    if (f.type === 'church') p = [50, 54];
    else if (f.type === 'city') p = avg(f.slots.map((n) => INNER[n]));
    else if (f.type === 'road') {
      if (f.slots.length === 2) {
        const [a, b] = f.slots.map((n) => EDGE[n]);
        const opp = Math.abs(SIDE_IDX[f.slots[0]] - SIDE_IDX[f.slots[1]]) === 2;
        p = opp ? [50, 50] : [0.25 * a[0] + 25 + 0.25 * b[0], 0.25 * a[1] + 25 + 0.25 * b[1]];
      } else {
        const e = EDGE[f.slots[0]];
        const k = hasChurch ? 0.7 : 0.62;
        p = [50 + (e[0] - 50) * k, 50 + (e[1] - 50) * k];
      }
    } else {
      const halves = f.slots.map((h) => HALF[h]);
      p = hasChurch ? [78, 78] : avg(halves);
      // A field split in two strips (e.g. between a city and a road): sit on one strip, not
      // in the middle where the road is.
      if (!hasChurch) {
        const dist = (h) => Math.hypot(h[0] - p[0], h[1] - p[1]);
        const near = halves.reduce((m, h) => (dist(h) < dist(m) ? h : m));
        if (dist(near) > 25 && f.slots.length <= 2) p = near;
      }
    }
    return { type: f.type, x: p[0], y: p[1] };
  });
  return spread(out);
}

/** Push spots that would overlap apart (fields give way; roads and cities barely move). */
function spread(pts) {
  const MIN = 30;
  const give = (p) => (p.type === 'field' ? 1 : 0.15);
  for (let it = 0; it < 30; it++) {
    let moved = false;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i];
      const b = pts[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d >= MIN) continue;
      if (d < 0.01) { dx = 1; dy = 0.5; d = Math.hypot(dx, dy); }
      const push = MIN - d;
      const ga = give(a);
      const gb = give(b);
      const ka = (push * ga) / (ga + gb);
      const kb = (push * gb) / (ga + gb);
      a.x -= (dx / d) * ka; a.y -= (dy / d) * ka;
      b.x += (dx / d) * kb; b.y += (dy / d) * kb;
      for (const p of [a, b]) {
        p.x = Math.min(86, Math.max(14, p.x));
        p.y = Math.min(86, Math.max(16, p.y));
      }
      moved = true;
    }
    if (!moved) break;
  }
  return pts;
}

/** Where each ★ shield of tile `type` turned `rot` sits (upright), in the tile's 0–100 frame. */
export function shields(type, rot) {
  const out = [];
  for (const f of rotateTile(type, rot).features) {
    if (f.type !== 'city' || !f.shield) continue;
    const sh = cityShape(f.slots);
    const [x, y] = rotPt(sh.shield, sh.rot);
    out.push({ x, y });
  }
  return out;
}

/** <g> markup of a tile at grid cell (cx, cy): art, church, shields. `start` = la Citadelle. */
export function tileMarkup(type, rot, cx, cy, { start = false, extra = '' } = {}) {
  let s = `<g transform="translate(${cx * 100} ${cy * 100})" ${extra}>` +
    `<use href="#t-${start ? 'start' : type}" width="100" height="100"${turn(rot)}/>`;
  s += '<rect width="100" height="100" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="1"/>';
  if (TILES[type].features.some((f) => f.type === 'church')) s += '<use href="#church" width="100" height="100"/>';
  for (const p of shields(type, rot)) s += `<use href="#shield" transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})"/>`;
  return s + '</g>';
}
