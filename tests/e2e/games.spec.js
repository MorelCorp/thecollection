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
    const fits = await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1);
    expect(fits, 'no page scroll on an iPhone').toBe(true);
    const plays = await page.evaluate(
      (id) => JSON.parse(localStorage.getItem('tc:meta')).data.games[id]?.plays,
      g.id,
    );
    expect(plays, 'trackSession(id) counts the play').toBe(1);
    expect(errors).toEqual([]);
  });
}
