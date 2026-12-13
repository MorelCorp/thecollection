import { test, expect } from './fixture.js';
import { GAMES } from '../../site/js/games.js';

// Drag on the play area like a finger: down, a few moves, up. `path` is a list of
// [dx, dy] offsets in squares from the start; returns nothing until released.
async function startDrag(page) {
  const play = page.locator('#play');
  const box = await page.locator('#board').boundingBox();
  const step = (box.width * (1 - 2 * 0.028) + box.width * 0.028) / 4; // one square + gap
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const ev = (type, dx = 0, dy = 0) =>
    play.dispatchEvent(type, { pointerId: 1, isPrimary: true, pointerType: 'touch', clientX: x + dx * step, clientY: y + dy * step });
  await ev('pointerdown');
  let at = [0, 0];
  return {
    async to(dx, dy) {
      // a few steps, like a real finger
      for (let i = 1; i <= 4; i++) await ev('pointermove', at[0] + ((dx - at[0]) * i) / 4, at[1] + ((dy - at[1]) * i) / 4);
      at = [dx, dy];
    },
    release: () => ev('pointerup', ...at),
  };
}

async function swipe(page, dir, squares = 2) {
  const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
  const d = await startDrag(page);
  await d.to(dx * squares, dy * squares);
  await d.release();
}

// Column of the tile showing `v` (fractional while dragging).
const colOf = (page, v) =>
  page.locator(`.tile[data-v="${v}"]`).first().evaluate((el) => Number(el.style.getPropertyValue('--c')));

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
  await expect(page.locator('#top-title')).toHaveText('Pour commencer');
  await expect(page.locator('.top-game')).toHaveCount(Math.min(3, GAMES.length)); // the first games, in catalogue order
  const img = page.locator('.top-game .tile').first(); // the coloured square around the icon
  expect((await img.boundingBox()).width).toBeGreaterThan(90);
  await page.locator('.top-game').first().click();
  await expect(page).toHaveURL(/games\/doubles\/$/);
  await expect(page.locator('.tile')).toHaveCount(2);
  await page.locator('.back').click();
  await expect(page.locator('#top-title')).toHaveText('Les plus joués');
  await expect(page.locator('.top-game .plays').first()).toHaveText('1 partie');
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
  await expect(page.locator('#overlay-title')).toHaveText('2048 atteint!');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  expect((await saved(page)).wins).toBe(1);
});

test('a full board with no pairs ends the game', async ({ page }) => {
  await page.goto('games/doubles/');
  await loadBoard(page, [[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]], { over: true });
  await expect(page.locator('#overlay-title')).toHaveText('Plus aucun coup possible');
  await page.locator('#overlay').getByRole('button', { name: 'Nouvelle partie' }).click();
  await expect(page.locator('.tile')).toHaveCount(2);
  await expect(page.locator('#best')).toHaveText('0');
});

test('export and import a backup of the saves', async ({ page }) => {
  await page.goto('games/doubles/');
  await loadBoard(page, [[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  await swipe(page, 'left');
  await expect(page.locator('#score')).toHaveText('4'); // the move has landed
  await page.goto('./');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export').click()]);
  const path = await download.path();
  await page.evaluate(() => localStorage.clear());
  page.on('dialog', (d) => d.accept());
  await page.locator('#import').setInputFiles(path);
  await expect(page.locator('.top-game .plays').first()).toHaveText('2 parties');
  await page.goto('games/doubles/');
  await expect(page.locator('#score')).toHaveText('4');
});

test('tiles follow the drag, stop with it, and come back with it', async ({ page }) => {
  await page.goto('games/doubles/');
  await loadBoard(page, [[8, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  const d = await startDrag(page);
  await d.to(1, 0);
  expect(await colOf(page, 8)).toBeCloseTo(1, 1); // followed one square
  await d.to(1, 0);
  expect(await colOf(page, 8)).toBeCloseTo(1, 1); // finger stopped: tile stopped
  await d.to(0.5, 0);
  expect(await colOf(page, 8)).toBeCloseTo(0.5, 1); // dragged back
  await d.to(5, 0);
  expect(await colOf(page, 8)).toBeCloseTo(3, 1); // never past its destination
  await d.to(1, 0);
  await d.release(); // under 1.5 squares: no move, slides back
  await expect.poll(() => colOf(page, 8)).toBe(0);
  await expect(page.locator('.tile')).toHaveCount(1);
  expect((await saved(page)).game.moves).toBe(1);
});

test('a drag counts from 1.5 squares', async ({ page }) => {
  await page.goto('games/doubles/');
  await loadBoard(page, [[8, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  const d = await startDrag(page);
  await d.to(1.6, 0);
  await d.release();
  await expect.poll(() => colOf(page, 8)).toBe(3);
  await expect(page.locator('.tile')).toHaveCount(2); // a new tile spawned
});

test('a short drag still moving at release carries on (momentum)', async ({ page }) => {
  await page.goto('games/doubles/');
  await loadBoard(page, [[8, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  const d = await startDrag(page);
  await d.to(0.8, 0);
  await d.release(); // right away: the finger was still moving
  await expect.poll(() => colOf(page, 8)).toBe(3);
  await expect(page.locator('.tile')).toHaveCount(2);
});

test('a short drag that stops before release slides back', async ({ page }) => {
  await page.goto('games/doubles/');
  await loadBoard(page, [[8, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  const d = await startDrag(page);
  await d.to(0.8, 0);
  await page.waitForTimeout(200); // finger held still
  await d.release();
  await expect.poll(() => colOf(page, 8)).toBe(0);
  expect((await saved(page)).game.moves).toBe(1);
});

test('dragging back past the start reverses the direction', async ({ page }) => {
  await page.goto('games/doubles/');
  await loadBoard(page, [[0, 8, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  const d = await startDrag(page);
  await d.to(2, 0);
  expect(await colOf(page, 8)).toBeCloseTo(3, 1);
  await d.to(-2, 0);
  expect(await colOf(page, 8)).toBeCloseTo(0, 1);
  await d.release();
  await expect.poll(() => colOf(page, 8)).toBe(0);
  await expect.poll(async () => (await saved(page)).game.moves).toBe(2);
});

test('the page takes the colour of the highest tile, text stays readable', async ({ page }) => {
  await page.goto('games/doubles/');
  await loadBoard(page, [[32, 32, 0, 0], [8, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const title = () => page.locator('h1').evaluate((el) => getComputedStyle(el).color);
  const tileBg = (v) =>
    page.locator(`.tile[data-v="${v}"] .tile-inner`).first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(await bg()).toBe(await tileBg(32)); // green, set on load
  await swipe(page, 'left');
  await expect(page.locator('.tile[data-v="64"]')).toHaveCount(1);
  await expect.poll(bg).toBe(await tileBg(64)); // yellow, after the wave
  await expect(page.locator('.bg-wave')).toHaveCount(0);
  await expect.poll(title).toBe('rgb(20, 22, 31)'); // dark text on yellow
  await page.locator('#undo').click();
  await expect.poll(bg).toBe(await tileBg(32));
});

test('the help button explains the game', async ({ page }) => {
  await page.goto('games/doubles/');
  await page.locator('.help-btn').click();
  await expect(page.locator('.help-sheet h2')).toHaveText('Comment jouer à Doubles');
  await page.locator('.help-sheet').getByRole('button', { name: 'Compris' }).click();
  await expect(page.locator('.help-sheet')).toBeHidden();
});
