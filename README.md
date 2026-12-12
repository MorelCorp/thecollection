# The Collection

A library of small games that runs as an installable web app (PWA), made for the iPhone.
Games save as you play, work offline, and keep their saves when the app updates.

**Games:** Doubles (slide and merge matching tiles, reach 2048). Wordy (a five-letter
word a day in six tries, the same for everyone; any past day since Jan 1, 2026 can be played).

## Play on an iPhone

1. Open **https://morelcorp.ca/thecollection/** in Safari.
2. Tap Share, then **Add to Home Screen**.

Every push to `main` publishes `site/` there (GitHub Pages, `.github/workflows/pages.yml`).

Saves live on the phone. Removing the app from the home screen deletes them, so use
**Export backup** on the menu first (and **Import backup** to restore).

## Develop

```bash
npm install
npx playwright install webkit chromium
npm run serve      # http://localhost:8080
npm test           # unit tests
npm run test:e2e   # end-to-end on an emulated iPhone
```

See [CLAUDE.md](CLAUDE.md) for how saves, updates and new games work.
