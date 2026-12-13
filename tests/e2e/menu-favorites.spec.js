// Menu favourites: the star on each card, the "Favoris" top section, saved across reloads.
import { test, expect } from './fixture.js';

test('menu: favourites replace the top row, survive a reload, and the star never navigates', async ({ page }) => {
  await page.goto('./');
  const title = page.locator('#top-title');
  await expect(title).toHaveText('Pour commencer');

  const star = page.getByRole('button', { name: 'Ajouter Wordy aux favoris' });
  await expect(star).toHaveAttribute('aria-pressed', 'false');
  await star.click();
  await expect(page).toHaveURL(/\/(index\.html)?$/);
  await expect(title).toHaveText('Favoris');
  await expect(page.locator('.top-game')).toHaveCount(1);
  await expect(page.locator('.top-game .name')).toHaveText('Wordy');
  await expect(page.getByRole('button', { name: 'Retirer Wordy des favoris' })).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(title).toHaveText('Favoris');
  await expect(page.locator('.top-game .name')).toHaveText('Wordy');

  await page.getByRole('button', { name: 'Retirer Wordy des favoris' }).click();
  await expect(title).toHaveText('Pour commencer');
  await expect(page.locator('.top-game')).toHaveCount(3);
});
