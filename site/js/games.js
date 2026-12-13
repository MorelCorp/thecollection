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
  {
    id: 'shapes',
    title: 'Shapes',
    tagline: 'Steer the falling shapes into full rows. They speed up as you clear.',
    path: 'games/shapes/',
    icon: 'games/shapes/icon.svg',
  },
  {
    id: 'trios',
    title: 'Trios',
    tagline: 'Line up three of a kind as the columns fall. Chains score big.',
    path: 'games/trios/',
    icon: 'games/trios/icon.svg',
  },
  {
    id: 'tenfold',
    title: 'Tenfold',
    tagline: 'Place three pieces at a time on a 10×10 grid. Fill rows and columns to clear them.',
    path: 'games/tenfold/',
    icon: 'games/tenfold/icon.svg',
  },
  {
    id: 'calendula',
    title: 'Calendula',
    tagline: 'Cover the calendar with the pieces. Leave only today\'s date showing.',
    path: 'games/calendula/',
    icon: 'games/calendula/icon.svg',
  },
];
