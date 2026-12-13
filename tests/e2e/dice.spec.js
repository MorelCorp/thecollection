// Dés brillants: a full pick (tap a die, tap a lit box) marks the sheet and survives a reload.
import { test, expect } from './fixture.js';

test('tap the Diamant, tap an Ambre box: it is marked, saved, and kept after a reload', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('games/dice/');
  await expect(page.locator('#round')).toHaveText('1/6');

  // The Diamant is wild: Ambre always takes it.
  await page.locator('.die.d5').click();
  await expect(page.locator('.die.d5')).toHaveClass(/sel/);
  const lit = page.locator('.box.legal[data-zone="ambre"]');
  await expect(lit).toHaveCount(1);
  await lit.click();

  await expect(page.locator('.box[data-zone="ambre"][data-box="0"]')).toHaveClass(/on/);
  await expect(page.locator('#slots .mini:not(.empty)')).toHaveCount(1);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tc:game:dice')).data.game);
  expect(saved.marks.ambre).toHaveLength(1);
  expect(saved.slots).toEqual([5]);

  await page.reload();
  await expect(page.locator('.box[data-zone="ambre"][data-box="0"]')).toHaveClass(/on/);
  await expect(page.locator('#slots .mini:not(.empty)')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('Passer is only offered when no die can be marked; Relancer rerolls', async ({ page }) => {
  await page.goto('games/dice/');
  await expect(page.locator('#b-main')).toBeDisabled(); // the Diamant can always mark Ambre
  await expect(page.locator('#n-reroll')).toHaveText('1');
  await page.locator('#b-reroll').click();
  await expect(page.locator('#n-reroll')).toHaveText('0');
  await expect(page.locator('#b-reroll')).toBeDisabled();
});
