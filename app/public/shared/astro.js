// Positions du Soleil, de la Lune, des planètes et des objets du ciel, par le calcul, sans réseau.
// Précision : quelques minutes d'arc, largement assez pour pointer un télescope d'amateur (vérifié par les tests).
const R = Math.PI / 180, sin = d => Math.sin(d * R), cos = d => Math.cos(d * R), mod = x => (x % 360 + 360) % 360, atan2 = (y, x) => Math.atan2(y, x) / R, asin = x => Math.asin(Math.max(-1, Math.min(1, x))) / R;
export const DAY = 864e5, HOUR = 36e5;
const days = t => t / DAY - 10957.5 /* depuis J2000 */, cent = t => (days(t) + 80 / 86400) / 36525; // 80 s : écart moyen entre temps terrestre et UTC
const tilt = T => 23.43929 - .0130042 * T;
const equ = (l, b, e) => ({ ra: mod(atan2(sin(l) * cos(e) - Math.tan(b * R) * sin(e), cos(l))), de: asin(sin(b) * cos(e) + cos(b) * sin(e) * sin(l)) });
// Précession : coordonnées J2000 du catalogue ramenées à la date.
function precess(ra, de, T) { const m = 1.2812323 * T, n = .556753 * T; for (let i = 0; i < 2; i++) { const a = ra + (m + n * sin(ra) * Math.tan(de * R)) / 2, d = de + n * cos(ra) / 2; if (Math.abs(de) > 88) break; ra = ra + (m + n * sin(a) * Math.tan(d * R)) / 2; de += n * cos(a) / 2; } return { ra, de }; }
// Hauteur et azimut en degrés ; azimut compté depuis le nord vers l'est.
export function horizon({ ra, de }, t, p) { const H = mod(280.46061837 + 360.98564736629 * days(t) + p.lon - ra); return { alt: asin(sin(p.lat) * sin(de) + cos(p.lat) * cos(de) * cos(H)), az: mod(atan2(-sin(H) * cos(de), sin(de) * cos(p.lat) - cos(de) * sin(p.lat) * cos(H))) }; }

function sunLon(T) { const M = 357.52911 + 35999.05029 * T, C = (1.914602 - .004817 * T) * sin(M) + .019993 * sin(2 * M) + .000289 * sin(3 * M); return { l: mod(280.46646 + 36000.76983 * T + C - .00569), M, r: 1.000001018 * (1 - .016708634 ** 2) / (1 + .016708634 * cos(M + C)) }; }
// Lune : principaux termes de la théorie ELP abrégée (Meeus). [D, M, M', F, longitude, distance]
const ML = [[0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968], [0, 0, 2, 0, 213618, -569925], [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149], [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138], [2, 0, 1, 0, 53322, -170733], [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743], [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321], [0, 0, 1, -2, 10980, 79661], [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210], [4, 0, -2, 0, 8548, -21636], [2, 1, -1, 0, -7888, 24208], [2, 1, 0, 0, -6766, 30824], [1, 0, -1, 0, -5163, -8379], [1, 1, 0, 0, 4987, -16675], [2, -1, 1, 0, 4036, -12831], [2, 0, 2, 0, 3994, -10445], [4, 0, 0, 0, 3861, -11650], [2, 0, -3, 0, 3665, 14403]];
const MB = [[0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324], [2, 0, 1, 1, 4200]];
function moonEcl(T) { const L = 218.3164477 + 481267.88123421 * T, D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T, N = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T; let l = 0, r = 0, b = 0; for (const [d, m, n, f, a, c] of ML) { const x = d * D + m * M + n * N + f * F; l += a * sin(x); r += c * cos(x); } for (const [d, m, n, f, a] of MB) b += a * sin(d * D + m * M + n * N + f * F); return { l: mod(L + l / 1e6), b: b / 1e6, r: 385000.56 + r / 1e3 }; }

// Planètes : éléments képlériens du JPL (1800-2050) : a, e, i, L, périhélie, nœud, et leur variation par siècle.
const EL = {
  mercure: [[.38709927, .20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [3.7e-7, 1.906e-5, -.00594749, 149472.67411175, .16047689, -.12534081]],
  venus: [[.72333566, .00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [3.9e-6, -4.107e-5, -.0007889, 58517.81538729, .00268329, -.27769418]],
  terre: [[1.00000261, .01671123, -1.531e-5, 100.46457166, 102.93768193, 0], [5.62e-6, -4.392e-5, -.01294668, 35999.37244981, .32327364, 0]],
  mars: [[1.52371034, .0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [1.847e-5, 7.882e-5, -.00813131, 19140.30268499, .44441088, -.29257343]],
  jupiter: [[5.202887, .04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-1.1607e-4, -1.3253e-4, -.00183714, 3034.74612775, .21252668, .20469106]],
  saturne: [[9.53667594, .05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-.0012506, -5.0991e-4, .00193609, 1222.49362201, -.41897216, -.28867794]],
  uranus: [[19.18916464, .04725744, .77263783, 313.23810451, 170.9542763, 74.01692503], [-.00196176, -4.397e-5, -.00242939, 428.48202785, .40805281, .04240589]],
  neptune: [[30.06992276, .00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [2.6291e-4, 5.105e-5, 3.5372e-4, 218.45945325, -.32241464, -.00508664]],
};
function helio(k, T) { const [a, e, i, L, w, O] = EL[k][0].map((x, j) => x + EL[k][1][j] * T), M = mod(L - w), o = w - O; let E = M + e / R * sin(M); for (let j = 0; j < 6; j++) E += (M - E + e / R * sin(E)) / (1 - e * cos(E)); const x = a * (cos(E) - e), y = a * Math.sqrt(1 - e * e) * sin(E), u = x * cos(o) - y * sin(o), v = x * sin(o) + y * cos(o); return [u * cos(O) - v * cos(i) * sin(O), u * sin(O) + v * cos(i) * cos(O), v * sin(i)]; }
export const PLANETS = Object.keys(EL).filter(k => k !== 'terre');
function planet(k, T) { const e = helio('terre', T), far = t => helio(k, t).map((x, i) => x - e[i]); let d = far(T), r = Math.hypot(...d); d = far(T - r * .0057755 / 36525); r = Math.hypot(...d); const p = precess(...Object.values(equ(atan2(d[1], d[0]), asin(d[2] / r), 23.43928)), T); return { ...p, dist: r }; }

// Coordonnées d'un astre à un instant : 'soleil', 'lune', une planète, ou { ra, de } du catalogue.
export function place(o, t) { const T = cent(t); if (o === 'soleil') { const s = sunLon(T); return { ...equ(s.l, 0, tilt(T)), dist: s.r }; } if (o === 'lune') { const m = moonEcl(T); return { ...equ(m.l, m.b, tilt(T)), dist: m.r }; } return typeof o === 'string' ? planet(o, T) : precess(o.ra, o.de, T); }
export function look(o, t, p) { const c = place(o, t), h = horizon(c, t, p); if (o === 'lune') h.alt -= asin(6378.14 / c.dist * cos(h.alt)); return h; } // la Lune est assez proche pour que l'on compte la parallaxe
export function moonAt(t) { const T = cent(t), m = moonEcl(T), d = mod(m.l - sunLon(T).l); return { lit: (1 - cos(d) * cos(m.b)) / 2, age: d, waxing: d < 180 }; }

// Premier passage de la hauteur h entre deux instants, à la minute ; null s'il n'y en a pas.
function cross(f, a, b, step = 6e5) { let x = a, y = f(a); for (let t = a + step; t <= b + 1; t += step) { const z = f(t); if (y < 0 !== z < 0) { let l = x, r = t; while (r - l > 2e4) { const m = (l + r) / 2; if (f(m) < 0 === y < 0) l = m; else r = m; } return (l + r) / 2; } x = t; y = z; } return null; }
export const noon = t => { const d = new Date(t); if (d.getHours() < 12) d.setDate(d.getDate() - 1); d.setHours(12, 0, 0, 0); return +d; }; // la nuit du 1er va de midi le 1er à midi le 2
// La nuit qui suit ce midi : coucher, nuit noire, aube, lever, et la Lune.
export function night(n, p) {
  const end = n + DAY, sun = h => t => look('soleil', t, p).alt - h, mid = n + DAY / 2 + (Math.round(p.lon / 15) * -HOUR - new Date(n).getTimezoneOffset() * 6e4), pair = h => { const a = cross(sun(h), n, mid); return a === null ? null : [a, cross(sun(h), mid, end)]; };
  const set = pair(-.833) || [n, end], dark = pair(-18), nearly = dark || pair(-12) || set, moon = t => look('lune', t, p).alt + .583, ev = []; let t = set[0], up = moon(t) > 0; const first = up;
  for (let i = 0; i < 3; i++) { const c = cross(moon, t, set[1]); if (c === null) break; up = !up; ev.push([c, up]); t = c + 12e4; }
  return { noon: n, set: set[0], rise: set[1], dark: nearly[0], dawn: nearly[1], full: !!dark, moonUp: first, moon: ev, lit: moonAt(mid).lit, waxing: moonAt(mid).waxing, age: moonAt(mid).age };
}
// Durée de nuit noire sans Lune avant 2 h du matin, et durée totale de nuit noire sur la même période.
export function evening(n, p) { const g = night(n, p), stop = Math.min(g.dawn, n + 14 * HOUR), q = 15 * 6e4; let free = 0, all = 0; for (let t = g.dark; t < stop; t += q) { all += q; if (g.lit < .08 || look('lune', t, p).alt < 0) free += q; } return { ...g, all, free }; }
// Passage au plus haut d'un astre pendant la nuit noire.
export function highest(o, g, p) { let best = null; for (let t = g.dark; t <= g.dawn; t += 6e5) { const h = look(o, t, p); if (!best || h.alt > best.alt) best = { t, ...h }; } return best; }
export const gap = (a, b) => Math.acos(Math.max(-1, Math.min(1, sin(a.de) * sin(b.de) + cos(a.de) * cos(b.de) * cos(a.ra - b.ra)))) / R;
// Grandes dates à venir : oppositions, pluies d'étoiles filantes, éclipses visibles du lieu.
const METEORS = [['Quadrantides', 0, 3], ['Lyrides', 3, 22], ['Perséides', 7, 12], ['Orionides', 9, 21], ['Géminides', 11, 13]];
export function events(from, p, span = 365) {
  const out = [], n0 = noon(from); let prev = {};
  for (let i = 0; i <= span; i++) { const t = n0 + i * DAY, s = place('soleil', t); for (const k of ['mars', 'jupiter', 'saturne', 'uranus', 'neptune']) { const e = gap(place(k, t), s), q = prev[k]; if (q && q[1] > e && q[1] > q[0] && q[1] > 160 && q[2] >= n0) out.push({ t: q[2], kind: 'opposition', k }); prev[k] = [q ? q[1] : 999, e, t]; } }
  const y = new Date(n0).getFullYear(); for (const Y of [y, y + 1]) for (const [name, m, d] of METEORS) { const t = +new Date(Y, m, d, 12); if (t >= n0 && t <= n0 + span * DAY) out.push({ t, kind: 'meteores', name, lit: moonAt(t + DAY / 2).lit }); }
  for (let t = n0, last = null; t <= n0 + span * DAY; t += DAY) { // éclipses : on n'affine qu'autour des nouvelles et pleines lunes
    const a = moonAt(t).age, b = moonAt(t + DAY).age, solar = a > 300 && b < 60, lunar = a < 180 && b >= 180; if (!solar && !lunar) continue;
    let best = 9, at = 0; for (let x = t - DAY / 4; x < t + DAY * 1.25; x += 3e5) { const s = place('soleil', x), h = look(solar ? 'soleil' : 'lune', x, p); if (h.alt < 0) continue; let e; if (solar) { const m = look('lune', x, p); e = gap({ ra: h.az, de: h.alt }, { ra: m.az, de: m.alt }); } else e = gap(place('lune', x), { ra: mod(s.ra + 180), de: -s.de }); if (e < best) { best = e; at = x; } }
    if (best < (solar ? .48 : .9) && at !== last) { last = at; out.push({ t: at, kind: solar ? 'soleil' : 'lune', total: lunar && best < .42, part: solar ? Math.round(Math.max(0, .53 - best) / .53 * 100) : null }); }
  }
  return out.sort((a, b) => a.t - b.t);
}
export const WIND = ['au nord', 'au nord-est', 'à l’est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest'], wind = az => WIND[Math.round(az / 45) % 8];
