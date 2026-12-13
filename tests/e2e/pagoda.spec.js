// Pagode: tap two free equal tiles and they go; a blocked tile does not select; the layout sheet.
import { test, expect } from '@playwright/test';
import * as L from '../../site/games/pagoda/logic.js';

/** A free game of the "pagode" layout where two free tiles match (the first free pair). */
function seeded() {
  const g = L.newGame('pagode', L.rngFrom('e2e'));
  const layout = L.layoutById('pagode');
  const [a, b] = L.freePairs(layout, g.faces)[0];
  const blocked = g.faces.findIndex((_, i) => !L.isFree(layout, g.faces, i));
  return {
    data: { mode: 'free', daily: null, free: { game: g }, stats: { wins: {}, lastDaily: null, streak: 0, bestStreak: 0 } },
    a,
    b,
    blocked,
    total: g.faces.length,
  };
}

async function open(page, data) {
  await page.goto('./');
  await page.evaluate((data) => localStorage.setItem('tc:game:pagoda', JSON.stringify({ v: 1, data })), data);
  await page.goto('games/pagoda/');
}

test('a free pair is removed, a blocked tile does not select', async ({ page }) => {
  const s = seeded();
  await open(page, s.data);
  const tile = (i) => page.locator(`.tile[data-i="${i}"]`);
  await expect(page.locator('#tiles')).toHaveText(String(s.total));

  await tile(s.blocked).click();
  await expect(page.locator('.tile.sel')).toHaveCount(0);

  await tile(s.a).click();
  await expect(tile(s.a)).toHaveClass(/sel/);
  await tile(s.b).click();
  await expect(tile(s.a)).toBeHidden();
  await expect(tile(s.b)).toBeHidden();
  await expect(page.locator('#tiles')).toHaveText(String(s.total - 2));

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tc:game:pagoda')).data.free.game);
  expect(saved.faces.filter((f) => f < 0)).toHaveLength(2);
});

test('the daily and the layout sheet', async ({ page }) => {
  await open(page, seeded().data);
  await page.locator('#new').click();
  await expect(page.locator('#layouts')).toBeVisible();
  await expect(page.locator('#layout-list .btn')).toHaveCount(4); // phone layouts only
  await page.locator('#layout-list .btn', { hasText: 'Pont' }).click();
  await expect(page.locator('#tiles')).toHaveText(String(L.layoutById('pont').positions.length));

  await page.locator('#mode-daily').click();
  await expect(page.locator('#streak-box')).toBeVisible();
  await expect(page.locator('#new')).toBeHidden();
  const day = await page.evaluate(() => JSON.parse(localStorage.getItem('tc:game:pagoda')).data.daily.day);
  expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

test('Classiques changes the tile faces and survives a reload', async ({ page }) => {
  await open(page, seeded().data);
  const first = page.locator('.tile:not([hidden])').first();
  const before = await first.innerHTML();
  await page.locator('#new').click();
  await page.locator('#tile-seg [data-tiles="classic"]').click();
  await expect(page.locator('#tile-seg [data-tiles="classic"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#layouts [data-close]').click();
  expect(await first.innerHTML()).not.toBe(before);
  await page.reload();
  expect(await first.innerHTML()).not.toBe(before);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tc:game:pagoda')).data.tiles);
  expect(saved).toBe('classic');
});

test('Du jour: the Tuiles button opens the style choice only', async ({ page }) => {
  await open(page, { mode: 'daily', daily: null, free: null, stats: { wins: {}, lastDaily: null, streak: 0, bestStreak: 0 } });
  await expect(page.locator('#new')).toBeHidden();
  await page.locator('#tiles-btn').click();
  await expect(page.locator('#tile-seg')).toBeVisible();
  await expect(page.locator('#layout-list')).toBeHidden();
});
