// Courbe commune à tous les jeux et au niveau général : chaque niveau demande 40 XP de plus que le précédent.
export const need = n => 20 * (n - 1) ** 2 + 80 * (n - 1);
export const levelOf = xp => Math.floor(Math.sqrt(4 + Math.max(0, xp) / 20) - 2 + 1e-9) + 1;
export const progress = xp => { const level = levelOf(xp), a = need(level), b = need(level + 1); return { xp, level, into: xp - a, span: b - a, part: (xp - a) / (b - a) }; };
// Rangs du niveau général : [niveau requis, nom].
export const RANKS = [[1, 'Graine'], [4, 'Pousse'], [8, 'Arbuste'], [13, 'Arbre'], [19, 'Chêne'], [26, 'Bosquet'], [34, 'Forêt'], [43, 'Montagne'], [55, 'Étoile']];
export const STEPS = [1, 4, 8, 13, 20, 30]; // paliers des titres propres à chaque jeu
export const rankOf = level => RANKS.findLastIndex(r => level >= r[0]);
export const titleOf = (titles, level) => titles[STEPS.findLastIndex(s => level >= s)];
