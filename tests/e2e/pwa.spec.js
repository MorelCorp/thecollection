// Offline play and updates. Chromium only: Playwright cannot drive service
// workers in WebKit. The service worker code is standard and runs the same on iOS.
import { test, expect } from '@playwright/test';
import { GAMES } from '../../site/js/games.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

test.skip(({ browserName }) => browserName !== 'chromium', 'service workers: Chromium only');

const SW = join(import.meta.dirname, '..', '..', 'site', 'sw.js');

test('works offline once installed', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now controlled
  await expect(page.locator('#version')).toHaveText(/^Version /);
  await context.setOffline(true);
  await page.goto('games/doubles/');
  await expect(page.locator('.tile')).toHaveCount(2);
  await page.goto('games/wordy/');
  await expect(page.locator('.key')).toHaveCount(28);
  await page.goto('./');
  await expect(page.locator('.top-game')).toHaveCount(Math.min(3, GAMES.length));
});

test('an update keeps the saved game', async ({ page }) => {
  const original = readFileSync(SW, 'utf8');
  try {
    await page.goto('games/doubles/');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(400); // let the last move land
    const before = await page.evaluate(() => localStorage.getItem('tc:game:doubles'));

    // Release a new version.
    writeFileSync(SW, original.replace(/const VERSION = '[^']+'/, "const VERSION = '9.9.9-test'"));
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await page.locator('.update-bar button').click();
    await page.waitForEvent('load');
    await page.goto('./');
    await expect(page.locator('#version')).toHaveText('Version 9.9.9-test');
    const after = await page.evaluate(() => localStorage.getItem('tc:game:doubles'));
    expect(JSON.parse(after).data.game).toEqual(JSON.parse(before).data.game);
    const caches = await page.evaluate(() => self.caches.keys());
    expect(caches).toEqual(['tc-shell-9.9.9-test']);
  } finally {
    writeFileSync(SW, original);
  }
});
