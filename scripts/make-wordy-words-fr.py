#!/usr/bin/env python3
"""Wordy en français : liste des réponses et des essais acceptés. À LANCER UNE FOIS : le résultat est figé.

site/games/wordy/words-fr.js holds ANSWERS in day order (ANSWERS[0] is 2026-01-01), like
words.js for English. Re-running this script would reshuffle every French puzzle, past ones
included. It refuses to overwrite words-fr.js unless --force. To fix one bad answer later,
edit that one word in words-fr.js by hand (same position).

Source: Lexique 3.83 (New, Pallier et al., CC BY-SA 4.0), http://www.lexique.org/
  curl -O http://www.lexique.org/databases/Lexique383/Lexique383.tsv
Words are written without accents (é -> e, œ -> oe) so the A-Z keyboard can type them;
two words that only differ by their accents become one.

Answers: base forms only (a noun or adjective in its masculine singular, a verb in the
infinitive, an adverb), ranked by frequency (mean of films and books), minus BLOCK, the
1500 most frequent. They are dealt in two tiers: the 1000 most common, shuffled, first
(days 1-1000), then the other 500, shuffled. After 1500 days the list starts over.
Guesses: every five-letter form in Lexique (plurals, feminines, conjugations).

Usage: python3 scripts/make-wordy-words-fr.py path/to/Lexique383.tsv [--force]
"""

import csv
import random
import re
import sys
import unicodedata
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'site/games/wordy/words-fr.js'
N_ANSWERS = 1500
TIER_A = 1000
SEED = 20260101

FIVE = re.compile(r'^[a-z]{5}$')

# Never an answer (still accepted as a guess): crude, sexual, slurs, names, religion,
# politics, plain English words, function words, rare slang.
BLOCK = set('''
merde chier pisse baise porno penis urine vagin vulve bitte salop squaw negre negro boche
clito hymen pubis catin garce gonze ducon peter fesse etron cucul chiee foutu nique tapin
orgie boxon hasch rital bicot fatma giton gitan
arabe jesus islam coran rabbi reich judas satan catho druze sioux masai
louis jenny jules fritz lebel venus oscar penny paros jerez vichy
break round media group crack scoop clean tweed house speed light shoot loser black spray
strip glass party trust class funky stone drink water green lover model cheap cross block
phone moose stout quite smash twist swing crawl creek drive staff dixie stick sulky wharf
flush nurse
quant parce ledit encor voire
zanzi pogne mollo furax gnouf lardu zelle trepe joice nanan caoua dirlo bitos bonir plouk
liron goldo mataf gadjo goder comac pongo sahib layon phono papet surin mitan julot cador
jaffe cagna
'''.split())


def plain(word):
    """Lower case, without accents: 'Cœur' -> 'coeur'."""
    w = word.lower().replace('œ', 'oe').replace('æ', 'ae')
    return ''.join(c for c in unicodedata.normalize('NFD', w) if unicodedata.category(c) != 'Mn')


def freq(row):
    return (float(row['freqfilms2'] or 0) + float(row['freqlivres'] or 0)) / 2


def is_base(row):
    if row['ortho'] != row['lemme']:
        return False
    cg = row['cgram']
    if cg in ('NOM', 'ADJ'):
        return row['nombre'] != 'p'
    if cg == 'VER':
        return 'inf' in row['infover']
    return cg == 'ADV'


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if len(args) != 1:
        sys.exit(__doc__)
    if OUT.exists() and '--force' not in sys.argv:
        sys.exit(f'{OUT} exists and is frozen (see the docstring). Use --force to overwrite.')

    guesses = set()
    score = {}
    with open(args[0], encoding='utf-8') as f:
        for row in csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE):
            if not re.fullmatch(r'[^\W\d_]+', row['ortho']):
                continue  # hyphens, apostrophes, spaces
            w = plain(row['ortho'])
            if not FIVE.match(w):
                continue
            guesses.add(w)
            if is_base(row) and w not in BLOCK:
                score[w] = max(score.get(w, 0), freq(row))

    ranked = sorted(score, key=lambda w: (-score[w], w))[:N_ANSWERS]
    rng = random.Random(SEED)
    tier_a, tier_b = ranked[:TIER_A], ranked[TIER_A:]
    rng.shuffle(tier_a)
    rng.shuffle(tier_b)
    answers = tier_a + tier_b
    others = sorted(guesses - set(answers))

    def rows(words):
        return '\n'.join(
            '  ' + ' '.join(f"'{w}'," for w in words[i : i + 12]) for i in range(0, len(words), 12)
        )

    OUT.write_text(
        f"""// Wordy en français : les mots. Generated once by scripts/make-wordy-words-fr.py, then FROZEN.
//
// ANSWERS is in day order: ANSWERS[0] is the French puzzle of 2026-01-01, ANSWERS[1] of
// 2026-01-02, and so on (the list starts over after {len(answers)} days). Never reorder,
// insert or delete: that would change the word of days people have already played. To fix
// one bad answer, replace it in place. tests/wordy.test.mjs pins the length and a few days.
// Words are written without accents (école -> ecole) so the A-Z keyboard can type them.
//
// GUESSES holds the other accepted words (an answer is always accepted too).
// Source: Lexique 3.83, http://www.lexique.org/ (CC BY-SA 4.0).

export const ANSWERS = [
{rows(answers)}
];

export const GUESSES = [
{rows(others)}
];
""",
        encoding='utf-8',
    )
    print(f'{len(answers)} answers, {len(others)} other guesses -> {OUT}')


if __name__ == '__main__':
    main()
