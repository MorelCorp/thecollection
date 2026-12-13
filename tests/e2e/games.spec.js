// Every game in the catalogue: the page loads with no error, shows its title and help,
// fits an iPhone screen without scrolling, and counts the play. New games get this for free.
import { test, expect } from '@playwright/test';
import { GAMES } from '../../site/js/games.js';

for (const g of GAMES) {
  test(`${g.id}: loads, explains itself, fits the screen`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(g.path);
    await expect(page.locator('h1')).toHaveText(g.title);
    await page.locator('.help-btn').click();
    await expect(page.locator('dialog.help-sheet')).toBeVisible();
    await page.locator('dialog.help-sheet [data-close]').click();
    const fits = await page.evaluate(
      () =>
        document.documentElement.scrollHeight <= innerHeight + 1 &&
        document.documentElement.scrollWidth <= innerWidth + 1,
    );
    expect(fits, 'no page scroll').toBe(true);

    // The board (data-board) is fully on screen; on a big screen it fills it and the text grows.
    const m = await page.evaluate(() => {
      const b = document.querySelector('[data-board]')?.getBoundingClientRect();
      const px = (sel) => {
        const el = document.querySelector(sel);
        return el ? parseFloat(getComputedStyle(el).fontSize) : 0;
      };
      return {
        b: b && { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height },
        vw: innerWidth,
        vh: innerHeight,
        h1: px('h1'),
        hint: px('.hint') || px('body'),
      };
    });
    expect(m.b, 'a [data-board] element marks the main play area').toBeTruthy();
    expect(m.b.l).toBeGreaterThanOrEqual(-1);
    expect(m.b.t).toBeGreaterThanOrEqual(-1);
    expect(m.b.r).toBeLessThanOrEqual(m.vw + 1);
    expect(m.b.b).toBeLessThanOrEqual(m.vh + 1);
    if (Math.min(m.vw, m.vh) >= 700) {
      const fill = Math.max(m.b.w / m.vw, m.b.h / m.vh);
      expect(fill, 'the board uses most of the screen').toBeGreaterThanOrEqual(0.6);
      expect(m.h1, 'title scales up').toBeGreaterThanOrEqual(40);
      expect(m.hint, 'hint scales up').toBeGreaterThanOrEqual(16);
    }
    const plays = await page.evaluate(
      (id) => JSON.parse(localStorage.getItem('tc:meta')).data.games[id]?.plays,
      g.id,
    );
    expect(plays, 'trackSession(id) counts the play').toBe(1);
    expect(errors).toEqual([]);
  });
}
