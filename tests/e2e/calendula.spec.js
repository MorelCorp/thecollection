// Calendula: take a piece from the tray, drop it on the board, tap to turn it, drag it back;
// a full solution shows "Solved!".
import { test, expect } from './fixture.js';

const TODAY = new Date();
const KEY = `${TODAY.getFullYear()}-${String(TODAY.getMonth() + 1).padStart(2, '0')}-${String(TODAY.getDate()).padStart(2, '0')}`;

/** Seed tc:game:calendula from the menu page, then open the game. */
async function open(page, data) {
  await page.goto('./');
  if (data) {
    await page.evaluate((data) => localStorage.setItem('tc:game:calendula', JSON.stringify({ v: 1, data })), data);
  }
  await page.goto('games/calendula/');
}

async function dragBy(page, box, dx, dy) {
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 5 });
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up();
}

test('drag a piece up onto the board, turn it, drag it back to the tray', async ({ page }) => {
  await open(page);
  await expect(page.locator('#tray .tray-item')).toHaveCount(10);
  await expect(page.locator('.mark')).toHaveCount(3); // today's month, day, weekday

  const item = await page.locator('#tray .tray-item').first().boundingBox();
  const board = await page.locator('#board').boundingBox();
  await dragBy(page, item, board.x + board.width / 2 - (item.x + item.width / 2), board.y + board.height / 2 - (item.y + item.height / 2));
  await expect(page.locator('#pieces .piece')).toHaveCount(1);
  await expect(page.locator('#tray .tray-item')).toHaveCount(9);

  const piece = page.locator('#pieces .piece');
  await expect(piece).toHaveClass(/sel/); // the piece just dropped is selected
  await page.locator('#board').click({ position: { x: 5, y: 5 } }); // a tap on an empty cell unselects
  await expect(piece).not.toHaveClass(/sel/);
  const before = await piece.boundingBox();
  await piece.click(); // the first tap selects it
  await expect(piece).toHaveClass(/sel/);
  expect(Math.round((await piece.boundingBox()).width)).toBe(Math.round(before.width));
  await piece.click(); // the second turns it
  const after = await piece.boundingBox();
  expect(Math.round(after.width)).toBe(Math.round(before.height));

  await dragBy(page, after, 0, 600); // off the board, down to the tray
  await expect(page.locator('#pieces .piece')).toHaveCount(0);
  await expect(page.locator('#tray .tray-item')).toHaveCount(10);
});

test('the dragged piece follows the finger', async ({ page }) => {
  await open(page);
  const item = await page.locator('#tray .tray-item').nth(4).boundingBox();
  const x = item.x + item.width / 2;
  const y = item.y + item.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 150, { steps: 8 });
  const g = await page.locator('.ghost').boundingBox();
  expect(Math.abs(g.x + g.width / 2 - x)).toBeLessThan(2); // centred over the finger
  expect(g.y + g.height).toBeLessThan(y - 150); // just above it
  await page.mouse.up();
});

test('a sideways drag scrolls the tray; a scroll that heads up takes the piece', async ({ page }) => {
  await open(page);
  const tray = page.locator('#tray');
  const item = await page.locator('#tray .tray-item').nth(1).boundingBox();
  const y = item.y + item.height / 2;
  await dragBy(page, item, -120, 0);
  expect(await tray.evaluate((t) => t.scrollLeft)).toBeGreaterThan(60);
  await expect(page.locator('#pieces .piece')).toHaveCount(0);
  await page.waitForTimeout(1000); // let the tray's glide stop
  await tray.evaluate((t) => (t.scrollLeft = 0));

  const it2 = await page.locator('#tray .tray-item').nth(3).boundingBox();
  const board = await page.locator('#board').boundingBox();
  const x = it2.x + it2.width / 2;
  await page.mouse.move(x, it2.y + it2.height / 2);
  await page.mouse.down();
  await page.mouse.move(x - 40, it2.y + it2.height / 2, { steps: 4 }); // sideways: scrolls
  await page.mouse.move(board.x + board.width / 2, board.y + board.height / 2, { steps: 8 }); // then up
  await page.mouse.up();
  await expect(page.locator('#pieces .piece')).toHaveCount(1);
  await expect(page.locator('#tray .tray-item')).toHaveCount(9);
});

test('dragging an unselected board piece moves and selects it', async ({ page }) => {
  await open(page);
  const item = await page.locator('#tray .tray-item').first().boundingBox();
  const board = await page.locator('#board').boundingBox();
  await dragBy(page, item, board.x + board.width / 2 - (item.x + item.width / 2), board.y + board.height / 2 - (item.y + item.height / 2));
  const piece = page.locator('#pieces .piece');
  await page.locator('#board').click({ position: { x: 5, y: 5 } }); // unselect
  await expect(piece).not.toHaveClass(/sel/);
  const before = await piece.boundingBox();
  await dragBy(page, before, 0, -before.height * 1.2);
  await expect(piece).toHaveClass(/sel/);
  expect((await piece.boundingBox()).y).toBeLessThan(before.y - 5);
});

test('Hint until it is solved', async ({ page }) => {
  await open(page);
  for (let k = 0; k < 10 && !(await page.locator('#overlay').isVisible()); k++) await page.locator('#hint').click();
  await expect(page.locator('#overlay-title')).toHaveText('Résolu!');
  await expect(page.locator('#solved')).toHaveText('1');
  await page.locator('[data-act="close"]').click();
  await expect(page.locator('#date')).toHaveClass(/done/);
});

test('a saved board comes back', async ({ page }) => {
  const pieces = Array.from({ length: 10 }, () => ({ rot: 0, flip: false, at: null }));
  pieces[0] = { rot: 1, flip: false, at: [2, 0] };
  const board = { date: KEY, pieces, ms: 65000, hints: 0, moves: 3, solved: false };
  await open(page, { boards: { [KEY]: board }, solved: {} });
  await expect(page.locator('#pieces .piece')).toHaveCount(1);
  await expect(page.locator('#time')).toHaveText(/^1:0\d$/);
});

test.describe('wide screen (tray beside the board)', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('every piece is in view, and a sideways drag towards the board takes it', async ({ page }) => {
    await open(page);
    const tray = await page.locator('#tray').boundingBox();
    const board = await page.locator('#board').boundingBox();
    expect(board.x).toBeGreaterThan(tray.x + tray.width - 1); // board on the right
    const items = page.locator('#tray .tray-item');
    for (let k = 0; k < 10; k++) {
      const b = await items.nth(k).boundingBox();
      expect(b.x + b.width).toBeLessThanOrEqual(tray.x + tray.width + 1);
    }
    const item = await items.nth(2).boundingBox();
    // Straight to the right, at the item's height: no upward motion at all.
    const y = Math.min(board.y + board.height / 2, item.y + item.height / 2);
    await dragBy(page, { ...item, y: y - item.height / 2 }, board.x + board.width / 2 - (item.x + item.width / 2), 0);
    await expect(page.locator('#pieces .piece')).toHaveCount(1);
  });
});
