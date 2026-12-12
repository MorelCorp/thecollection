// Wordy: page controller. Board, keyboard, date picker, saving.

import * as W from './logic.js';
import { gameStore } from '../../js/store.js';
import { startShell, trackSession } from '../../js/shell.js';

const GAME_ID = 'wordy';

// Saved as tc:game:wordy. Bump `version` and add a migration if this shape changes.
// days: { 'YYYY-MM-DD': { guesses: ['crane', ...], finishedOn?: 'YYYY-MM-DD' } }
const store = gameStore(GAME_ID, {
  version: 1,
  defaults: () => ({ days: {} }),
  migrations: {},
});

const $ = (id) => document.getElementById(id);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const FLIP_MS = 320; // one tile's flip
const STAGGER_MS = 220; // delay between tiles

let save = store.load();
if (!save || typeof save.days !== 'object') save = { days: {} };
let today = W.dayKey();
let current = today;
let typed = '';
let busy = false; // a row is being revealed
let enterQueued = false; // Enter pressed while it was

const persist = () => store.save(save);
const dayOf = (key) => (W.isValidDay(save.days[key]) ? save.days[key] : { guesses: [] });
const answer = () => W.answerFor(current);
const guesses = () => dayOf(current).guesses;
const result = () => W.status(guesses(), answer());
// Letters found in their right spot stay in place on the next row. While a row is
// still flipping over, its letters are not shown on the next one yet.
const locked = () => W.lockedLetters(busy ? guesses().slice(0, -1) : guesses(), answer());
const typedCells = () => W.fillRow(typed, locked());

// ---- Board ------------------------------------------------------------------------

const boardEl = $('board');
const rows = [];
for (let r = 0; r < W.TRIES; r++) {
  const row = document.createElement('div');
  row.className = 'row';
  row.setAttribute('role', 'row');
  const tiles = [];
  for (let c = 0; c < W.LENGTH; c++) {
    const t = document.createElement('div');
    t.className = 'tile';
    t.setAttribute('role', 'gridcell');
    t.style.setProperty('--i', c);
    row.append(t);
    tiles.push(t);
  }
  boardEl.append(row);
  rows.push({ row, tiles });
}

function paintRow(r, word, marks, lock) {
  rows[r].tiles.forEach((t, c) => {
    const ch = word[c] ?? '';
    t.textContent = ch;
    t.classList.toggle('filled', !!ch);
    t.classList.toggle('locked', !!lock?.[c]);
    t.classList.remove('reveal', 'pop', 'win');
    if (marks) t.dataset.mark = marks[c];
    else delete t.dataset.mark;
    t.setAttribute('aria-label', ch ? `${ch.toUpperCase()}${marks ? ' ' + marks[c] : ''}` : 'empty');
  });
}

function renderBoard() {
  const g = guesses();
  for (let r = 0; r < W.TRIES; r++) {
    if (r < g.length) paintRow(r, g[r], W.score(g[r], answer()));
    else if (r === g.length && result() === 'playing') paintTyping();
    else paintRow(r, '');
  }
}

/** The row being typed: locked letters plus what the player typed in the gaps. */
function paintTyping() {
  paintRow(guesses().length, typedCells(), null, locked());
}

// ---- Keyboard ---------------------------------------------------------------------

const keyboardEl = $('keyboard');
const keyEls = {};
for (const line of ['qwertyuiop', 'asdfghjkl', '>zxcvbnm<']) {
  const row = document.createElement('div');
  row.className = 'krow';
  for (const k of line) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'key';
    if (k === '>') {
      b.classList.add('wide');
      b.textContent = 'Enter';
      b.dataset.key = 'Enter';
    } else if (k === '<') {
      b.classList.add('wide');
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 5H9l-6 7 6 7h12zM18 9l-6 6M12 9l6 6"/></svg>';
      b.dataset.key = 'Backspace';
      b.setAttribute('aria-label', 'Delete');
    } else {
      b.textContent = k;
      b.dataset.key = k;
      keyEls[k] = b;
    }
    row.append(b);
  }
  keyboardEl.append(row);
}
keyboardEl.addEventListener('click', (e) => {
  const k = e.target.closest('.key')?.dataset.key;
  if (k) press(k);
});

function renderKeys() {
  const marks = W.letterMarks(guesses(), answer());
  for (const [k, el] of Object.entries(keyEls)) {
    if (marks[k]) el.dataset.mark = marks[k];
    else delete el.dataset.mark;
  }
}

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (e.key === 'Enter' || e.key === 'Backspace' || /^[a-zA-Z]$/.test(e.key)) {
    e.preventDefault();
    press(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  }
});

// Typing goes on while the last row is still flipping over; Enter waits for it.
function press(k) {
  if (result() !== 'playing') return;
  if (k === 'Enter') {
    if (busy) enterQueued = true;
    else submit();
    return;
  }
  enterQueued = false;
  if (k === 'Backspace') typed = typed.slice(0, -1);
  else if (typed.length < W.freeSlots(locked())) {
    typed += k;
    paintTyping();
    const spot = locked().map((l, i) => (l ? -1 : i)).filter((i) => i >= 0)[typed.length - 1];
    if (!reduceMotion.matches) rows[guesses().length].tiles[spot].classList.add('pop');
    return;
  }
  paintTyping();
}

function submit() {
  const g = guesses();
  const word = typedCells().join('');
  const why = W.rejectGuess(word, g, answer());
  if (why) {
    toast(why);
    shake(rows[g.length].row);
    return;
  }
  const day = { ...dayOf(current), guesses: [...g, word] };
  typed = '';
  if (W.status(day.guesses, answer()) !== 'playing') day.finishedOn = W.dayKey();
  save.days[current] = day;
  persist();
  reveal(day.guesses.length - 1);
}

function reveal(r) {
  const g = guesses();
  paintRow(r, g[r], W.score(g[r], answer()));
  const done = () => {
    busy = false;
    delete boardEl.dataset.busy;
    // Letters typed during the flip move around the newly locked ones.
    typed = typed.slice(0, W.freeSlots(locked()));
    if (result() === 'playing') paintTyping();
    renderKeys();
    renderResult(true);
    if (enterQueued) {
      enterQueued = false;
      press('Enter');
    }
  };
  if (reduceMotion.matches) return done();
  busy = true;
  boardEl.dataset.busy = '';
  rows[r].tiles.forEach((t) => t.classList.add('reveal'));
  setTimeout(done, FLIP_MS + STAGGER_MS * (W.LENGTH - 1) + 60);
}

function shake(el) {
  el.classList.remove('shake');
  void el.offsetWidth; // restart the animation
  el.classList.add('shake');
}

let toastTimer;
function toast(text, ms = 1600) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// ---- Result -------------------------------------------------------------------------

const PRAISE = ['First try!', 'Sharp!', 'Nicely done', 'Solid', 'Got it', 'Close call'];

function renderResult(justFinished = false) {
  const r = result();
  const done = r !== 'playing';
  $('result').hidden = !done;
  keyboardEl.hidden = done;
  if (!done) return;
  const g = guesses();
  const s = W.stats(save.days, today);
  if (r === 'won') {
    $('result-title').textContent = PRAISE[g.length - 1];
    $('result-text').textContent = `Solved in ${g.length}/${W.TRIES}. Streak: ${s.streak}.`;
  } else {
    $('result-title').textContent = `The word was ${answer().toUpperCase()}`;
    $('result-text').textContent = `Better luck next time. Streak: ${s.streak}.`;
  }
  if (current === today) $('result-text').textContent += ` Next puzzle in ${untilMidnight()}.`;
  if (justFinished && r === 'won' && !reduceMotion.matches) {
    rows[g.length - 1].tiles.forEach((t) => t.classList.add('win'));
  }
}

function untilMidnight() {
  const now = new Date();
  const mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const min = Math.ceil((mid - now) / 60000);
  return min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`;
}

$('share').addEventListener('click', async () => {
  const text = W.shareText(current, guesses());
  try {
    if (navigator.share) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      toast('Copied to the clipboard');
    }
  } catch (e) {
    if (e?.name !== 'AbortError') toast('Could not share');
  }
});
$('other-day').addEventListener('click', () => openCalendar());

// ---- Date -----------------------------------------------------------------------------

const narrow = matchMedia('(max-width: 400px)');
const longDate = (key, short = false) =>
  new Date(`${key}T12:00:00`).toLocaleDateString('en-US', {
    weekday: short ? 'short' : 'long',
    month: short ? 'short' : 'long',
    day: 'numeric',
    year: 'numeric',
  });

function renderDate() {
  $('date-num').textContent = `Puzzle #${W.puzzleNumber(current)}${current === today ? ' · Today' : ''}`;
  $('date-text').textContent = longDate(current, narrow.matches);
  $('prev-day').disabled = current <= W.FIRST_DAY;
  $('next-day').disabled = current >= today;
}

function goTo(key) {
  if (!W.isPlayable(key, today) || busy) return;
  if (key !== current) typed = '';
  current = key;
  render();
}

$('prev-day').addEventListener('click', () => goTo(W.addDays(current, -1)));
$('next-day').addEventListener('click', () => goTo(W.addDays(current, 1)));
$('date-btn').addEventListener('click', () => openCalendar());

// ---- Calendar -------------------------------------------------------------------------

const cal = $('calendar');
let calMonth; // { y, m }

function openCalendar() {
  const [y, m] = current.split('-').map(Number);
  calMonth = { y, m };
  renderCalendar();
  cal.showModal();
}

const monthIndex = ({ y, m }) => y * 12 + m - 1;
const monthOf = (key) => ({ y: +key.slice(0, 4), m: +key.slice(5, 7) });

function renderCalendar() {
  const { y, m } = calMonth;
  $('cal-title').textContent = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  $('cal-prev').disabled = monthIndex(calMonth) <= monthIndex(monthOf(W.FIRST_DAY));
  $('cal-next').disabled = monthIndex(calMonth) >= monthIndex(monthOf(today));
  const grid = $('cal-grid');
  grid.replaceChildren();
  for (const week of W.monthGrid(y, m)) {
    for (const key of week) {
      const cell = document.createElement(key ? 'button' : 'span');
      cell.className = 'cal-day';
      if (key) {
        cell.type = 'button';
        cell.dataset.day = key;
        cell.textContent = Number(key.slice(8));
        const res = W.dayResult(save.days, key);
        if (res) cell.classList.add(res);
        if (key === today) cell.classList.add('today');
        if (key === current) cell.classList.add('current');
        cell.disabled = !W.isPlayable(key, today);
        cell.setAttribute('aria-label', `${longDate(key)}${res ? ', ' + { won: 'solved', lost: 'missed', playing: 'started' }[res] : ''}`);
      }
      grid.append(cell);
    }
  }
}

$('cal-grid').addEventListener('click', (e) => {
  const key = e.target.closest('.cal-day[data-day]')?.dataset.day;
  if (key && W.isPlayable(key, today)) {
    cal.close();
    goTo(key);
  }
});
const stepMonth = (n) => {
  const i = monthIndex(calMonth) + n;
  calMonth = { y: Math.floor(i / 12), m: (i % 12) + 1 };
  renderCalendar();
};
$('cal-prev').addEventListener('click', () => stepMonth(-1));
$('cal-next').addEventListener('click', () => stepMonth(1));
$('cal-today').addEventListener('click', () => {
  cal.close();
  goTo(today);
});

// ---- Stats ----------------------------------------------------------------------------

const statsEl = $('stats');
function openStats() {
  const s = W.stats(save.days, today);
  $('stat-row').innerHTML = [
    [s.played, 'Played'],
    [s.winPct, 'Win %'],
    [s.streak, 'Streak'],
    [s.maxStreak, 'Best streak'],
  ]
    .map(([n, l]) => `<div class="stat"><span class="stat-n">${n}</span><span class="stat-l">${l}</span></div>`)
    .join('');
  const top = Math.max(1, ...s.dist);
  const mine = result() === 'won' ? guesses().length : 0;
  $('dist').innerHTML = s.dist
    .map(
      (n, i) => `<div class="dist-row"><span>${i + 1}</span>
        <span class="dist-bar${i + 1 === mine ? ' mine' : ''}" style="--w:${Math.max(8, (100 * n) / top)}%">${n}</span></div>`,
    )
    .join('');
  statsEl.showModal();
}
$('stats-btn').addEventListener('click', openStats);

// Close a sheet with its Close button or by tapping outside it.
for (const d of [cal, statsEl]) {
  d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-close]')) d.close();
  });
}

// ---- Help ------------------------------------------------------------------------------

/** A sample row for the help: `marks` gives one mark per letter, '' for a plain tile. */
const example = (word, marks) =>
  `<div class="ex-row" aria-hidden="true">${[...word]
    .map((ch, i) =>
      marks[i] === 'locked'
        ? `<div class="tile filled locked">${ch}</div>`
        : `<div class="tile filled"${marks[i] ? ` data-mark="${marks[i]}"` : ''}>${ch}</div>`,
    )
    .join('')}</div>`;

function helpHtml() {
  return `<p>Find the <strong>word of the day</strong> in ${W.TRIES} tries. Type any five-letter
    word and press <strong>Enter</strong>. After each guess the tiles change colour:</p>
    ${example('spark', ['right', '', '', '', ''])}
    <p><strong>Blue</strong>: S is in the word, in the right spot.</p>
    ${example('mouse', ['', '', 'near', '', ''])}
    <p><strong>Orange</strong>: U is in the word, but in another spot.</p>
    ${example('child', ['', '', 'miss', '', ''])}
    <p><strong>Grey</strong>: I is not in the word.</p>
    <p>A letter can be in the word more than once. The keyboard shows the same colours, so you
    can see which letters are left.</p>
    ${example('stair', ['locked'])}
    <p>Letters found in their right spot stay there on the next lines (blue outline), so you
    only type the other four.</p>
    <h3>One puzzle a day</h3>
    <p>Everyone gets the same word on the same date, and a new one comes at midnight. Tap the
    date (or ‹ ›) to play any past day since January 1, 2026. In the calendar:
    <span class="cal-day won">5</span> solved, <span class="cal-day lost">6</span> missed,
    <span class="cal-day playing">7</span> started.</p>`;
}

// ---- Page -----------------------------------------------------------------------------

function render() {
  renderDate();
  renderBoard();
  renderKeys();
  renderResult();
}

// The page can stay open past midnight (iOS keeps PWAs alive): pick up the new day.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const now = W.dayKey();
  if (now === today) return;
  const wasToday = current === today;
  today = now;
  // Move on to the new puzzle, unless yesterday's is half played.
  if (wasToday && (guesses().length === 0 || result() !== 'playing')) {
    current = today;
    typed = '';
  }
  render();
});

render();
trackSession(GAME_ID);
startShell({ beforeReload: persist, help: { title: 'How to play Wordy', html: helpHtml() } });
