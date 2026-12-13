// The catalogue: every game in La Collection.
// Titles and taglines are shown to players: write them in French.
// Paths are relative to the site root. Each game lives in site/games/<id>/
// and keeps its saves in its own record, tc:game:<id> (see store.js).

export const GAMES = [
  {
    id: 'doubles',
    title: 'Doubles',
    tagline: 'Faites glisser et fusionnez les tuiles identiques. Atteignez 2048.',
    path: 'games/doubles/',
    icon: 'games/doubles/icon.svg',
  },
  {
    id: 'wordy',
    title: 'Wordy',
    tagline: 'Un mot de cinq lettres par jour, en six essais. En français ou en anglais.',
    path: 'games/wordy/',
    icon: 'games/wordy/icon.svg',
  },
  {
    id: 'shapes',
    title: 'Formes',
    tagline: 'Guidez les formes qui tombent pour remplir des lignes. Elles accélèrent à mesure.',
    path: 'games/shapes/',
    icon: 'games/shapes/icon.svg',
  },
  {
    id: 'trios',
    title: 'Trios',
    tagline: 'Alignez trois gemmes pareilles pendant que les colonnes tombent. Les chaînes rapportent gros.',
    path: 'games/trios/',
    icon: 'games/trios/icon.svg',
  },
  {
    id: 'tenfold',
    title: 'Décuple',
    tagline: 'Placez trois pièces à la fois sur une grille de 10×10. Remplissez lignes et colonnes pour les effacer.',
    path: 'games/tenfold/',
    icon: 'games/tenfold/icon.svg',
  },
  {
    id: 'calendula',
    title: 'Calendula',
    tagline: 'Couvrez le calendrier avec les pièces. Ne laissez voir que la date du jour.',
    path: 'games/calendula/',
    icon: 'games/calendula/icon.svg',
  },
  {
    id: 'pagoda',
    title: 'Pagode',
    tagline: 'Retirez les tuiles par paires identiques jusqu\'à vider la pagode.',
    path: 'games/pagoda/',
    icon: 'games/pagoda/icon.svg',
  },
  {
    id: 'quebec',
    title: 'Vieux-Québec',
    tagline: 'Posez les tuiles, bâtissez la vieille ville et placez vos habitants.',
    path: 'games/quebec/',
    icon: 'games/quebec/icon.svg',
  },
  {
    id: 'dice',
    title: 'Dés brillants',
    tagline: 'Six dés, cinq joyaux, un score à battre.',
    path: 'games/dice/',
    icon: 'games/dice/icon.svg',
  },
];
