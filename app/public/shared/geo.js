// Géographie : cartes proposées, niveaux et points, communs au serveur et à l'interface.
export const QUIZZES = [
  { id: 'reg', name: 'Les régions', layer: 'reg', count: 18, xp: 20, desc: '18 régions, outre-mer compris' },
  { id: 'dep20', name: '20 départements', layer: 'dep', count: 20, xp: 25, desc: 'Vingt départements au hasard' },
  { id: 'dep', name: 'Tous les départements', layer: 'dep', count: 101, xp: 100, desc: 'Les 101, d’une traite' },
];
export const MODES = [
  { id: 'facile', name: 'Découverte', factor: .8, desc: 'Ce que tu trouves reste affiché sur la carte.' },
  { id: 'normal', name: 'Classique', factor: 1, desc: 'La carte redevient vierge après chaque réponse.' },
  { id: 'expert', name: 'Sans frontières', factor: 1.3, desc: 'Seul le contour de la France est visible.' },
];
export const POINTS = [100, 50, 25, 0]; // selon le nombre d'erreurs avant de trouver
