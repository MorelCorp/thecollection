// The catalogue: every game in The Collection.
// Paths are relative to the site root. Each game lives in site/games/<id>/
// and keeps its saves in its own record, tc:game:<id> (see store.js).

export const GAMES = [
  {
    id: 'doubles',
    title: 'Doubles',
    tagline: 'Slide and merge matching tiles. Reach 2048.',
    path: 'games/doubles/',
    icon: 'games/doubles/icon.svg',
  },
  {
    id: 'wordy',
    title: 'Wordy',
    tagline: 'One five-letter word a day, six tries. Play any day since Jan 1, 2026.',
    path: 'games/wordy/',
    icon: 'games/wordy/icon.svg',
  },
];
