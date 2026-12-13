import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../site/games/wordy/logic.js';
import { ANSWERS, GUESSES } from '../site/games/wordy/words.js';
import * as FR from '../site/games/wordy/words-fr.js';

test('the answer list is frozen: 5000 words in day order', () => {
  // If this fails, the word of past days changed. Restore words.js instead of updating
  // these values (fix a bad answer by replacing that one word, in place).
  assert.equal(ANSWERS.length, 5000);
  assert.equal(new Set(ANSWERS).size, 5000);
  assert.ok(ANSWERS.every((w) => /^[a-z]{5}$/.test(w)));
  assert.equal(W.answerFor('2026-01-01'), 'glens');
  assert.equal(W.answerFor('2026-01-02'), 'betas');
  assert.equal(ANSWERS[4999], 'iambi');
});

test('the French answer list is frozen: 1500 words in day order', () => {
  // Same rule as the English list: restore words-fr.js rather than update these values.
  assert.equal(FR.ANSWERS.length, 1500);
  assert.equal(new Set(FR.ANSWERS).size, 1500);
  assert.ok(FR.ANSWERS.every((w) => /^[a-z]{5}$/.test(w)));
  assert.equal(W.answerFor('2026-01-01', 'fr'), 'avoir');
  assert.equal(W.answerFor('2026-01-02', 'fr'), 'maree');
  assert.equal(FR.ANSWERS[1499], 'momie');
  assert.equal(W.answerFor(W.addDays('2026-01-01', 1500), 'fr'), 'avoir'); // starts over
});

test('French guesses: accents removed, every answer accepted, lists kept apart', () => {
  assert.ok(FR.GUESSES.length > 3000);
  assert.ok(FR.GUESSES.every((w) => /^[a-z]{5}$/.test(w)));
  assert.ok(FR.ANSWERS.every((w) => W.isWord(w, 'fr')));
  assert.ok(W.isWord('ecole', 'fr'));
  assert.ok(W.isWord('coeur', 'fr'));
  assert.ok(!W.isWord('école', 'fr'));
  assert.ok(!W.isWord('crane', 'fr') || W.isWord('crane', 'en')); // no crash either way
  assert.ok(!W.isWord('ecole', 'en'));
  assert.equal(W.rejectGuess('ecole', [], 'table', 'fr'), null);
  assert.equal(W.rejectGuess('ecole', [], 'table', 'en'), 'Mot inconnu');
});

test('saves: v1 (English only) becomes v2 with its days kept as the English ones', () => {
  const v1 = { days: { '2026-03-01': { guesses: ['crane'] } } };
  const v2 = W.migrateV1(v1);
  assert.deepEqual(v2, { lang: 'fr', days: { fr: {}, en: v1.days } });
  assert.deepEqual(W.migrateV1({}), W.newSave());
  assert.deepEqual(W.cleanSave(null), W.newSave());
  assert.deepEqual(W.cleanSave({ lang: 'xx', days: { en: { a: 1 }, fr: [] } }), {
    lang: 'fr',
    days: { fr: {}, en: { a: 1 } },
  });
  assert.equal(W.cleanSave({ lang: 'en', days: {} }).lang, 'en');
});

test('stats and results follow the chosen language', () => {
  const key = '2026-01-01';
  const days = { [key]: { guesses: [W.answerFor(key, 'fr')] } };
  assert.equal(W.dayResult(days, key, 'fr'), 'won');
  assert.equal(W.stats(days, key, 'fr').won, 1);
  assert.equal(W.stats(days, key, 'en').won, 0);
});

test('guesses are five-letter words, and every answer is accepted', () => {
  assert.ok(GUESSES.length > 3000);
  assert.ok(GUESSES.every((w) => /^[a-z]{5}$/.test(w)));
  assert.ok(ANSWERS.every(W.isWord));
  assert.ok(W.isWord('crane'));
  assert.ok(!W.isWord('xqzzt'));
});

test('puzzle numbers count from January 1st 2026, across DST and leap years', () => {
  assert.equal(W.puzzleNumber('2026-01-01'), 1);
  assert.equal(W.puzzleNumber('2026-03-09'), 68); // day after the spring DST change
  assert.equal(W.puzzleNumber('2026-12-31'), 365);
  assert.equal(W.puzzleNumber('2028-03-01'), 365 + 365 + 31 + 29 + 1);
  assert.equal(W.addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(W.addDays('2026-01-01', -1), '2025-12-31');
});

test('the words wrap around after 5000 days', () => {
  assert.equal(W.answerFor(W.addDays('2026-01-01', 5000)), ANSWERS[0]);
});

test('every day from day 1 to today can be played, no future day', () => {
  const today = '2026-12-12';
  assert.ok(W.isPlayable('2026-01-01', today));
  assert.ok(W.isPlayable('2026-12-12', today));
  assert.ok(!W.isPlayable('2026-12-13', today));
  assert.ok(!W.isPlayable('2025-12-31', today));
  assert.ok(!W.isPlayable('2026-02-30', today));
  assert.ok(!W.isPlayable('nope', today));
});

test('dayKey uses the local calendar date', () => {
  assert.equal(W.dayKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(W.dayKey(new Date(2026, 0, 6, 0, 1)), '2026-01-06');
});

test('scoring: right spot, wrong spot, and repeated letters', () => {
  assert.deepEqual(W.score('crane', 'crane'), ['right', 'right', 'right', 'right', 'right']);
  assert.deepEqual(W.score('trace', 'crate'), ['near', 'right', 'right', 'near', 'right']);
  // two Es guessed, one E in the answer: the right-spot one wins, the other is a miss
  assert.deepEqual(W.score('geese', 'those'), ['miss', 'miss', 'miss', 'right', 'right']);
  // two Ls guessed, one in the answer elsewhere: only the first is 'near'
  assert.deepEqual(W.score('llama', 'hello'), ['near', 'near', 'miss', 'miss', 'miss']);
  assert.deepEqual(W.score('lolly', 'hello'), ['miss', 'near', 'right', 'right', 'miss']);
});

test('keyboard keeps the best mark of each letter', () => {
  const m = W.letterMarks(['trace', 'crate'], 'crate');
  assert.equal(m.t, 'right');
  assert.equal(m.c, 'right');
  assert.equal(W.letterMarks(['quiet'], 'crate').q, 'miss');
});

test('status and guess checks', () => {
  assert.equal(W.status([], 'crate'), 'playing');
  assert.equal(W.status(['trace', 'crate'], 'crate'), 'won');
  assert.equal(W.status(Array(6).fill('trace'), 'crate'), 'lost');
  assert.equal(W.rejectGuess('cra', [], 'crate'), 'Pas assez de lettres');
  assert.equal(W.rejectGuess('xqzzt', [], 'crate'), 'Mot inconnu');
  assert.equal(W.rejectGuess('crate', ['crate'], 'crate'), 'Cette grille est terminée');
  assert.equal(W.rejectGuess('trace', [], 'crate'), null);
});

test('month grid starts on Sunday', () => {
  const weeks = W.monthGrid(2026, 1); // Jan 1 2026 is a Thursday
  assert.deepEqual(weeks[0], [null, null, null, null, '2026-01-01', '2026-01-02', '2026-01-03']);
  assert.ok(weeks.every((w) => w.length === 7));
  assert.equal(weeks.flat().filter(Boolean).length, 31);
});

test('stats: wins, distribution and streaks of solved days', () => {
  const win = (key, n) => {
    const a = W.answerFor(key);
    return { guesses: [...Array(n - 1).fill(a === 'crane' ? 'trace' : 'crane'), a] };
  };
  const loss = (key) => ({ guesses: Array(6).fill(W.answerFor(key) === 'crane' ? 'trace' : 'crane') });
  const days = {
    '2026-12-08': win('2026-12-08', 3),
    '2026-12-09': loss('2026-12-09'),
    '2026-12-10': win('2026-12-10', 4),
    '2026-12-11': win('2026-12-11', 2),
    '2026-03-01': win('2026-03-01', 4),
    '2026-03-02': win('2026-03-02', 1),
    '2026-03-03': win('2026-03-03', 5),
    '2026-05-05': { guesses: ['crane'] }, // started, not finished: not played yet
    junk: { guesses: [] },
  };
  const s = W.stats(days, '2026-12-12');
  assert.equal(s.played, 7);
  assert.equal(s.won, 6);
  assert.equal(s.winPct, 86);
  assert.equal(s.streak, 2); // Dec 10, 11 (today not solved yet)
  assert.equal(s.maxStreak, 3); // Mar 1-3
  assert.deepEqual(s.dist, [1, 1, 1, 2, 1, 0]);
  assert.equal(W.dayResult(days, '2026-05-05'), 'playing');
  assert.equal(W.dayResult(days, '2026-05-06'), null);
  assert.equal(W.stats(days, '2026-12-14').streak, 0);
});

test('share text shows the grid, not the word', () => {
  const a = W.answerFor('2026-01-01');
  const text = W.shareText('2026-01-01', ['crane', a]);
  assert.match(text, /^Wordy EN #1 2\/6\n/);
  assert.match(W.shareText('2026-01-01', [W.answerFor('2026-01-01', 'fr')], 'fr'), /^Wordy FR #1 1\/6\n/);
  assert.ok(!text.toLowerCase().includes(a));
  assert.equal(text.split('\n')[2], '🟦🟦🟦🟦🟦');
});

test('letters in their right spot are kept for the next row', () => {
  const locked = W.lockedLetters(['crane', 'slate'], 'stale');
  assert.deepEqual(locked, ['s', null, 'a', null, 'e']);
  assert.equal(W.freeSlots(locked), 2);
  assert.deepEqual(W.fillRow('', locked), ['s', '', 'a', '', 'e']);
  assert.deepEqual(W.fillRow('t', locked), ['s', 't', 'a', '', 'e']);
  assert.equal(W.fillRow('tl', locked).join(''), 'stale');
  assert.deepEqual(W.lockedLetters([], 'stale'), [null, null, null, null, null]);
});
