// The menu on every screen size: no sideways scroll; on a tablet or monitor the game list
// spreads over most of the width instead of staying a phone-sized column.
import { test, expect } from '@playwright/test';

test('menu: no horizontal scroll, the list uses the screen on big displays', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.game-row').first()).toBeVisible();
  const m = await page.evaluate(() => {
    const r = document.querySelector('#all').getBoundingClientRect();
    const rows = [...document.querySelectorAll('.game-row')].map((e) => e.getBoundingClientRect());
    return {
      vw: innerWidth,
      vh: innerHeight,
      scrollW: document.documentElement.scrollWidth,
      listW: r.width,
      rowRight: Math.max(...rows.map((b) => b.right)),
      h1: parseFloat(getComputedStyle(document.querySelector('h1')).fontSize),
    };
  });
  expect(m.scrollW, 'no horizontal scroll').toBeLessThanOrEqual(m.vw + 1);
  expect(m.rowRight).toBeLessThanOrEqual(m.vw + 1);
  if (Math.min(m.vw, m.vh) >= 700) {
    expect(m.listW / m.vw, 'list uses the width').toBeGreaterThanOrEqual(0.6);
    expect(m.h1, 'title scales up').toBeGreaterThanOrEqual(40);
  }
});
