// The Collection: service worker.
//
// Serves the app from a cache named after VERSION, so it works offline and every
// file of one version is served together. To release a change: bump VERSION
// (and list any new file in ASSETS; tests/assets.test.mjs checks that).
// The new version downloads in the background; pages show an "Update" bar and
// switch when the player taps it.
//
// Saves live in localStorage, which this worker never touches: only the
// "tc-shell-*" caches are replaced on update.

const VERSION = '0.11.1';
const CACHE = `tc-shell-${VERSION}`;

const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/base.css',
  'css/game.css',
  'css/menu.css',
  'css/splash.css',
  'js/games.js',
  'js/help.js',
  'js/input.js',
  'js/loop.js',
  'js/menu.js',
  'js/shell.js',
  'js/splash.js',
  'js/store.js',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/icon.svg',
  'games/doubles/',
  'games/doubles/index.html',
  'games/doubles/colors.js',
  'games/doubles/doubles.css',
  'games/doubles/doubles.js',
  'games/doubles/goo.js',
  'games/doubles/icon.svg',
  'games/doubles/logic.js',
  'games/wordy/',
  'games/wordy/index.html',
  'games/wordy/icon.svg',
  'games/wordy/logic.js',
  'games/wordy/words.js',
  'games/wordy/words-fr.js',
  'games/wordy/wordy.css',
  'games/wordy/wordy.js',
  'games/shapes/',
  'games/shapes/icon.svg',
  'games/shapes/index.html',
  'games/shapes/logic.js',
  'games/shapes/shapes.css',
  'games/shapes/shapes.js',
  'games/trios/',
  'games/trios/icon.svg',
  'games/trios/index.html',
  'games/trios/logic.js',
  'games/trios/trios.css',
  'games/trios/trios.js',
  'games/tenfold/',
  'games/tenfold/icon.svg',
  'games/tenfold/index.html',
  'games/tenfold/logic.js',
  'games/tenfold/tenfold.css',
  'games/tenfold/tenfold.js',
  'games/calendula/',
  'games/calendula/calendula.css',
  'games/calendula/calendula.js',
  'games/calendula/icon.svg',
  'games/calendula/index.html',
  'games/calendula/logic.js',
  'games/pagoda/',
  'games/pagoda/faces.js',
  'games/pagoda/icon.svg',
  'games/pagoda/index.html',
  'games/pagoda/layouts.js',
  'games/pagoda/logic.js',
  'games/pagoda/pagoda.css',
  'games/pagoda/pagoda.js',
  'games/quebec/',
  'games/quebec/art.js',
  'games/quebec/icon.svg',
  'games/quebec/index.html',
  'games/quebec/logic.js',
  'games/quebec/quebec.css',
  'games/quebec/quebec.js',
  'games/dice/',
  'games/dice/dice.css',
  'games/dice/dice.js',
  'games/dice/icon.svg',
  'games/dice/index.html',
  'games/dice/logic.js',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' skips the HTTP cache so a new version never stores stale files.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(ASSETS.map((a) => new Request(a, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('tc-shell-') && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  event.respondWith(
    caches
      .open(CACHE)
      .then((c) => c.match(req, { ignoreSearch: true }))
      .then((hit) => hit || fetch(req)),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data?.type === 'GET_VERSION') event.ports[0]?.postMessage({ version: VERSION });
});
