// La Collection: menu page. Big icons for the 3 most played games, then all games.

import { GAMES } from './games.js';
import { meta, rankGames, exportAll, importAll } from './store.js';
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

function render() {
  const stats = meta.all();
  const ranked = rankGames(GAMES, stats);
  const anyPlayed = ranked.some((g) => stats[g.id]?.plays > 0);

  $('#top-title').textContent = anyPlayed ? 'Les plus joués' : 'Pour commencer';
  $('#top').innerHTML = ranked
    .slice(0, 3)
    .map((g) => {
      const plays = stats[g.id]?.plays ?? 0;
      return `<a class="top-game" href="${g.path}">
        <img src="${g.icon}" alt="" />
        <span class="name">${esc(g.title)}</span>
        <span class="plays">${playsLabel(plays)}</span>
      </a>`;
    })
    .join('');

  $('#all').innerHTML = GAMES.map((g) => {
    const s = meta.stats(g.id);
    const extra = [playsLabel(s.plays), timeLabel(s.timeMs)].filter(Boolean).join(' · ');
    return `<li><a class="game-row" href="${g.path}">
      <img src="${g.icon}" alt="" />
      <span class="text">
        <span class="name">${esc(g.title)}</span>
        <span class="tagline">${esc(g.tagline)}</span>
        <span class="stats">${extra}</span>
      </span>
      <span class="chevron" aria-hidden="true">›</span>
    </a></li>`;
  }).join('');
}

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
