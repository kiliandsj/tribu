// Géographie : cartes proposées, niveaux et points, communs au serveur et à l'interface.
export const THEMES = [['reg', 'Régions'], ['dep', 'Départements'], ['riv', 'Fleuves'], ['city', 'Villes']];
export const QUIZZES = [ // name : nom complet ; short : choix à l'intérieur du thème
  { id: 'reg', name: 'Les régions', layer: 'reg', count: 18, xp: 20 },
  { id: 'dep20', name: '20 départements', short: 'Vingt au hasard', layer: 'dep', count: 20, xp: 25 },
  { id: 'dep', name: 'Tous les départements', short: 'Les 101', layer: 'dep', count: 101, xp: 100 },
  { id: 'riv', name: 'Les fleuves', short: 'Les 12 fleuves', layer: 'riv', count: 12, xp: 15, big: true },
  { id: 'riv31', name: 'Fleuves et rivières', short: 'Avec les rivières', layer: 'riv', count: 31, xp: 40 },
  { id: 'city', name: '20 grandes villes', short: 'Les 20 plus grandes', layer: 'city', count: 20, xp: 25, big: true },
  { id: 'city60', name: '60 villes', short: 'Soixante villes', layer: 'city', count: 60, xp: 70 },
];
export const MODES = [
  { id: 'facile', name: 'Découverte', factor: .8, desc: 'Ce que tu trouves reste affiché sur la carte.' },
  { id: 'normal', name: 'Classique', factor: 1, desc: 'La carte redevient vierge après chaque réponse.' },
  { id: 'expert', name: 'Sans frontières', factor: 1.3, desc: 'Seul le contour de la France est visible.' },
];
export const POINTS = [100, 50, 25, 0]; // selon le nombre d'erreurs avant de trouver
// Villes : 100 points à moins de 20 km, puis le score baisse avec la distance (69 à 50 km, 37 à 100 km, 11 à 200 km).
export const NEAR = 20, FAR = 100, cityPoints = km => km <= NEAR ? 100 : Math.round(100 * Math.exp((NEAR - km) / 80));
