// Géographie : cartes et drapeaux proposés, niveaux et points, communs au serveur et à l'interface.
export const THEMES = [['pay', 'Pays'], ['reg', 'Régions'], ['dep', 'Départements'], ['pre', 'Préfectures'], ['city', 'Villes'], ['cap', 'Capitales'], ['flag', 'Drapeaux'], ['riv', 'Fleuves et lacs'], ['mer', 'Mers et détroits'], ['mas', 'Montagnes'], ['som', 'Sommets'], ['lit', 'Îles et littoral'], ['des', 'Déserts'], ['mon', 'Sites et monuments'], ['duel', 'Duels']];
// À l'accueil, huit familles : on choisit un thème, puis une zone, puis les réglages.
export const FAMILIES = [
  { id: 'pays', name: 'Pays et régions', parts: [['Régions et départements', ['reg', 'dep']], ['Pays', ['pay']]] },
  { id: 'villes', name: 'Villes et capitales', parts: [['Villes', ['city']], ['Préfectures', ['pre']], ['Capitales', ['cap']]] },
  { id: 'drapeaux', name: 'Drapeaux', parts: [['', ['flag']]] },
  { id: 'eaux', name: 'Fleuves et lacs', parts: [['', ['riv']]] },
  { id: 'mers', name: 'Mers et littoral', parts: [['Îles, caps et baies', ['lit']], ['Mers et détroits', ['mer']]] },
  { id: 'reliefs', name: 'Montagnes et déserts', parts: [['Massifs et chaînes', ['mas']], ['Sommets', ['som']], ['Déserts', ['des']]] },
  { id: 'sites', name: 'Sites et monuments', parts: [['', ['mon']]] },
  { id: 'duels', name: 'Duels', parts: [['', ['duel']]] },
];
export const familyOf = q => FAMILIES.find(f => f.parts.some(p => p[1].includes(themeOf(q))));
// Le nom d'une zone : « Europe », « Monde entier », ou le thème lui-même quand il n'a qu'une carte.
export const zoneOf = q => { const t = themeOf(q); return t === 'reg' ? 'Régions' : t === 'dep' ? 'Départements' : t === 'pay' && q.zone === 'Monde' ? 'Les plus grands' : q.zone === 'Monde' ? 'Monde entier' : q.zone || ''; };
// Thèmes joués à l'épingle : on pose, on ajuste, on valide, et le score dépend de la distance.
const PINNED = ['city', 'som', 'mon', 'lit', 'det']; export const isPin = q => PINNED.includes(q?.layer ?? q);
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
// Pays à toucher : par continent, ou les plus grands sur la carte du monde.
const nations = (map, zone, of, n, xp) => [...(n > 24 ? [{ id: map + 'p20', name: `20 pays ${of}`, short: 'Vingt au hasard', zone, map, layer: 'pay', count: 20, xp: 20, edge: 'du continent' }] : []), { id: map + 'p', name: `Tous les pays ${of}`, short: `Les ${n}`, zone, map, layer: 'pay', count: n, xp, edge: 'du continent' }];
const FAR_OFF = { near: 250, fold: 900, far: 1000, edge: 'des continents', map: 'pays', zone: 'Monde' }, SHORE = { near: 6, fold: 25, far: 30, edge: 'de la Bretagne', map: 'bzh', zone: 'Bretagne' };
// Une série d'épingles : les plus connues, puis toutes.
const spots = (id, layer, what, known, all, more) => [{ id: id + 'a', name: `${known} ${what}`, short: `Les ${known} plus connus`, layer, count: known, xp: Math.round(known * 1.2), big: true, zone: 'France', ...more }, { id: id + 'b', name: `${all} ${what}`, short: `Les ${all}`, layer, count: all, xp: Math.round(all * 1.3), zone: 'France', ...more }];
const duels = (zone, z, name) => [{ id: `du${z || 'x'}10`, name: `10 duels${name}`, short: 'Dix', zone, count: 10, xp: 8 }, { id: `du${z || 'x'}20`, name: `20 duels${name}`, short: 'Vingt', zone, count: 20, xp: 16 }].map(q => ({ theme: 'duel', layer: 'duel', map: 'duel', duel: true, z, ...q }));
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
  { id: 'mop20', name: '20 pays connus', short: 'Vingt pays connus', zone: 'Monde', map: 'pays', layer: 'pay', count: 20, xp: 20, big: true, edge: 'des continents' },
  { id: 'mop', name: 'Les 60 plus grands pays', short: 'Les 60 plus grands', zone: 'Monde', map: 'pays', layer: 'pay', count: 60, xp: 65, edge: 'des continents' },
  ...nations('europe', 'Europe', 'd’Europe', 46, 46), ...nations('afrique', 'Afrique', 'd’Afrique', 54, 54), ...nations('asie', 'Asie', 'd’Asie', 48, 48), ...nations('amnord', 'Amérique du Nord', 'd’Amérique du Nord, centrale et des Caraïbes', 23, 25), ...nations('amsud', 'Amérique du Sud', 'd’Amérique du Sud', 12, 12), ...nations('oceanie', 'Océanie', 'd’Océanie', 14, 16),
  ...spots('sof', 'som', 'sommets de France', 16, 30), ...spots('sow', 'som', 'sommets du monde', 13, 30, FAR_OFF),
  ...spots('mof', 'mon', 'sites de France', 15, 30), ...spots('mow', 'mon', 'sites du monde', 16, 30, FAR_OFF),
  ...spots('lif', 'lit', 'îles, caps et baies de France', 16, 30), ...spots('lib', 'lit', 'îles, caps et baies de Bretagne', 13, 26, SHORE),
  { id: 'mer12', name: '12 mers et océans', short: 'Les 12 principales', theme: 'mer', zone: 'Mers et océans', map: 'monde', layer: 'mer', count: 12, xp: 14, big: true, plain: true }, { id: 'mer30', name: '30 mers et océans', short: 'Les 30', theme: 'mer', zone: 'Mers et océans', map: 'monde', layer: 'mer', count: 30, xp: 36, plain: true },
  ...spots('det', 'det', 'détroits, canaux et caps', 11, 20, { ...FAR_OFF, zone: 'Détroits, canaux et caps', theme: 'mer' }),
  { id: 'des10', name: '10 déserts', short: 'Les 10 principaux', map: 'monde', layer: 'des', zone: 'Monde', count: 10, xp: 12, big: true, plain: true }, { id: 'des16', name: '16 déserts', short: 'Les 16', map: 'monde', layer: 'des', zone: 'Monde', count: 16, xp: 20, plain: true },
  ...duels('Tout mélangé', '', ''), ...duels('France', 'fr', ' sur la France'), ...duels('Monde', 'mo', ' sur le monde'),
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
export const quizOf = id => QUIZZES.find(q => q.id === id), themeOf = q => q.theme || q.layer, isFlag = q => q.map === 'drapeaux' || !!q.pick || !!q.duel; // isFlag : on choisit ou on écrit un nom, sans toucher la carte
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
const CLOSE = { facile: { desc: 'L’écart est très net.' }, normal: { desc: 'L’écart se resserre.' }, expert: { name: 'Coude à coude', desc: 'Presque à égalité.' } };
export const modesOf = q => q.duel ? MODES.map(m => ({ ...m, ...CLOSE[m.id] })) : isFlag(q) ? MODES.map(m => ({ ...m, ...FLAGS[m.id] })) : q.plain ? MODES.slice(0, 2) : q.bare ? MODES.map(m => m.id === 'expert' ? { ...m, name: 'Sans repères', desc: 'Ni routes, ni rivières : seulement le contour.' } : m) : q.edge ? MODES.map(m => m.id === 'expert' ? { ...m, desc: `Seul le contour ${q.edge} est visible.` } : m) : MODES;
export const POINTS = [100, 50, 25, 0]; // selon le nombre d'erreurs avant de trouver
// Villes : 100 points tout près, puis le score baisse avec la distance. En France : 69 à 50 km, 37 à 100 km, 11 à 200 km.
export const NEAR = 20, FAR = 100, nearOf = q => q?.near ?? NEAR, farOf = q => q?.far ?? FAR, cityPoints = (km, q) => km <= nearOf(q) ? 100 : Math.round(100 * Math.exp((nearOf(q) - km) / (q?.fold ?? 80)));

// ---- Distances sur la carte du monde : on revient aux coordonnées, puis on suit la courbure de la Terre ----
function place(x, y, [k, top]) { // inverse de la projection Natural Earth
  const Y = -((y - 30) / k + top), P = f => { const a = f * f, b = a * a; return f * (1.007226 + a * (.015085 + b * (-.044475 + .028874 * a - .005916 * b))); }; let f = Y; for (let i = 0; i < 12; i++) f -= (P(f) - Y) / ((P(f + 1e-5) - P(f - 1e-5)) / 2e-5);
  f = Math.max(-1.55, Math.min(1.55, f)); const a = f * f, b = a * a; return [(x - 2000) / k / (.8707 - .131979 * a + b * (-.013791 + b * (.003971 * a - .001529 * b))) + Math.PI / 18, f];
}
export function kmTo(data, q, id, [x, y]) {
  const c = data[q.layer][id]; if (!c.g) return Math.hypot(x - c.x, y - c.y) * data.km;
  const [l, f] = place(x, y, data.ne), L = c.g[0] * Math.PI / 180, F = c.g[1] * Math.PI / 180, h = Math.sin((F - f) / 2) ** 2 + Math.cos(f) * Math.cos(F) * Math.sin((L - l) / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
// ---- Duels : « catégorie:a:b ». Le premier nom est toujours le gagnant ; l'affichage mélange les deux ----
const SPREAD = { facile: [1.9, 9], normal: [1.3, 2.4], expert: [1.12, 1.45] }, DEGREES = { lat: { facile: [4, 20], normal: [1.5, 6], expert: [.6, 2] }, lon: { facile: [2.5, 20], normal: [1.2, 4], expert: [.5, 1.6] } };
export function drawDuels(data, q, mode, rnd) {
  const cats = Object.keys(data).filter(c => !q.z || data[c].z === q.z), out = [], used = new Set(), pick = l => l[rnd(l.length)];
  for (let n = 0; out.length < q.count && n < 4000; n++) {
    const c = cats[(out.length + Math.floor(n / 60)) % cats.length], d = data[c], ids = Object.keys(d.it), a = pick(ids), b = pick(ids), x = d.it[a][1], y = d.it[b][1]; if (a === b || used.has(c + a) || used.has(c + b)) continue;
    const deg = DEGREES[d.u], scale = d.z === 'mo' ? 3 : 1, [lo, hi] = (deg || { [mode]: SPREAD[mode] })[mode], gap = deg ? (d.u === 'lon' ? y - x : x - y) / scale : x / y; if (gap < lo || gap > hi) continue;
    used.add(c + a); used.add(c + b); out.push(`${c}:${a}:${b}`);
  }
  for (let i = out.length - 1; i > 0; i--) { const j = rnd(i + 1); [out[i], out[j]] = [out[j], out[i]]; } return out;
}
export const duelOf = (data, key) => { const [c, a, b] = key.split(':'), d = data[c]; return { n: `${d.it[a][0]} ou ${d.it[b][0]}`, p: d.q, u: d.u, a: d.it[a], b: d.it[b] }; };
