// The catalogue: every game in La Collection.
// Titles and taglines are shown to players: write them in French.
// color: the game's own colour (#rrggbb), used to tint its cards in the menu.
// Paths are relative to the site root. Each game lives in site/games/<id>/
// and keeps its saves in its own record, tc:game:<id> (see store.js).

export const GAMES = [
  {
    id: 'doubles',
    title: 'Doubles',
    tagline: 'Faites glisser et fusionnez les tuiles identiques. Atteignez 2048.',
    path: 'games/doubles/',
    icon: 'games/doubles/icon.svg',
    color: '#6d5cff',
  },
  {
    id: 'wordy',
    title: 'Wordy',
    tagline: 'Un mot de cinq lettres par jour, en six essais. En français ou en anglais.',
    path: 'games/wordy/',
    icon: 'games/wordy/icon.svg',
    color: '#4c6fff',
  },
  {
    id: 'shapes',
    title: 'Formes',
    tagline: 'Guidez les formes qui tombent pour remplir des lignes. Elles accélèrent à mesure.',
    path: 'games/shapes/',
    icon: 'games/shapes/icon.svg',
    color: '#2ec4b6',
  },
  {
    id: 'trios',
    title: 'Trios',
    tagline: 'Alignez trois gemmes pareilles pendant que les colonnes tombent. Les chaînes rapportent gros.',
    path: 'games/trios/',
    icon: 'games/trios/icon.svg',
    color: '#ff7a59',
  },
  {
    id: 'tenfold',
    title: 'Décuple',
    tagline: 'Placez trois pièces à la fois sur une grille de 10×10. Remplissez lignes et colonnes pour les effacer.',
    path: 'games/tenfold/',
    icon: 'games/tenfold/icon.svg',
    color: '#ffc145',
  },
  {
    id: 'calendula',
    title: 'Calendula',
    tagline: 'Couvrez le calendrier avec les pièces. Ne laissez voir que la date du jour.',
    path: 'games/calendula/',
    icon: 'games/calendula/icon.svg',
    color: '#ff8a3d',
  },
  {
    id: 'pagoda',
    title: 'Pagode',
    tagline: 'Retirez les tuiles par paires identiques jusqu\'à vider la pagode.',
    path: 'games/pagoda/',
    icon: 'games/pagoda/icon.svg',
    color: '#d9534f',
  },
  {
    id: 'quebec',
    title: 'Vieux-Québec',
    tagline: 'Posez les tuiles, bâtissez la vieille ville et placez vos habitants.',
    path: 'games/quebec/',
    icon: 'games/quebec/icon.svg',
    color: '#3a8f7b',
  },
  {
    id: 'dice',
    title: 'Dés brillants',
    tagline: 'Six dés, cinq joyaux, un score à battre.',
    path: 'games/dice/',
    icon: 'games/dice/icon.svg',
    color: '#c2185b',
  },
];
