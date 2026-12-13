// The Collection: app shell shared by the menu and every game page.
// Registers the service worker, offers updates, keeps storage persistent and
// tracks play counts and time played per game.

import { meta, requestPersistence } from './store.js';
import { setupHelp } from './help.js';

const ROOT = new URL('../', import.meta.url); // the site root

/**
 * Register the service worker and show an "update ready" bar when a new version
 * has been downloaded. Updating reloads the page; saves are in localStorage and
 * are not affected by the update (only the cached app files change).
 *
 * `help` ({ title, html }) explains the game behind the page's .help-btn (see help.js).
 *
 * Not registered on "localhost" so that edits show up immediately during
 * development; use 127.0.0.1 to test the offline/update behaviour locally.
 */
export function startShell({ beforeReload, help } = {}) {
  if (help) setupHelp(help);
  requestPersistence();
  if (!('serviceWorker' in navigator) || location.hostname === 'localhost') return;

  let updating = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updating) location.reload();
  });

  navigator.serviceWorker.register(new URL('sw.js', ROOT)).then((reg) => {
    const offer = (worker) => {
      showUpdateBar(() => {
        updating = true;
        beforeReload?.();
        worker.postMessage({ type: 'SKIP_WAITING' });
      });
    };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      });
    });
    // iOS keeps standalone apps alive for days: look for updates when they come back.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  });
}

function showUpdateBar(onUpdate) {
  if (document.querySelector('.update-bar')) return;
  const bar = document.createElement('div');
  bar.className = 'update-bar';
  bar.setAttribute('role', 'status');
  bar.innerHTML = `<span>Une nouvelle version est prête.</span>
    <button type="button" class="btn btn-small">Mettre à jour</button>`;
  bar.querySelector('button').addEventListener('click', onUpdate);
  document.body.append(bar);
}

/** Ask the running service worker which version of the app is cached. */
export async function appVersion() {
  const ctrl = navigator.serviceWorker?.controller;
  if (!ctrl) return null;
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => resolve(e.data?.version ?? null);
    ctrl.postMessage({ type: 'GET_VERSION' }, [ch.port2]);
    setTimeout(() => resolve(null), 1000);
  });
}

/** Count a play of this game and add up the time spent on its page. */
export function trackSession(gameId) {
  meta.recordPlay(gameId);
  let since = document.visibilityState === 'visible' ? Date.now() : null;
  const flush = () => {
    if (since != null) meta.addTime(gameId, Date.now() - since);
    since = null;
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
    else since = Date.now();
  });
  addEventListener('pagehide', flush);
}
