// The Collection: a frame loop for real-time games (falling pieces, timers, animation).
//
//   const l = loop((dt) => { ...advance the game by dt ms, draw... }, { onHide });
//   l.start(); l.stop(); l.running
//
// dt is capped at 100 ms so a slow frame never jumps the game far ahead. When the page is
// hidden (app switched away, phone locked) the loop stops and onHide runs: pause the game
// there, save, and show a "Paused" overlay. It does not restart by itself.

export function loop(update, { onHide } = {}) {
  let raf = 0;
  let last = 0;
  let running = false;

  const tick = (now) => {
    if (!running) return;
    const dt = Math.min(100, now - last);
    last = now;
    update(dt);
    if (running) raf = requestAnimationFrame(tick);
  };

  const l = {
    start() {
      if (running) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
    },
    get running() {
      return running;
    },
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && running) {
      l.stop();
      onHide?.();
    }
  });
  return l;
}
