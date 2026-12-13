// Start a new game from templates/game. No dependencies.
//
//   node scripts/new-game.mjs <id> "<Title>" "<tagline>" [#accent]
//   npm run new-game -- formes "Formes" "Guidez les formes qui tombent pour remplir des lignes." "#2ec4b6"
//
// Creates site/games/<id>/ (index.html, <id>.js, <id>.css, logic.js, icon.svg) and
// tests/<id>.test.mjs, adds the game to site/js/games.js and its files to ASSETS in
// site/sw.js. The result is a working (placeholder) game: `npm test` passes. Then
// follow docs/new-game.md.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const [id, title, tagline, color = randomColor()] = process.argv.slice(2);

function fail(msg) {
  console.error(msg);
  process.exit(1);
}
function randomColor() {
  return `hsl(${Math.floor(Math.random() * 360)} 75% 62%)`;
}

if (!id || !title || !tagline)
  fail('usage: node scripts/new-game.mjs <id> "<Title>" "<tagline>" [#accent]');
if (!/^[a-z][a-z0-9-]*$/.test(id)) fail(`id "${id}": lowercase letters, digits and dashes only`);
const dir = join(ROOT, 'site', 'games', id);
if (existsSync(dir)) fail(`site/games/${id}/ already exists`);

// The menu tints the game's cards with a #rrggbb colour (the random fallback is not hex).
const menuColor = /^#[0-9a-f]{6}$/i.test(color) ? color : '#6d5cff';

const fill = (s) =>
  s
    .replaceAll('__ID__', id)
    .replaceAll('__TITLE__', title)
    .replaceAll('__TAGLINE__', tagline)
    .replaceAll('__COLOR__', color)
    .replaceAll('__INITIAL__', title[0].toUpperCase());

// 1. The game folder and its test.
const tpl = join(ROOT, 'templates', 'game');
mkdirSync(dir);
const files = [];
for (const name of readdirSync(tpl)) {
  const out = name.replace(/^GAME\./, `${id}.`);
  writeFileSync(join(dir, out), fill(readFileSync(join(tpl, name), 'utf8')));
  files.push(out);
}
const testFile = join(ROOT, 'tests', `${id}.test.mjs`);
writeFileSync(testFile, fill(readFileSync(join(ROOT, 'templates', 'game.test.mjs'), 'utf8')));

// 2. The catalogue.
const gamesJs = join(ROOT, 'site', 'js', 'games.js');
const q = (s) => `'${s.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
const entry = `  {
    id: ${q(id)},
    title: ${q(title)},
    tagline: ${q(tagline)},
    path: 'games/${id}/',
    icon: 'games/${id}/icon.svg',
    color: ${q(menuColor)},
  },
];`;
const games = readFileSync(gamesJs, 'utf8');
if (!/\n\];\s*$/.test(games)) fail('site/js/games.js: cannot find the end of GAMES');
writeFileSync(gamesJs, games.replace(/\n\];\s*$/, `\n${entry}\n`));

// 3. The service worker's precache list.
const swJs = join(ROOT, 'site', 'sw.js');
const sw = readFileSync(swJs, 'utf8');
const lines = [`games/${id}/`, ...files.sort().map((f) => `games/${id}/${f}`)]
  .map((a) => `  '${a}',`)
  .join('\n');
if (!/(const ASSETS = \[[\s\S]*?)\n\];/.test(sw)) fail('site/sw.js: cannot find ASSETS');
writeFileSync(swJs, sw.replace(/(const ASSETS = \[[\s\S]*?)\n\];/, `$1\n${lines}\n];`));

console.log(`Created ${title} (${id}):
  site/games/${id}/   ${files.join(', ')}
  tests/${id}.test.mjs
  + site/js/games.js entry, + site/sw.js ASSETS
Next: npm test, npm run serve, then replace the TEMPLATE parts (docs/new-game.md).`);
