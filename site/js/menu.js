// La Collection: menu page. Big icons for the 3 most played games, then all games.

import { GAMES } from './games.js';
import { meta, prefs, rankGames, exportAll, importAll } from './store.js';
import { startShell, appVersion } from './shell.js';

const $ = (sel) => document.querySelector(sel);

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function playsLabel(n) {
  return n === 0 ? 'Nouveau' : n === 1 ? '1 partie' : `${n} parties`;
}

function timeLabel(ms) {
  const min = Math.round(ms / 60000);
  if (min < 1) return '';
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

const STAR = 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z';

function render() {
  const stats = meta.all();
  const ranked = rankGames(GAMES, stats);
  const anyPlayed = ranked.some((g) => stats[g.id]?.plays > 0);
  // Favourites in the order they were added; ids of removed games are ignored.
  const favIds = prefs.favorites();
  const favs = [...new Set(favIds)].map((id) => GAMES.find((g) => g.id === id)).filter(Boolean);

  $('#bars').innerHTML = GAMES.map((g) => `<i style="--c:${g.color}"></i>`).join('');
  $('#count').textContent = `${GAMES.length} jeux`;

  const title = $('#top-title');
  if (favs.length) {
    title.innerHTML = `<svg class="fav-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg><span>Favoris</span>`;
  } else {
    title.textContent = anyPlayed ? 'Les plus joués' : 'Pour commencer';
  }
  $('#top').innerHTML = (favs.length ? favs : ranked.slice(0, 3))
    .map((g) => {
      const plays = stats[g.id]?.plays ?? 0;
      return `<a class="top-game" href="${g.path}" style="--c:${g.color}">
        <span class="tile"><img src="${g.icon}" alt="" /></span>
        <span class="name">${esc(g.title)}</span>
        <span class="plays">${playsLabel(plays)}</span>
      </a>`;
    })
    .join('');

  $('#all').innerHTML = GAMES.map((g) => {
    const s = meta.stats(g.id);
    const extra = [playsLabel(s.plays), timeLabel(s.timeMs)].filter(Boolean).join(' · ');
    const on = favIds.includes(g.id);
    const label = on ? `Retirer ${g.title} des favoris` : `Ajouter ${g.title} aux favoris`;
    return `<li class="game-card" style="--c:${g.color}">
      <a class="game-row" href="${g.path}">
        <span class="tile"><img src="${g.icon}" alt="" /></span>
        <span class="text">
          <span class="name">${esc(g.title)}</span>
          <span class="tagline">${esc(g.tagline)}</span>
          <span class="stats"><i class="dot"></i>${extra}</span>
        </span>
      </a>
      <button type="button" class="star${on ? ' on' : ''}" data-id="${g.id}" aria-pressed="${on}" aria-label="${esc(label)}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg>
      </button>
    </li>`;
  }).join('');
}

$('#all').addEventListener('click', (e) => {
  const btn = e.target.closest('button.star');
  if (!btn) return;
  prefs.toggleFavorite(btn.dataset.id);
  render();
  // The list was rebuilt: give the focus back to the same star.
  $(`#all button.star[data-id="${btn.dataset.id}"]`)?.focus({ preventScroll: true });
});

async function exportBackup() {
  const json = JSON.stringify(exportAll(), null, 2);
  const name = `la-collection-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([json], name, { type: 'application/json' });
  // On iPhone the share sheet lets the player save the file to Files or send it.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Sauvegarde de La Collection' });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function importBackup(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!confirm('Remplacer les parties de cet appareil par cette sauvegarde?')) return;
    const n = importAll(data);
    alert(n === 1 ? '1 élément restauré.' : `${n} éléments restaurés.`);
    render();
  } catch (err) {
    alert(err instanceof SyntaxError ? 'Ce fichier est illisible.' : err.message || 'Ce fichier est illisible.');
  }
}

render();
// Coming back from a game (including from the back/forward cache): refresh stats.
addEventListener('pageshow', (e) => e.persisted && render());

$('#export').addEventListener('click', exportBackup);
$('#import').addEventListener('change', importBackup);

startShell();
appVersion().then((v) => v && ($('#version').textContent = `Version ${v}`));
