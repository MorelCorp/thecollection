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
