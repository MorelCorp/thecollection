import { test, expect } from '@playwright/test';

// Swipe on the play area with touch events (what an iPhone sends).
async function swipe(page, dir) {
  const box = await page.locator('#board').boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const d = 100;
  const [dx, dy] = { up: [0, -d], down: [0, d], left: [-d, 0], right: [d, 0] }[dir];
  await page.locator('#play').dispatchEvent('pointerdown', { pointerId: 1, clientX: cx, clientY: cy, isPrimary: true });
  await page.locator('#play').dispatchEvent('pointerup', { pointerId: 1, clientX: cx + dx, clientY: cy + dy, isPrimary: true });
}

const saved = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('tc:game:doubles')).data);

// Put a known board in the save, then reload the game.
async function loadBoard(page, rows, extra = {}) {
  await page.evaluate(([rows, extra]) => {
    const tiles = [];
    let id = 1;
    rows.forEach((row, r) => row.forEach((v, c) => v && tiles.push({ id: id++, v, r, c })));
    const game = { tiles, score: 0, nextId: id, moves: 1, won: false, keepPlaying: false, over: false, ...extra };
    localStorage.setItem('tc:game:doubles', JSON.stringify({ v: 1, data: { game, prev: null, best: 0, bestTile: 0, gamesStarted: 1, wins: 0 } }));
  }, [rows, extra]);
  await page.reload();
}

test('menu shows the game as a big icon, and it opens', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#top-title')).toHaveText('Start here');
  await expect(page.locator('.top-game')).toHaveCount(1);
  const img = page.locator('.top-game img');
  expect((await img.boundingBox()).width).toBeGreaterThan(90);
  await page.locator('.top-game').click();
  await expect(page).toHaveURL(/games\/doubles\/$/);
  await expect(page.locator('.tile')).toHaveCount(2);
  await page.locator('.back').click();
  await expect(page.locator('#top-title')).toHaveText('Most played');
  await expect(page.locator('.top-game .plays')).toHaveText('1 play');
});

test('board fits the iPhone screen with no scrolling', async ({ page }) => {
  await page.goto('games/doubles/');
  const vp = page.viewportSize();
  const board = await page.locator('#board').boundingBox();
  const hint = await page.locator('.hint').boundingBox();
  expect(board.x).toBeGreaterThanOrEqual(12);
  expect(board.x + board.width).toBeLessThanOrEqual(vp.width - 12);
  expect(board.width).toBeGreaterThan(vp.width * 0.85);
  expect(hint.y + hint.height).toBeLessThanOrEqual(vp.height);
  const scrolls = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight);
  expect(scrolls).toBe(false);
});

test('swipes merge tiles, score, and the game survives a reload', async ({ page }) => {
  await page.goto('games/doubles/');
  await loadBoard(page, [[2, 2, 4, 4], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  await swipe(page, 'left');
  await expect(page.locator('#score')).toHaveText('12');
  await expect(page.locator('.tile:not(.ghost)')).toHaveCount(3); // 4, 8 and a new tile
  await page.reload();
  await expect(page.locator('#score')).toHaveText('12');
  await expect(page.locator('.tile[data-v="8"]')).toHaveCount(1);
  expect((await saved(page)).best).toBe(12);
});

test('arrow keys move, and undo goes back one move', async ({ page }) => {
  await page.goto('games/doubles/');
  await loadBoard(page, [[2, 0, 0, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  await expect(page.locator('#undo')).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#score')).toHaveText('4');
  await page.locator('#undo').click();
  await expect(page.locator('#score')).toHaveText('0');
  await expect(page.locator('.tile[data-v="2"]')).toHaveCount(2);
});

test('reaching 2048 offers to keep going', async ({ page }) => {
  await page.goto('games/doubles/');
  await loadBoard(page, [[1024, 1024, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  await swipe(page, 'left');
  await expect(page.locator('#overlay-title')).toHaveText('You made 2048!');
  await page.getByRole('button', { name: 'Keep going' }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  expect((await saved(page)).wins).toBe(1);
});

test('a full board with no pairs ends the game', async ({ page }) => {
  await page.goto('games/doubles/');
  await loadBoard(page, [[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]], { over: true });
  await expect(page.locator('#overlay-title')).toHaveText('No more moves');
  await page.locator('#overlay').getByRole('button', { name: 'New game' }).click();
  await expect(page.locator('.tile')).toHaveCount(2);
  await expect(page.locator('#best')).toHaveText('0');
});

test('export and import a backup of the saves', async ({ page }) => {
  await page.goto('games/doubles/');
  await loadBoard(page, [[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  await swipe(page, 'left');
  await page.goto('./');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export').click()]);
  const path = await download.path();
  await page.evaluate(() => localStorage.clear());
  page.on('dialog', (d) => d.accept());
  await page.locator('#import').setInputFiles(path);
  await expect(page.locator('.top-game .plays')).toHaveText('2 plays');
  await page.goto('games/doubles/');
  await expect(page.locator('#score')).toHaveText('4');
});
