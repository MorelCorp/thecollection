import { test, expect } from '@playwright/test';
import { ANSWERS as EN } from '../../site/games/wordy/words.js';
import { ANSWERS } from '../../site/games/wordy/words-fr.js';

// Every test runs on 2026-12-12 (puzzle #346), local time. A new player gets the French words.
const TODAY = '2026-12-12';
const answerOf = (n) => ANSWERS[(n - 1) % ANSWERS.length];
const ANSWER = answerOf(346);
// A wrong guess with no letter in its right spot, so no letter is kept for the next row.
const OTHER = ANSWERS.find((w) => [...w].every((ch, i) => ch !== ANSWER[i]));
// A wrong guess with the first letter right.
const CLOSE = ANSWERS.find((w) => w !== ANSWER && w[0] === ANSWER[0]);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  await page.goto('games/wordy/');
});

async function type(page, word) {
  await expect(page.locator('#board[data-busy]')).toHaveCount(0, { timeout: 5000 }); // last row has flipped
  for (const ch of word) await page.locator(`.key[data-key="${ch}"]`).click();
  await page.locator('.key[data-key="Enter"]').click();
}

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tc:game:wordy')).data);
const savedFr = async (page) => (await saved(page)).days.fr;
const rowMarks = (page, r) =>
  page.locator('.row').nth(r).locator('.tile').evaluateAll((ts) => ts.map((t) => t.dataset.mark ?? ''));

test("opens on today's puzzle, and no later day", async ({ page }) => {
  await expect(page.locator('#date-num')).toHaveText('Grille nº 346 · Aujourd’hui');
  await expect(page.locator('#date-text')).toHaveText('sam. 12 déc. 2026'); // short on screens up to 400 px
  await expect(page.locator('#next-day')).toBeDisabled();
  await page.locator('#prev-day').click();
  await expect(page.locator('#date-num')).toHaveText('Grille nº 345');
  await expect(page.locator('#next-day')).toBeEnabled();
});

test('rejects unknown words, scores a guess, and keeps it after a reload', async ({ page }) => {
  await type(page, 'xqzzt');
  await expect(page.locator('#toast')).toHaveText('Mot inconnu');
  for (let i = 0; i < 5; i++) await page.locator('.key[data-key="Backspace"]').click();
  await type(page, OTHER);
  await expect.poll(() => rowMarks(page, 0)).not.toContain('');
  expect((await savedFr(page))[TODAY].guesses).toEqual([OTHER]);
  await page.reload();
  await expect(page.locator('.row').first().locator('.tile').first()).toHaveText(OTHER[0]);
  expect((await rowMarks(page, 0)).every(Boolean)).toBe(true);
});

test('the physical keyboard works too', async ({ page }) => {
  await page.keyboard.type(OTHER);
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await savedFr(page))[TODAY]?.guesses).toEqual([OTHER]);
});

test('solving shows the result and marks the day in the calendar', async ({ page }) => {
  await type(page, ANSWER);
  await expect(page.locator('#result-title')).toHaveText('Du premier coup!');
  await expect(page.locator('#keyboard')).toBeHidden();
  expect((await savedFr(page))[TODAY].finishedOn).toBe(TODAY);
  await page.locator('#other-day').click();
  await expect(page.locator(`.cal-day[data-day="${TODAY}"]`)).toHaveClass(/won/);
});

test('six misses reveal the word', async ({ page }) => {
  for (let i = 0; i < 6; i++) await type(page, OTHER);
  await expect(page.locator('#result-title')).toHaveText(`Le mot était ${ANSWER.toUpperCase()}`);
});

test('the date picker opens past days and blocks future ones', async ({ page }) => {
  await page.locator('#date-btn').click();
  await expect(page.locator('#cal-title')).toHaveText('décembre 2026');
  await expect(page.locator('#cal-next')).toBeDisabled();
  await expect(page.locator('.cal-day[data-day="2026-12-13"]')).toBeDisabled();
  await expect(page.locator('.cal-day[data-day="2026-12-11"]')).toBeEnabled();
  for (let i = 0; i < 11; i++) await page.locator('#cal-prev').click();
  await expect(page.locator('#cal-title')).toHaveText('janvier 2026');
  await expect(page.locator('#cal-prev')).toBeDisabled();
  await page.locator('.cal-day[data-day="2026-01-01"]').click();
  await expect(page.locator('#calendar')).toBeHidden();
  await expect(page.locator('#date-num')).toHaveText('Grille nº 1');
  await expect(page.locator('#prev-day')).toBeDisabled();

  // Solve day 1: saved under its own date, today untouched.
  await type(page, answerOf(1));
  await expect(page.locator('#result-title')).toHaveText('Du premier coup!');
  const days = await savedFr(page);
  expect(Object.keys(days)).toEqual(['2026-01-01']);
  expect(days['2026-01-01'].finishedOn).toBe(TODAY);
});

test('an English-only save (v1) moves to the English words; stats count per language', async ({ page }) => {
  await page.evaluate(
    ([a, b]) =>
      localStorage.setItem(
        'tc:game:wordy',
        JSON.stringify({ v: 1, data: { days: { '2026-12-11': { guesses: [a] }, '2026-12-10': { guesses: ['crane', b] } } } }),
      ),
    [EN[344], EN[343]],
  );
  await page.reload();
  await expect(page.locator('#lang-btn')).toHaveText('FR');
  await page.locator('#stats-btn').click();
  await expect(page.locator('.stat-n')).toHaveText(['0', '0', '0', '0']); // nothing in French yet
  await page.locator('#stats [data-close]').click();
  await page.locator('#lang-btn').click();
  await expect(page.locator('#lang-btn')).toHaveText('EN');
  await page.locator('#stats-btn').click();
  await expect(page.locator('#stats-lang')).toHaveText('Mots en anglais');
  await expect(page.locator('.stat-n')).toHaveText(['2', '100', '2', '2']);
  const data = await saved(page);
  expect(data.lang).toBe('en');
  expect(Object.keys(data.days.en)).toHaveLength(2);
});

test('the language switch changes the words, the keyboard and the progress', async ({ page }) => {
  await expect(page.locator('.krow').first().locator('.key').first()).toHaveText('a'); // AZERTY
  await type(page, OTHER);
  await expect(page.locator('#board[data-busy]')).toHaveCount(0, { timeout: 5000 }); // the switch waits for the flip
  await page.locator('#lang-btn').click();
  await expect(page.locator('.krow').first().locator('.key').first()).toHaveText('q'); // QWERTY
  await expect(page.locator('.row').first().locator('.tile.filled')).toHaveCount(0); // English day untouched
  await type(page, EN[345]); // the English word of the day
  await expect(page.locator('#result-title')).toHaveText('Du premier coup!');
  await page.reload();
  await expect(page.locator('#lang-btn')).toHaveText('EN'); // the choice is saved
  await page.locator('#lang-btn').click();
  await expect(page.locator('.row').first().locator('.tile').first()).toHaveText(OTHER[0]);
  const data = await saved(page);
  expect(data.days.fr[TODAY].guesses).toEqual([OTHER]);
  expect(data.days.en[TODAY].guesses).toEqual([EN[345]]);
});

for (const [name, size] of [
  ['iPhone SE', { width: 375, height: 667 }],
  ['iPhone Pro Max', { width: 430, height: 932 }],
]) {
  test(`fits the ${name} screen with no scrolling`, async ({ page }) => {
    await page.setViewportSize(size);
    const board = await page.locator('#board').boundingBox();
    const kb = await page.locator('#keyboard').boundingBox();
    expect(board.width).toBeGreaterThan(220);
    expect(board.y + board.height).toBeLessThanOrEqual(kb.y);
    expect(kb.y + kb.height).toBeLessThanOrEqual(size.height);
    expect(kb.x).toBeGreaterThanOrEqual(0);
    expect(kb.x + kb.width).toBeLessThanOrEqual(size.width);
    expect(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight)).toBe(false);
  });
}

test('letters in their right spot stay on the next row; only the others are typed', async ({ page }) => {
  await type(page, CLOSE);
  const kept = [...CLOSE].map((ch, i) => (ch === ANSWER[i] ? ch : null));
  const row = page.locator('.row').nth(1).locator('.tile');
  await expect(row.nth(0)).toHaveText(ANSWER[0]);
  await expect(row.nth(0)).toHaveClass(/locked/);
  // Type only the missing letters of the answer.
  await type(page, [...ANSWER].filter((_, i) => !kept[i]).join(''));
  await expect(page.locator('#result-title')).toHaveText('Bien vu!');
  expect((await savedFr(page))[TODAY].guesses).toEqual([CLOSE, ANSWER]);
});

test('the help button explains the colours', async ({ page }) => {
  await page.locator('.help-btn').click();
  const help = page.locator('.help-sheet');
  await expect(help).toBeVisible();
  await expect(help.locator('h2')).toHaveText('Comment jouer à Wordy');
  await expect(help).toContainText('Bleu');
  await expect(help).toContainText('Orange');
  await page.keyboard.type('abc'); // typing behind the sheet does nothing
  await help.getByRole('button', { name: 'Compris' }).click();
  await expect(help).toBeHidden();
  await expect(page.locator('.row').first().locator('.tile.filled')).toHaveCount(0);
});

test('a guess typed while the last row flips is played when the flip ends', async ({ page }) => {
  await type(page, OTHER);
  for (const ch of OTHER) await page.locator(`.key[data-key="${ch}"]`).click(); // no waiting
  await page.locator('.key[data-key="Enter"]').click();
  await expect.poll(async () => (await savedFr(page))[TODAY].guesses).toEqual([OTHER, OTHER]);
});
