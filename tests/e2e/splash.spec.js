// The launch splash: shows once per session, never locks the player, fills the screen.
import { test, expect } from '@playwright/test';
import { GAMES } from '../../site/js/games.js';

test('splash: text, one tile per game, fills the screen without scrolling', async ({ page }) => {
  await page.goto('./');
  const splash = page.locator('#splash');
  await expect(splash).toBeVisible();
  await expect(splash.locator('.sub')).toHaveText(`${GAMES.length}-en-1`);
  await expect(splash.locator('.tile')).toHaveCount(GAMES.length);
  const m = await page.evaluate(() => {
    const w = document.querySelector('#splash .words').getBoundingClientRect();
    const de = document.documentElement;
    return {
      vw: innerWidth, vh: innerHeight, top: w.top, bottom: w.bottom, left: w.left, right: w.right,
      scrollW: de.scrollWidth, scrollH: de.scrollHeight,
    };
  });
  expect(m.top).toBeGreaterThanOrEqual(0);
  expect(m.bottom).toBeLessThanOrEqual(m.vh);
  expect(m.left).toBeGreaterThanOrEqual(0);
  expect(m.right).toBeLessThanOrEqual(m.vw);
  expect(m.scrollW).toBeLessThanOrEqual(m.vw + 1);
  expect((m.bottom - m.top) / m.vh, 'text block fills the height').toBeGreaterThanOrEqual(0.6);
});

test('splash: a tap dismisses it at once, the menu works right after', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#splash')).toBeVisible();
  await page.mouse.click(10, 10); // dismiss; page.mouse/touch both fire pointerdown
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 1000 });
  await page.locator('.top-game').first().click();
  await expect(page).toHaveURL(/games\//);
});

test('splash: the dismissing tap does not open the card under it', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#splash')).toBeVisible();
  const box = await page.locator('.top-game').first().boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(/\/$/);
});

test('splash: a key dismisses it', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#splash')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 1000 });
});

test('splash: stays until the player taps', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#splash')).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(page.locator('#splash')).toBeVisible();
  await expect(page.locator('#splash .hint')).toHaveText('Touchez pour commencer');
  await page.mouse.click(10, 10);
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 1000 });
  await expect(page.locator('.game-row').first()).toBeVisible();
});

test('splash: not shown again on reload or after visiting a game', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#splash')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 1000 });
  await page.reload();
  await expect(page.locator('.game-row').first()).toBeVisible();
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.locator('.game-row').first().click();
  await expect(page).toHaveURL(/games\//);
  await page.locator('a[href="../../"]').first().click();
  await expect(page.locator('.game-row').first()).toBeVisible();
  await expect(page.locator('#splash')).toHaveCount(0);
});
