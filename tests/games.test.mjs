// Rules every game of the catalogue follows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAMES } from '../site/js/games.js';

const SITE = join(import.meta.dirname, '..', 'site');

for (const g of GAMES) {
  test(`${g.id}: has a back link and a help button explaining the game`, () => {
    const html = readFileSync(join(SITE, g.path, 'index.html'), 'utf8');
    const js = readFileSync(join(SITE, g.path, `${g.id}.js`), 'utf8');
    assert.match(html, /class="[^"]*\bback\b[^"]*" href="\.\.\/\.\.\/"/);
    assert.match(html, /<button[^>]*class="[^"]*\bhelp-btn\b/);
    assert.match(js, /startShell\(\{[\s\S]*\bhelp:/, 'startShell({ help: { title, html } })');
  });
}

test('every game has a #rrggbb menu colour', () => {
  for (const g of GAMES) assert.match(g.color ?? '', /^#[0-9a-fA-F]{6}$/, g.id);
});
