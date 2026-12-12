#!/usr/bin/env python3
"""Wordy: build the answer list and the guess list. RUN ONCE: the output is frozen.

site/games/wordy/words.js holds ANSWERS in day order (ANSWERS[0] is 2026-01-01).
Re-running this script would reshuffle every puzzle, past ones included, and change
the word players already solved. It refuses to overwrite words.js unless --force.
To fix one bad answer later, edit that one word in words.js by hand (same position).

Sources (both free to use):
  - the system dictionaries: /usr/share/dict/{american,british}-english and aspell's
    en word lists (SCOWL, Ubuntu packages wamerican, wbritish, aspell-en)
  - ENABLE (public domain): https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt
Ranking: word frequency from the `wordfreq` Python package (pip install wordfreq).

Answers: the 5000 most frequent words found in both a dictionary and ENABLE (plus a
few modern words), minus BLOCK. They are dealt in two tiers: the 3500 most common
words, shuffled, come first (days 1-3500, until late 2035), then the rarer 1500.
Guesses: every five-letter word of every source, minus SLURS.

Usage: python3 scripts/make-wordy-words.py path/to/enable1.txt [--force]
"""

import gzip
import random
import re
import subprocess
import sys
from pathlib import Path

from wordfreq import zipf_frequency

OUT = Path(__file__).resolve().parent.parent / 'site/games/wordy/words.js'
N_ANSWERS = 5000
TIER_A = 3500
SEED = 20260101

FIVE = re.compile(r'^[a-z]{5}$')

# Never accepted, not even as a guess.
SLURS = set('''
negro nigga kikes micks dykes fagot gooks spics squaw chink coons kraut dagos twink
homos raper wanks sambo
'''.split())

# Fine as guesses, never an answer: crude, sexual, violent, names, abbreviations,
# slang spellings, Roman numerals, religious or political names.
BLOCK = SLURS | set('''
bitch pussy penis boobs fucks whore sperm asses horny dicks cocks shits prick porno
dildo semen kinky cunts shite nudes boner sluts farts titty milfs vulva labia pubes
pubic twats hymen clits turds booby panty arsed arses butts sexed booty busty pervs
poofs poncy ponce bimbo hussy craps pimps dicky fanny willy dongs nooky bonks boink
puked pukes vomit feces fecal urine enema rapes raped lynch jihad gypsy gipsy paddy
moron idiot retch slurs taser bigot nazis kinda gonna wanna gotta outta lemme dunno
gimme whats sorta innit altho yeahs youse
trump china japan smith peter harry jimmy roger maria billy terry bobby romeo kylie
lilly sally molly jenny homer johns hogan sonny waldo bundy hanks welch hicks frank
randy patty dolly holly teddy texas paris louis henry jones lewis kelly jerry laura
perry tommy nancy ralph colin jesse logan calif xerox yahoo welsh dutch wales roman
bible torah allah popes rabbi mecca psalm
assoc illus contd equiv instr hdqrs ioctl xterm stdio xrefs sysop suppl multi inter
supra versa trans intel admin promo intro hyper ultra micro macro pubis
'''.split())

# Modern words some dictionaries lack, allowed as answers.
MODERN = set('email emoji inbox login blogs memes vocab bling bicep paleo folic stent manga'.split())


def words_of(lines):
    return {w for w in (l.strip() for l in lines) if FIVE.match(w)}


def system_words():
    ws = set()
    for f in ('/usr/share/dict/american-english', '/usr/share/dict/british-english'):
        ws |= words_of(Path(f).read_text(errors='ignore').splitlines())
    for f in sorted(Path('/usr/share/aspell').glob('en-*.cwl.gz')):
        raw = subprocess.run(['precat'], input=gzip.open(f).read(), capture_output=True).stdout
        ws |= words_of(raw.decode('latin-1').splitlines())
    return ws


def js_list(words, per_line=12):
    rows = [', '.join(f"'{w}'" for w in words[i : i + per_line]) for i in range(0, len(words), per_line)]
    return '\n'.join(f'  {r},' for r in rows)


def main():
    args = [a for a in sys.argv[1:] if a != '--force']
    if len(args) != 1:
        sys.exit(__doc__)
    if OUT.exists() and '--force' not in sys.argv:
        sys.exit(f'{OUT} exists: re-running would change every puzzle. Use --force only before release.')

    dicts = system_words()
    enable = words_of(Path(args[0]).read_text().splitlines())

    candidates = ((dicts & enable) | (MODERN & dicts)) - BLOCK
    ranked = sorted(candidates, key=lambda w: (-zipf_frequency(w, 'en'), w))[:N_ANSWERS]
    rng = random.Random(SEED)
    tier_a, tier_b = ranked[:TIER_A], ranked[TIER_A:]
    rng.shuffle(tier_a)
    rng.shuffle(tier_b)
    answers = tier_a + tier_b
    assert len(answers) == N_ANSWERS == len(set(answers))

    guesses = sorted((dicts | enable) - SLURS - set(answers))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        f"""// Wordy: the words. Generated once by scripts/make-wordy-words.py, then FROZEN.
//
// ANSWERS is in day order: ANSWERS[0] is the puzzle of 2026-01-01, ANSWERS[1] of
// 2026-01-02, and so on. Never reorder, insert or delete: that would change the word
// of days people have already played. To fix one bad answer, replace it in place.
// tests/wordy.test.mjs pins the length and a few known days.
//
// GUESSES holds the other accepted words (an answer is always accepted too).

export const ANSWERS = [
{js_list(answers)}
];

export const GUESSES = [
{js_list(guesses)}
];
"""
    )
    print(f'{len(answers)} answers, {len(guesses)} extra guesses -> {OUT}')
    print('last tier A word rank zipf:', zipf_frequency(ranked[TIER_A - 1], 'en'), ranked[TIER_A - 1])
    print('last answer zipf:', zipf_frequency(ranked[-1], 'en'), ranked[-1])


if __name__ == '__main__':
    main()
