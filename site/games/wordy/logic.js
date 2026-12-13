// Wordy: the rules, with no DOM. One puzzle per calendar day, the same for everyone.
//
// Days are 'YYYY-MM-DD' strings in the player's local calendar. Day 1 (puzzle #1) is
// 2026-01-01; the word of day n is ANSWERS[n - 1] of the chosen language's list (wrapping
// after 5000 days in English, 1500 in French). Past days can be played, future days cannot.
//
// Two languages, two frozen word lists: 'fr' (words-fr.js) and 'en' (words.js). Functions
// that depend on the word take the language last; it defaults to 'en'.

import * as EN from './words.js';
import * as FR from './words-fr.js';

export const LENGTH = 5;
export const TRIES = 6;
export const FIRST_DAY = '2026-01-01';

const DAY_MS = 86_400_000;
export const LANGS = ['fr', 'en'];
const WORDS = {
  en: { answers: EN.ANSWERS, accepted: new Set([...EN.ANSWERS, ...EN.GUESSES]) },
  fr: { answers: FR.ANSWERS, accepted: new Set([...FR.ANSWERS, ...FR.GUESSES]) },
};
const words = (lang) => WORDS[lang] ?? WORDS.en;

// ---- Calendar -----------------------------------------------------------------

const pad = (n) => String(n).padStart(2, '0');

/** The local calendar day of a Date, as 'YYYY-MM-DD'. */
export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isDayKey(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && keyOfUtc(utcOf(s)) === s;
}

const utcOf = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const keyOfUtc = (ms) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/** The day `n` days after `key` (n may be negative). */
export function addDays(key, n) {
  return keyOfUtc(utcOf(key) + n * DAY_MS);
}

/** Puzzle number of a day: 1 for 2026-01-01. */
export function puzzleNumber(key) {
  return Math.round((utcOf(key) - utcOf(FIRST_DAY)) / DAY_MS) + 1;
}

/** Can this day be played when it is `today`? From day 1 up to today. */
export function isPlayable(key, today) {
  return isDayKey(key) && key >= FIRST_DAY && key <= today;
}

/** The word of a day, in a language. */
export function answerFor(key, lang = 'en') {
  const list = words(lang).answers;
  const n = puzzleNumber(key) - 1;
  return list[((n % list.length) + list.length) % list.length];
}

/** The weeks of a month for a calendar view: arrays of 7 day keys (or null), Sunday first. */
export function monthGrid(year, month /* 1-12 */) {
  const first = `${year}-${pad(month)}-01`;
  const startDow = new Date(utcOf(first)).getUTCDay();
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells = [...Array(startDow).fill(null)];
  for (let d = 1; d <= days; d++) cells.push(`${year}-${pad(month)}-${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

// ---- Guesses ------------------------------------------------------------------

export function isWord(w, lang = 'en') {
  return words(lang).accepted.has(w);
}

/**
 * Colour each letter of a guess: 'right' (right spot), 'near' (in the word, elsewhere)
 * or 'miss'. A letter is marked 'near' only as many times as the answer has it
 * left over after the 'right' ones.
 */
export function score(guess, answer) {
  const marks = Array(LENGTH).fill('miss');
  const left = {};
  for (let i = 0; i < LENGTH; i++) {
    if (guess[i] === answer[i]) marks[i] = 'right';
    else left[answer[i]] = (left[answer[i]] ?? 0) + 1;
  }
  for (let i = 0; i < LENGTH; i++) {
    if (marks[i] !== 'right' && left[guess[i]] > 0) {
      marks[i] = 'near';
      left[guess[i]]--;
    }
  }
  return marks;
}

const RANK = { miss: 1, near: 2, right: 3 };

/** The best mark each letter has had so far, for the keyboard: { a: 'right', ... }. */
export function letterMarks(guesses, answer) {
  const out = {};
  for (const g of guesses) {
    score(g, answer).forEach((m, i) => {
      if (!out[g[i]] || RANK[m] > RANK[out[g[i]]]) out[g[i]] = m;
    });
  }
  return out;
}

/**
 * Letters already found in their right spot, kept in place on the next rows so the
 * player does not type them again: an array of LENGTH, a letter or null per spot.
 */
export function lockedLetters(guesses, answer) {
  const out = Array(LENGTH).fill(null);
  for (const g of guesses) for (let i = 0; i < LENGTH; i++) if (g[i] === answer[i]) out[i] = g[i];
  return out;
}

/** How many letters the player still types in a row with these locked spots. */
export function freeSlots(locked) {
  return locked.filter((l) => !l).length;
}

/** The cells of the row being typed: locked letters in place, typed letters in the gaps. */
export function fillRow(typed, locked) {
  let j = 0;
  return locked.map((l) => l ?? typed[j++] ?? '');
}

/** 'playing', 'won' or 'lost'. */
export function status(guesses, answer) {
  if (guesses.at(-1) === answer) return 'won';
  return guesses.length >= TRIES ? 'lost' : 'playing';
}

/**
 * Check a typed word before it becomes a guess.
 * Returns null if it can be played, or the reason it cannot.
 */
export function rejectGuess(word, guesses, answer, lang = 'en') {
  if (status(guesses, answer) !== 'playing') return 'Cette grille est terminée';
  if (word.length < LENGTH) return 'Pas assez de lettres';
  if (!isWord(word, lang)) return 'Mot inconnu';
  return null;
}

// ---- Saves and stats --------------------------------------------------------------

/** One day's save: { guesses: string[], finishedOn?: dayKey when it was finished }. */
export function isValidDay(d) {
  return (
    d != null &&
    Array.isArray(d.guesses) &&
    d.guesses.length <= TRIES &&
    d.guesses.every((g) => typeof g === 'string' && /^[a-z]{5}$/.test(g))
  );
}

/** A new save: French words, nothing played. */
export function newSave() {
  return { lang: 'fr', days: { fr: {}, en: {} } };
}

/** Save v1 ({ days }, English words only) to v2: those days become the English ones. */
export function migrateV1(old) {
  const days = old && typeof old.days === 'object' && old.days ? old.days : {};
  return { lang: 'fr', days: { fr: {}, en: days } };
}

/** A loaded save made safe to use: a known language and an object of days per language. */
export function cleanSave(s) {
  const out = newSave();
  if (!s || typeof s !== 'object') return out;
  if (LANGS.includes(s.lang)) out.lang = s.lang;
  for (const l of LANGS) {
    const d = s.days?.[l];
    if (d && typeof d === 'object' && !Array.isArray(d)) out.days[l] = d;
  }
  return out;
}

/** Result of a saved day: 'won', 'lost', 'playing' or null (never opened). */
export function dayResult(days, key, lang = 'en') {
  const d = days[key];
  if (!isValidDay(d) || d.guesses.length === 0) return null;
  return status(d.guesses, answerFor(key, lang));
}

/**
 * Stats over every saved day.
 * Streaks count calendar days in a row that were solved (whenever they were played).
 * The current streak ends today, or yesterday if today is not solved yet.
 */
export function stats(days, today, lang = 'en') {
  const dist = Array(TRIES).fill(0);
  let played = 0;
  let won = 0;
  const solved = new Set();
  for (const key of Object.keys(days)) {
    if (!isDayKey(key)) continue;
    const r = dayResult(days, key, lang);
    if (r === 'won') {
      played++;
      won++;
      dist[days[key].guesses.length - 1]++;
      solved.add(key);
    } else if (r === 'lost') played++;
  }
  let maxStreak = 0;
  for (const key of solved) {
    if (solved.has(addDays(key, -1))) continue; // not the start of a run
    let n = 1;
    while (solved.has(addDays(key, n))) n++;
    maxStreak = Math.max(maxStreak, n);
  }
  let streak = 0;
  let k = solved.has(today) ? today : addDays(today, -1);
  while (solved.has(k)) {
    streak++;
    k = addDays(k, -1);
  }
  return { played, won, winPct: played ? Math.round((100 * won) / played) : 0, streak, maxStreak, dist };
}

const SQUARE = { right: '🟦', near: '🟧', miss: '⬛' };

/** Text to share a finished puzzle, without giving the word away. */
export function shareText(key, guesses, lang = 'en') {
  const answer = answerFor(key, lang);
  const r = status(guesses, answer);
  const tries = r === 'won' ? guesses.length : 'X';
  const grid = guesses.map((g) => score(g, answer).map((m) => SQUARE[m]).join('')).join('\n');
  return `Wordy ${lang.toUpperCase()} #${puzzleNumber(key)} ${tries}/${TRIES}\n${grid}`;
}
