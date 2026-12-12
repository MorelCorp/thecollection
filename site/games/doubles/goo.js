// Doubles: the "cell fusion" look of two tiles merging.
//
// While two equal tiles come together they are drawn as one soft body in an SVG
// layer above the board, instead of as two tile elements:
//   - apart (one square or more): two ordinary tiles;
//   - touching: both are squeezed into the space left, bulge a little sideways and
//     round off, so at the end the pair shares a single square, pinched in the
//     middle like a cell about to split, played backwards;
//   - a "goo" filter (blur, then a sharp alpha cut) grows the organic neck that
//     joins them as they get close;
//   - the colour moves from the tiles' colour to the merged tile's colour as they
//     squeeze, so the pair already has its final colour when it shares one square.
// The filter only applies to the merging pair, never to other tiles.

import { mix } from './colors.js';

const NS = 'http://www.w3.org/2000/svg';
const FILTER_ID = 'doubles-goo';

const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Geometry of the two halves of a merging pair, in board pixels.
 * @param {object} o
 * @param {'x'|'y'} o.axis   slide axis
 * @param {1|-1} o.sign      +1 for right/down, -1 for left/up
 * @param {number} o.pA      position along the axis, in squares, of the tile sliding in
 * @param {number} o.pB      same, for the tile ahead
 * @param {number} o.q       row (axis x) or column (axis y) of the pair
 * @param {{cell:number, step:number, gap:number}} o.m  tile size, tile+gap, gap (px)
 * @returns {{squeeze:number, lobes:Array<{x,y,w,h,r,cx,cy,scale}>}} lobes[0] = a, lobes[1] = b
 */
export function pairLobes({ axis, sign, pA, pB, q, m }) {
  const { cell, step, gap } = m;
  const d = Math.min(1, Math.abs(pA - pB)); // squares between their starts, capped
  const squeeze = 1 - d; // 0: apart or just touching, 1: sharing one square
  let a0, a1, b0, b1; // extents along the axis
  if (squeeze <= 0) {
    a0 = pA * step;
    a1 = a0 + cell;
    b0 = pB * step;
    b1 = b0 + cell;
  } else {
    // The pair fills from the far edge of b to the back edge of a; each half gets
    // half of it, minus a gap that closes as they meet.
    const span = cell + d * step;
    const w = (span - gap * d) / 2;
    if (sign > 0) {
      a0 = pA * step;
      a1 = a0 + w;
      b1 = pB * step + cell;
      b0 = b1 - w;
    } else {
      b0 = pB * step;
      b1 = b0 + w;
      a1 = pA * step + cell;
      a0 = a1 - w;
    }
  }
  const h = cell * (1 + 0.08 * squeeze); // squeezed cells bulge sideways a little
  const q0 = q * step - (h - cell) / 2;
  const lobe = (s0, s1) => {
    const w = s1 - s0;
    const r = lerp(cell * 0.12, (Math.min(w, h) / 2) * 0.92, squeeze); // rounder when squeezed
    const scale = Math.max(0.5, Math.min(1, w / cell)); // the number shrinks with its half
    return axis === 'x'
      ? { x: s0, y: q0, w, h, r, cx: s0 + w / 2, cy: q0 + h / 2, scale }
      : { x: q0, y: s0, w: h, h: w, r, cx: q0 + h / 2, cy: s0 + w / 2, scale };
  };
  return { squeeze, lobes: [lobe(a0, a1), lobe(b0, b1)] };
}

/** The SVG layer that draws merging pairs. */
export function createGoo(svg) {
  svg.innerHTML = `<defs>
    <filter id="${FILTER_ID}" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur"/>
      <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" result="goo"/>
      <feComposite in="SourceGraphic" in2="goo" operator="over"/>
    </filter>
  </defs>`;
  const blur = svg.querySelector('feGaussianBlur');
  const el = (name, attrs, parent) => {
    const n = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    parent?.append(n);
    return n;
  };

  return {
    /** Match the board's current size (call before drawing a move). */
    resize(size, cell) {
      svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
      blur.setAttribute('stdDeviation', (cell * 0.07).toFixed(2));
    },

    /**
     * Add a pair. `look` is the computed style of one of the two tiles' faces;
     * `to` is the merged tile's colours, {bg, fg}.
     * Returns { draw(lobes, squeeze), remove() }.
     */
    addPair(value, look, to) {
      const g = el('g', {}, svg);
      const body = el('g', { filter: `url(#${FILTER_ID})` }, g);
      const from = { bg: look.backgroundColor, fg: look.color };
      const rects = [0, 1].map(() => el('rect', { fill: from.bg }, body));
      const labels = [0, 1].map(() => {
        const t = el('text', {
          'text-anchor': 'middle',
          'dominant-baseline': 'central',
          fill: look.color,
          'font-size': look.fontSize,
          'font-weight': look.fontWeight,
          'letter-spacing': look.letterSpacing,
        }, g);
        t.textContent = value;
        return t;
      });
      return {
        draw(lobes, squeeze) {
          const bg = mix(from.bg, to.bg, squeeze);
          const fg = mix(from.fg, to.fg, squeeze);
          lobes.forEach((l, i) => {
            rects[i].setAttribute('fill', bg);
            labels[i].setAttribute('fill', fg);
            const r = rects[i];
            r.setAttribute('x', l.x);
            r.setAttribute('y', l.y);
            r.setAttribute('width', l.w);
            r.setAttribute('height', l.h);
            r.setAttribute('rx', l.r);
            labels[i].setAttribute('transform', `translate(${l.cx} ${l.cy}) scale(${l.scale})`);
          });
        },
        remove() {
          g.remove();
        },
      };
    },

    clear() {
      svg.querySelectorAll(':scope > g').forEach((g) => g.remove());
    },
  };
}
