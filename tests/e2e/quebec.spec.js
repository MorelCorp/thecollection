// Vieux-Québec: place a tile and pass the habitant (solo), reload; one turn against the computer.
import { test, expect } from '@playwright/test';

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tc:game:quebec')).data);

test('solo: tap a spot, validate, pass; saved and resumed', async ({ page }) => {
  await page.goto('games/quebec/');
  await page.locator('[data-act="solo"]').click();
  await expect(page.locator('#map .tile')).toHaveCount(1);
  const before = Number(await page.locator('#stack').textContent());
  await page.locator('.spot').first().click();
  await expect(page.locator('.draft')).toHaveCount(1);
  await page.locator('#ok').click();
  await expect(page.locator('#ok')).toHaveText('Passer');
  await page.locator('#ok').click();
  await expect(page.locator('#map .tile')).toHaveCount(2);
  expect(Number(await page.locator('#stack').textContent())).toBe(before - 1);
  expect((await saved(page)).game.placed).toHaveLength(2);
  await page.reload();
  await expect(page.locator('#map .tile')).toHaveCount(2);
});

test('against the computer: it plays a tile after ours', async ({ page }) => {
  await page.goto('games/quebec/');
  await page.locator('[data-act="cpu"]').click();
  await page.locator('.spot').first().click();
  await page.locator('#ok').click();
  await page.locator('#ok').click();
  await expect(page.locator('#map .tile')).toHaveCount(3, { timeout: 5000 });
  await expect(page.locator('#turn')).toHaveText('Votre tour', { timeout: 5000 });
  expect((await saved(page)).game.placed.length).toBeGreaterThanOrEqual(3);
});

test('tapping a placed tile shows how its features score; × closes it', async ({ page }) => {
  await page.goto('games/quebec/');
  await page.locator('[data-act="solo"]').click();
  await expect(page.locator('#info')).toBeHidden();
  await page.locator('#map .tile').first().click(); // la Citadelle: quartier, rue, two fields
  await expect(page.locator('#info')).toBeVisible();
  await expect(page.locator('#info .feat-title')).toHaveCount(4);
  await expect(page.locator('#info .feat-title').first()).toContainText('Quartier en cours');
  await expect(page.locator('#info')).toContainText('Rue en cours');
  await expect(page.locator('#l-info .hl')).toHaveCount(1);
  await page.locator('#info-close').click();
  await expect(page.locator('#info')).toBeHidden();
  // A tap anywhere on the card closes it too; then the spots work as before.
  await page.locator('#map .tile').first().click();
  await page.locator('#info-body').click();
  await expect(page.locator('#info')).toBeHidden();
  await page.locator('.spot').first().click();
  await expect(page.locator('#info')).toBeHidden();
  await expect(page.locator('.draft')).toHaveCount(1);
});

test('two-tile variant: tick it, swap tiles, lay the other one; the choice is remembered', async ({ page }) => {
  await page.goto('games/quebec/');
  await page.locator('#opt-two').check();
  await page.locator('[data-act="solo"]').click();
  await expect(page.locator('#spare')).toBeVisible();
  const g0 = (await saved(page)).game;
  expect(g0.twoTiles).toBe(true);
  expect(g0.spare[0]).toBeTruthy();
  await page.locator('#spare').click();
  const g1 = (await saved(page)).game;
  expect(g1.hand).toBe(g0.spare[0]);
  expect(g1.spare[0]).toBe(g0.hand);
  await page.locator('.spot').first().click();
  await page.locator('#ok').click();
  await page.locator('#ok').click(); // pass the habitant
  const g2 = (await saved(page)).game;
  expect(g2.placed[1].t).toBe(g0.spare[0]);
  expect(g2.spare[0]).toBe(g0.hand); // kept, and a new tile in hand
  expect((await saved(page)).twoTiles).toBe(true);
  page.once('dialog', (d) => d.accept());
  await page.locator('#new').click();
  await expect(page.locator('#overlay')).toBeVisible(); // a fresh start overlay: still ticked
  await expect(page.locator('#opt-two')).toBeChecked();
});

test('a version-1 save (before the variant) still loads', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    const L = await import('./games/quebec/logic.js');
    const { twoTiles, spare, ...g } = L.newGame('solo');
    localStorage.setItem('tc:game:quebec', JSON.stringify({ v: 1, data: { game: g, best: 12, stats: { played: 1, wins: 0, losses: 0 } } }));
  });
  await page.goto('games/quebec/');
  await expect(page.locator('#overlay')).toBeHidden(); // resumed, not a new game
  await expect(page.locator('#spare')).toBeHidden();
  const d = await saved(page);
  expect(d.twoTiles).toBe(false);
  expect(d.best).toBe(12);
  await expect(page.locator('#score1')).toHaveText('12');
});
