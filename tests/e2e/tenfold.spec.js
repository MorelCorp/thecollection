// Tenfold: dragging a piece from the tray lands it on the grid and clears full lines.
import { test, expect } from '@playwright/test';

const N = 10;

/** Seed tc:game:tenfold from the menu page, then open the game. */
async function open(page, game) {
  await page.goto('./');
  await page.evaluate((game) => {
    localStorage.setItem('tc:game:tenfold', JSON.stringify({ v: 1, data: { game, best: 0, gamesPlayed: 1 } }));
  }, game);
  await page.goto('games/tenfold/');
}

/** Row 0 full except its last square; three single squares in the tray. */
function almostRow() {
  const grid = Array(N * N).fill(0);
  for (let c = 0; c < N - 1; c++) grid[c] = 3;
  return { grid, tray: [0, 0, 0], score: 0, moves: 0, over: false };
}

test('drag a square into the gap: the row clears and scores', async ({ page }) => {
  await open(page, almostRow());
  const cells = page.locator('#board .cell');
  await expect(cells.nth(0)).toHaveClass(/filled/);

  const from = await page.locator('.slot').nth(0).boundingBox();
  const to = await cells.nth(N - 1).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await expect(cells.nth(0)).toHaveClass(/hot/); // the row about to clear lights up
  await page.mouse.up();

  await expect(page.locator('#score')).toHaveText('11'); // 1 square + 10 for the line
  await expect(page.locator('#board .cell.filled')).toHaveCount(0);
  await expect(page.locator('.slot').nth(0).locator('.piece')).toHaveCount(0);
});

test('a drop off the grid puts the piece back', async ({ page }) => {
  await open(page, almostRow());
  const from = await page.locator('.slot').nth(1).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2 + 5, { steps: 3 });
  await page.mouse.up();
  await expect(page.locator('#score')).toHaveText('0');
  await expect(page.locator('.slot').nth(1).locator('.piece')).toHaveCount(1);
});

test('keys: pick, move and drop a piece', async ({ page }) => {
  await open(page, almostRow());
  await page.keyboard.press('1');
  await page.keyboard.press('ArrowUp'); // keep going up and right until the corner
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp');
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.locator('#score')).toHaveText('11');
});

test('the game ends when no piece fits', async ({ page }) => {
  const grid = Array(N * N).fill(0).map((_, i) => ((Math.floor(i / N) + (i % N)) % 2 ? 1 : 0));
  grid[0] = 1; // one hole less: a single square still fits elsewhere
  await open(page, { grid, tray: [0, 10, null], score: 5, moves: 3, over: false });
  await expect(page.locator('.slot').nth(1)).toHaveClass(/nofit/);
  await page.keyboard.press('1');
  await page.keyboard.press('Enter'); // lands on a hole of the checkerboard
  await expect(page.locator('#overlay')).toBeVisible();
  await expect(page.locator('#overlay-title')).toHaveText('Plus de place');
});
