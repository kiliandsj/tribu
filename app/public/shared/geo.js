// Géographie : cartes et drapeaux proposés, niveaux et points, communs au serveur et à l'interface.
export const THEMES = [['reg', 'Régions'], ['dep', 'Départements'], ['pre', 'Préfectures'], ['riv', 'Fleuves et lacs'], ['mas', 'Montagnes'], ['city', 'Villes'], ['flag', 'Drapeaux'], ['cap', 'Capitales']];
// name : nom complet ; short : choix à l'intérieur du thème ; map : fichier de données ; zone : sous-thème ; near, fold, far : échelle des distances en km.
const towns = (id, zone, place, scale, more) => [
  { id: id + '20', name: `20 villes ${place}`, short: 'Les 20 principales', zone, map: id, layer: 'city', count: 20, xp: 25, big: true, ...scale, ...more },
  { id: id + '60', name: `60 villes ${place}`, short: 'Soixante villes', zone, map: id, layer: 'city', count: 60, xp: 70, ...scale, ...more }];
// Cours d'eau et lacs d'une zone.
const water = (map, zone, place, all, lakes, short = 'Les 12 principaux') => [
  { id: map + 'r12', name: `12 cours d’eau ${place}`, short, count: 12, xp: 15, big: true, layer: 'riv' }, { id: map + 'r', name: `${all} cours d’eau ${place}`, short: all === 30 ? 'Trente' : 'Vingt', count: all, xp: all === 30 ? 40 : 25, layer: 'riv' },
  ...(lakes ? [{ id: map + 'l', name: `${lakes} lacs ${place}`, short: `Les ${lakes} lacs`, count: lakes, xp: lakes === 20 ? 25 : 12, layer: 'lac' }] : [])].map(q => ({ theme: 'riv', zone, map, plain: true, ...q }));
const flag = (id, name, zone, short, count, xp, more) => ({ id, name, zone, short, count, xp, theme: 'flag', map: 'drapeaux', layer: 'flag', ...more });
// Par continent : vingt au hasard, ou tous. L'Océanie n'a que quatorze pays. Sans Israël ni la Palestine pour les capitales, leur statut étant disputé.
const LANDS = [['eu', 'e', 'Europe', 'd’Europe', 46, 46], ['af', 'a', 'Afrique', 'd’Afrique', 54, 54], ['as', 's', 'Asie', 'd’Asie', 48, 46], ['am', 'n', 'Amérique', 'd’Amérique', 35, 35], ['oc', 'o', 'Océanie', 'd’Océanie', 14, 14]];
const lands = (k, what, layer, all) => LANDS.flatMap(([area, c, zone, of, f, n]) => { const t = layer === 'flag' ? f : n, more = { area, layer, theme: layer }; return [...(t > 20 ? [flag(k + c + '20', `20 ${what} ${of}`, zone, 'Vingt au hasard', 20, 20, more)] : []), flag(k + c, `${all} ${what} ${of}`, zone, `Les ${t}`, t, Math.round(t * .9), more)]; });
// Massifs : ils se touchent sur la carte, comme les régions.
const peaks = (map, zone, name, count, short, xp, more) => ({ id: map + 'm' + count, name, short, zone, map, layer: 'mas', count, xp, plain: true, ...more });
const world = { theme: 'cap', layer: 'cap' };
export const QUIZZES = [
  { id: 'reg', name: 'Les régions', layer: 'reg', count: 18, xp: 20 },
  { id: 'dep20', name: '20 départements', short: 'Vingt au hasard', layer: 'dep', count: 20, xp: 25 },
  { id: 'dep', name: 'Tous les départements', short: 'Les 101', layer: 'dep', count: 101, xp: 100 },
  { id: 'pre20', name: '20 préfectures sur la carte', short: 'Vingt au hasard', layer: 'pre', zone: 'Sur la carte', count: 20, xp: 25 },
  { id: 'pre', name: 'Les préfectures sur la carte', short: 'Les 101', layer: 'pre', zone: 'Sur la carte', count: 101, xp: 100 },
  { id: 'prq20', name: '20 préfectures à nommer', short: 'Vingt au hasard', layer: 'pre', zone: 'À nommer', count: 20, xp: 20, pick: true },
  { id: 'prq', name: 'Les préfectures à nommer', short: 'Les 101', layer: 'pre', zone: 'À nommer', count: 101, xp: 90, pick: true },
  peaks('france', 'France', 'Les grands massifs', 9, 'Les 9 grands massifs', 12),
  peaks('alpes', 'Alpes', '12 massifs des Alpes', 12, 'Les 12 principaux', 15, { big: true }), peaks('alpes', 'Alpes', '22 massifs des Alpes', 22, 'Les 22', 28),
  peaks('pyrenees', 'Pyrénées', '10 massifs des Pyrénées', 10, 'Les 10 massifs', 14),
  peaks('mcentral', 'Massif central', '10 reliefs du Massif central', 10, 'Les 10 principaux', 14, { big: true }), peaks('mcentral', 'Massif central', '16 reliefs du Massif central', 16, 'Les 16', 20),
  peaks('monde', 'Monde', '12 chaînes du monde', 12, 'Douze très grandes', 15, { big: true }), peaks('monde', 'Monde', '30 chaînes du monde', 30, 'Trente', 40),
  { id: 'riv', name: 'Les fleuves', short: 'Les 12 fleuves', layer: 'riv', zone: 'France', count: 12, xp: 15, big: true },
  { id: 'riv31', name: 'Fleuves et rivières', short: 'Avec les rivières', layer: 'riv', zone: 'France', count: 31, xp: 40 },
  { id: 'lac', name: '20 lacs de France', short: 'Les 20 lacs', layer: 'lac', theme: 'riv', zone: 'France', count: 20, xp: 25 },
  ...water('bzh', 'Bretagne', 'de Bretagne', 30, 10), ...water('cda', 'Côtes-d’Armor', 'des Côtes-d’Armor', 20), ...water('iev', 'Ille-et-Vilaine', 'd’Ille-et-Vilaine', 20), ...water('pdl', 'Pays de la Loire', 'des Pays de la Loire', 30),
  ...water('monde', 'Monde', 'du monde', 30, 20, 'Douze très grands').map(q => q.layer === 'riv' ? { ...q, name: q.name.replace('cours d’eau', 'fleuves') } : q),
  { id: 'city', name: '20 grandes villes', short: 'Les 20 plus grandes', layer: 'city', zone: 'France', count: 20, xp: 25, big: true },
  { id: 'city60', name: '60 villes', short: 'Soixante villes', layer: 'city', zone: 'France', count: 60, xp: 70 },
  ...towns('bzh', 'Bretagne', 'de Bretagne', { near: 6, fold: 25, far: 30 }, { edge: 'de la Bretagne' }),
  ...towns('cda', 'Côtes-d’Armor', 'des Côtes-d’Armor', { near: 3, fold: 12, far: 15 }, { bare: true }),
  ...towns('iev', 'Ille-et-Vilaine', 'd’Ille-et-Vilaine', { near: 3, fold: 12, far: 15 }, { bare: true }),
  ...towns('pdl', 'Pays de la Loire', 'des Pays de la Loire', { near: 6, fold: 25, far: 30 }, { edge: 'des Pays de la Loire' }),
  flag('fm20', '20 drapeaux du monde', 'Monde', 'Vingt pays connus', 20, 20, { big: true }),
  flag('fm60', '60 drapeaux du monde', 'Monde', 'Soixante au hasard', 60, 60),
  flag('fm', 'Tous les drapeaux du monde', 'Monde', 'Les 197', 197, 160),
  ...lands('f', 'drapeaux', 'flag', 'Tous les'),
  flag('ff20', '20 drapeaux de France', 'France', 'Les 20 plus connus', 20, 25, { layer: 'ffr', big: true }),
  flag('ff', 'Tous les drapeaux de France', 'France', 'Les 32', 32, 40, { layer: 'ffr' }),
  flag('cm20', '20 capitales du monde', 'Monde', 'Vingt connues', 20, 20, { ...world, big: true }),
  flag('cm60', '60 capitales du monde', 'Monde', 'Soixante au hasard', 60, 60, world),
  flag('cm', 'Toutes les capitales du monde', 'Monde', 'Les 195', 195, 160, world),
  ...lands('c', 'capitales', 'cap', 'Toutes les'),
];
export const quizOf = id => QUIZZES.find(q => q.id === id), themeOf = q => q.theme || q.layer, isFlag = q => q.map === 'drapeaux' || !!q.pick; // isFlag : on choisit ou on écrit un nom, sans toucher la carte
// Les capitales se déduisent des pays : n = capitale, p = pays.
// Les préfectures, des départements : n = préfecture, p = département, c = région, k = couleur.
export const withCapitals = d => { if (d.dep && !d.pre) d.pre = Object.fromEntries(Object.entries(d.dep).map(([id, x]) => [id, { n: x.k, p: x.n, c: x.r, k: x.c, d: x.d }])); if (d.flag && !d.cap) d.cap = Object.fromEntries(Object.entries(d.flag).filter(([, x]) => x.k).map(([id, x]) => [id, { n: x.k, p: x.n, c: x.c, b: x.b }])); return d; };
// Ce qui peut être demandé dans une partie : tout le thème, ou seulement les principaux.
export const poolOf = (data, q) => Object.keys(data[q.layer]).filter(id => { const x = data[q.layer][id]; return (!q.big || x.b) && (!q.area || x.c === q.area); });
export const MODES = [
  { id: 'facile', name: 'Découverte', factor: .8, desc: 'Ce que tu trouves reste affiché sur la carte.' },
  { id: 'normal', name: 'Classique', factor: 1, desc: 'La carte redevient vierge après chaque réponse.' },
  { id: 'expert', name: 'Sans frontières', factor: 1.3, desc: 'Seul le contour de la France est visible.' },
];
const FLAGS = { facile: { desc: 'Quatre noms au choix.' }, normal: { desc: 'Six noms au choix, plus proches les uns des autres.' }, expert: { name: 'Sans choix', desc: 'Écris le nom toi-même. Les accents et les petites fautes ne comptent pas.' } };
// Sans frontières intérieures à cacher : les villes d'un département se jouent « Sans repères » (ni routes, ni rivières), les cours d'eau seulement aux deux premiers niveaux.
export const modesOf = q => isFlag(q) ? MODES.map(m => ({ ...m, ...FLAGS[m.id] })) : q.plain ? MODES.slice(0, 2) : q.bare ? MODES.map(m => m.id === 'expert' ? { ...m, name: 'Sans repères', desc: 'Ni routes, ni rivières : seulement le contour.' } : m) : q.edge ? MODES.map(m => m.id === 'expert' ? { ...m, desc: `Seul le contour ${q.edge} est visible.` } : m) : MODES;
export const POINTS = [100, 50, 25, 0]; // selon le nombre d'erreurs avant de trouver
// Villes : 100 points tout près, puis le score baisse avec la distance. En France : 69 à 50 km, 37 à 100 km, 11 à 200 km.
export const NEAR = 20, FAR = 100, nearOf = q => q?.near ?? NEAR, farOf = q => q?.far ?? FAR, cityPoints = (km, q) => km <= nearOf(q) ? 100 : Math.round(100 * Math.exp((nearOf(q) - km) / (q?.fold ?? 80)));
