# The Collection

A library of small games that runs as an installable web app (PWA), made for the iPhone.
Games save as you play, work offline, and keep their saves when the app updates.

The app is in French (it shows as **La Collection**).

**Games:** Doubles (slide and merge matching tiles, reach 2048). Wordy (a five-letter
word a day in six tries, the same for everyone, in French or English; any past day since
Jan 1, 2026 can be played). Formes (falling shapes, fill rows). Trios (falling gem stacks,
line up three). Décuple (place pieces on a 10×10 grid, clear lines). Calendula (cover a
calendar with ten pentominoes, leaving today's date). Pagode (mahjong-style solitaire: clear
a stacked layout by pairs; a daily deal and free play, with our own tiles or classic ones). Vieux-Québec (tile-laying: build old
Québec City tile by tile, claim streets, walled quarters, churches and farms; solo or
against the computer). Dés brillants (roll six gem dice, mark them on a sheet of five zones
and chain bonuses; solo, beat your best).

## Play on an iPhone

1. Open **https://morelcorp.ca/thecollection/** in Safari.
2. Tap Share, then **Add to Home Screen**.

Every push to `main` publishes `site/` there (GitHub Pages, `.github/workflows/pages.yml`).

Saves live on the phone. Removing the app from the home screen deletes them, so use
**Exporter une sauvegarde** on the menu first (and **Importer une sauvegarde** to restore).

## Develop

```bash
npm install
npx playwright install webkit chromium
npm run serve      # http://localhost:8080
npm test           # unit tests
npm run test:e2e   # end-to-end on an emulated iPhone
```

See [AGENTS.md](AGENTS.md) (instructions for coding agents; `CLAUDE.md` imports it) for how
saves, updates, French text and new games work.
