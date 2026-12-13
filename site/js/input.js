// The Collection: touch and keyboard input shared by games.
//
//   gestures(el, { step, onTap, onStep, onSwipe, axisLock })
//     Finger (or mouse) gestures on `el`:
//       onTap({ x, y, target })  a short touch that did not move (x, y relative to el;
//                           target = the element under the finger)
//       onStep(dx, dy)      the finger crossed another `step()` pixels: dx or dy is +1 or -1.
//                           Use it to move a piece one cell per cell dragged.
//       onSwipe(dir)        a quick flick on release: 'left' | 'right' | 'up' | 'down'
//       axisLock (true)     once the drag picks horizontal or vertical, it only steps that way
//                           (back near the start, it can pick again)
//     Returns a function that removes the listeners.
//
//   keys({ ArrowLeft: fn, ' ': fn, ... })
//     Keyboard shortcuts (for desktop). Ignored while a sheet is open or with a modifier key.
//     Key repeat is on: holding an arrow keeps calling fn.

const TAP_MOVE = 10; // px a tap may wander
const TAP_MS = 350;
const FLICK_SPEED = 0.6; // px/ms over the last moments of the drag
const FLICK_MIN = 24; // px

export function gestures(el, { step = () => 40, onTap, onStep, onSwipe, axisLock = true } = {}) {
  let g = null; // the gesture in progress

  const down = (e) => {
    if (g || e.target.closest('button, a, dialog')) return;
    g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, sx: 0, sy: 0, axis: null, stepped: false,
      t0: performance.now(), trail: [{ x: e.clientX, y: e.clientY, t: performance.now() }] };
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone */
    }
  };

  const move = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const now = performance.now();
    g.trail.push({ x: e.clientX, y: e.clientY, t: now });
    while (g.trail.length > 2 && now - g.trail[0].t > 90) g.trail.shift();
    const dx = e.clientX - g.x0;
    const dy = e.clientY - g.y0;
    if (axisLock) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < TAP_MOVE) g.axis = null;
      else g.axis ??= Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    const s = step();
    const want = (d) => Math.trunc(d / s); // whole steps from the start
    if (!axisLock || g.axis === 'x') {
      while (g.sx !== want(dx)) {
        const d = Math.sign(want(dx) - g.sx);
        g.sx += d;
        g.stepped = true;
        onStep?.(d, 0);
      }
    }
    if (!axisLock || g.axis === 'y') {
      while (g.sy !== want(dy)) {
        const d = Math.sign(want(dy) - g.sy);
        g.sy += d;
        g.stepped = true;
        onStep?.(0, d);
      }
    }
    // Steps already taken on the other axis stay taken; count them from here on.
    if (axisLock && g.axis === 'x') g.y0 = e.clientY - g.sy * s;
    if (axisLock && g.axis === 'y') g.x0 = e.clientX - g.sx * s;
  };

  const up = (e, cancelled) => {
    if (!g || e.pointerId !== g.id) return;
    const done = g;
    g = null;
    if (cancelled) return;
    const now = performance.now();
    const moved = Math.hypot(e.clientX - done.trail[0].x, e.clientY - done.trail[0].y);
    const total = Math.hypot(e.clientX - done.x0, e.clientY - done.y0);
    if (!done.stepped && total < TAP_MOVE && now - done.t0 < TAP_MS) {
      const r = el.getBoundingClientRect();
      onTap?.({ x: e.clientX - r.left, y: e.clientY - r.top, target: document.elementFromPoint(e.clientX, e.clientY) });
      return;
    }
    const first = done.trail[0];
    const dt = Math.max(1, now - first.t);
    const vx = (e.clientX - first.x) / dt;
    const vy = (e.clientY - first.y) / dt;
    if (moved >= FLICK_MIN && Math.max(Math.abs(vx), Math.abs(vy)) >= FLICK_SPEED) {
      onSwipe?.(Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : vy > 0 ? 'down' : 'up');
    }
  };

  const onUp = (e) => up(e, false);
  const onCancel = (e) => up(e, true);
  // iOS: no rubber-band scroll or pull-to-refresh while playing.
  const noScroll = (e) => e.preventDefault();
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onCancel);
  document.addEventListener('touchmove', noScroll, { passive: false });
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', onUp);
    el.removeEventListener('pointercancel', onCancel);
    document.removeEventListener('touchmove', noScroll);
  };
}

export function keys(map) {
  const handler = (e) => {
    const fn = map[e.key];
    if (!fn || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    fn(e);
  };
  addEventListener('keydown', handler);
  return () => removeEventListener('keydown', handler);
}

/**
 * Hold-to-repeat for an on-screen button: fn runs at once, then again every `every` ms
 * after `delay` while the finger stays down.
 */
export function holdRepeat(button, fn, { delay = 170, every = 60 } = {}) {
  let timer = null;
  const stop = () => {
    clearTimeout(timer);
    timer = null;
  };
  button.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    stop();
    fn();
    const again = () => {
      fn();
      timer = setTimeout(again, every);
    };
    timer = setTimeout(again, delay);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(ev, stop);
  button.addEventListener('click', (e) => e.preventDefault()); // keyboard "click" is not a hold
}
