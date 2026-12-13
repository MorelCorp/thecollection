// Launch splash: see css/splash.css. The inline script in index.html decides whether it is
// shown (html.splash-on, once per session). Any tap or key dismisses it; otherwise it leaves
// by itself after ~1 s. It never touches the menu, which renders underneath at once.

import { GAMES } from './games.js';

const root = document.getElementById('splash');
const SHOW_MS = 1000;
const FADE_MS = 180;

if (root && document.documentElement.classList.contains('splash-on')) start(root);
else root?.remove();

function start(el) {
  const timers = new Set();
  const anims = new Set();
  let done = false;
  let swallowClick = false;

  el.querySelector('.sub').textContent = `${GAMES.length}-en-1`;

  // ---- dismiss ----
  function dismiss(swallow) {
    if (done) return;
    done = true;
    swallowClick = swallow;
    for (const t of timers) clearTimeout(t);
    timers.clear();
    el.classList.add('out'); // pointer-events: none, fades out
    setTimeout(() => {
      for (const a of anims) a.cancel();
      el.remove();
    }, FADE_MS);
    setTimeout(() => (swallowClick = false), 700);
  }
  const onDown = (e) => {
    if (done) {
      swallowClick = false; // a new tap: let its click through
      return;
    }
    e.preventDefault();
    dismiss(true);
  };
  const onKey = () => dismiss(false);
  const onClick = (e) => {
    if (!swallowClick) return;
    swallowClick = false;
    e.preventDefault();
    e.stopPropagation();
  };
  addEventListener('pointerdown', onDown, true);
  addEventListener('keydown', onKey, true);
  addEventListener('click', onClick, true);
  timers.add(setTimeout(() => dismiss(false), SHOW_MS));

  // ---- grid ----
  const W = innerWidth;
  const H = innerHeight;
  const target = Math.max(56, Math.min(W * 0.18, H * 0.14, 140));
  const cols = Math.max(3, Math.round(W / target));
  const cell = W / cols;
  const rows = Math.max(2, Math.floor(H / cell));
  const off = (H - rows * cell) / 2;
  el.style.setProperty('--cell', `${cell}px`);
  el.style.setProperty('--off', `${off}px`);

  // ---- tiles ----
  const taken = new Set();
  const key = (x, y) => `${x},${y}`;
  const grid = el.querySelector('.grid');
  const DIRS = [
    { dx: 1, dy: 0, origin: '100% 100%', turn: 90 },
    { dx: -1, dy: 0, origin: '0 100%', turn: -90 },
    { dx: 0, dy: -1, origin: '0 0', turn: -90 },
    { dx: 0, dy: 1, origin: '0 100%', turn: 90 },
  ];

  for (const g of GAMES) {
    let x, y;
    if (taken.size >= cols * rows) break;
    do {
      x = Math.floor(Math.random() * cols);
      y = Math.floor(Math.random() * rows);
    } while (taken.has(key(x, y)));
    taken.add(key(x, y));

    const tile = document.createElement('div');
    tile.className = 'tile';
    const img = document.createElement('img');
    img.src = g.icon;
    img.alt = '';
    img.draggable = false;
    tile.append(img);
    grid.append(tile);

    let rot = 0;
    const place = () => {
      tile.style.transform = `translate(${x * cell}px, ${off + y * cell}px)`;
      img.style.transform = `rotate(${rot}deg)`;
    };
    place();

    const roll = () => {
      if (done) return;
      const opts = DIRS.filter((d) => {
        const nx = x + d.dx;
        const ny = y + d.dy;
        return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !taken.has(key(nx, ny));
      });
      if (opts.length) {
        const d = opts[Math.floor(Math.random() * opts.length)];
        const nx = x + d.dx;
        const ny = y + d.dy;
        taken.add(key(nx, ny)); // reserve the target; keep the old cell until landed
        const base = `translate(${x * cell}px, ${off + y * cell}px)`;
        tile.style.transformOrigin = d.origin;
        const a = tile.animate(
          [
            { transform: `${base} rotate(0deg)` },
            { transform: `${base} rotate(${d.turn}deg)` },
          ],
          { duration: 300, easing: 'cubic-bezier(.5,0,.4,1)' },
        );
        anims.add(a);
        a.onfinish = () => {
          anims.delete(a);
          taken.delete(key(x, y));
          x = nx;
          y = ny;
          rot += d.turn;
          tile.style.transformOrigin = '';
          place();
        };
      }
      timers.add(setTimeout(roll, 300 + Math.random() * 100));
    };
    timers.add(setTimeout(roll, Math.random() * 250));
  }
}
