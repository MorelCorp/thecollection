// Every file of the site must be precached by the service worker, or it will be
// missing offline. Fails when a file is added without listing it in ASSETS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const SITE = join(import.meta.dirname, '..', 'site');

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [relative(SITE, join(dir, e.name))],
  );
}

test('sw.js precaches exactly the files of the site', () => {
  const sw = readFileSync(join(SITE, 'sw.js'), 'utf8');
  const list = sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1];
  const assets = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const onDisk = files(SITE).filter((f) => f !== 'sw.js').sort();
  const listed = assets.filter((a) => !a.endsWith('/')).sort();
  assert.deepEqual(listed, onDisk);
  // Every game folder URL is listed too, since that is the URL the menu links to.
  for (const dir of new Set(onDisk.filter((f) => f.endsWith('/index.html')).map((f) => f.slice(0, -10))))
    assert.ok(assets.includes(dir), `missing '${dir}' in ASSETS`);
});
