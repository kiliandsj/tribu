// Géographie : régions, départements, fleuves et villes à placer sur la carte, et drapeaux à reconnaître.
import { readFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { all, get, run, exec, tx, addColumn } from '../db.js';
import { need, defineModule, closeTo } from '../core.js';
import { award, gameXp, today } from '../progress.js';
import { remember, ready, open, close, empty } from '../revanche.js';
import { QUIZZES, MODES, POINTS, farOf, cityPoints, quizOf, modesOf, poolOf, themeOf, isFlag, withCapitals, FAMILIES, familyOf, zoneOf, isPin, kmTo, drawDuels, duelOf } from '../../public/shared/geo.js';

exec(`CREATE TABLE IF NOT EXISTS geo_run(user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE, quiz TEXT NOT NULL, mode TEXT NOT NULL, ids TEXT NOT NULL, started INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS geo_games(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, quiz TEXT NOT NULL, mode TEXT NOT NULL, points INTEGER NOT NULL, errors INTEGER NOT NULL, seconds INTEGER NOT NULL, day TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS geo_user ON geo_games(user_id,quiz,mode);`);
addColumn('geo_games', "missed TEXT NOT NULL DEFAULT ''");
const MAPS = Object.fromEntries(['france', 'bzh', 'cda', 'iev', 'pdl', 'alpes', 'pyrenees', 'mcentral', 'monde', 'pays', 'europe', 'afrique', 'asie', 'amnord', 'amsud', 'oceanie', 'duel', 'drapeaux'].map(f => [f, withCapitals(JSON.parse(readFileSync(new URL(`../../public/maps/${f}.json`, import.meta.url), 'utf8')))])), mapOf = q => MAPS[q.map || 'france'], itemsOf = q => mapOf(q)[q.layer], POOLS = Object.fromEntries(QUIZZES.filter(q => !q.duel).map(q => [q.id, poolOf(mapOf(q), q)]));
for (const q of QUIZZES) if (!q.duel && POOLS[q.id].length < q.count) throw new Error('Carte incomplète : ' + q.id);
const keyOf = q => `${q.map || 'france'}:${q.layer}:`; // repère d'un lieu, le même quel que soit le questionnaire
// Première mise en route : quelques erreurs des dernières parties, retrouvées d'après leur nom.
if (empty()) for (const { user_id } of all('SELECT DISTINCT user_id FROM geo_games')) { let n = 0; for (const g of all("SELECT quiz, missed FROM geo_games WHERE user_id=? AND missed<>'' ORDER BY at DESC LIMIT 6", user_id)) { const q = quizOf(g.quiz); if (!q || q.duel || n >= 10) continue; const names = new Set(g.missed.split(', ').map(x => x.replace(/ \([\d\s]+ km\)$/, ''))), ids = Object.entries(itemsOf(q)).filter(([, x]) => names.has(x.n)).map(([id]) => id); remember(user_id, keyOf(q), ids, [], today()); n += Math.min(3, ids.length); } }
// Distance en kilomètres entre l'épingle et la ville ; sans épingle valable, la réponse ne compte pas.
const away = (q, id, at) => Array.isArray(at) && at.length === 2 && at.every(Number.isFinite) ? kmTo(mapOf(q), q, id, at) : q.map === 'pays' ? 20000 : 2000;
const nameOf = (q, id) => q.duel ? duelOf(mapOf(q), id).n : itemsOf(q)[id].n;
const slips = (quiz, n) => isPin(quizOf(quiz)) ? `${n} km en moyenne` : n ? `${n} erreur${n > 1 ? 's' : ''}` : 'sans faute';
const num = (sql, ...a) => get(sql, ...a)?.n || 0, played = (uid, w = '1') => num(`SELECT count(*) n FROM geo_games WHERE user_id=? AND ${w}`, uid);
const badges = [
  { id: 'g1', name: 'Première carte', desc: 'Terminer une carte', icon: 'map', xp: 25, goal: 1, n: u => played(u) },
  { id: 'g25', name: 'Vingt-cinq cartes', desc: 'Terminer vingt-cinq cartes', icon: 'map', xp: 50, goal: 25, n: u => played(u) },
  { id: 'g150', name: 'Cent cinquante cartes', desc: 'Terminer cent cinquante cartes', icon: 'trophy', xp: 150, goal: 150, n: u => played(u) },
  { id: 'greg', name: 'Dix-huit sur dix-huit', desc: 'Trouver toutes les régions sans erreur', icon: 'check', xp: 25, goal: 1, n: u => played(u, `quiz='reg' AND errors=0`) },
  { id: 'gvite', name: 'Éclair', desc: 'Toutes les régions sans erreur en moins d’une minute', icon: 'bolt', xp: 50, goal: 1, n: u => played(u, `quiz='reg' AND errors=0 AND seconds<60`) },
  { id: 'gtour', name: 'Tour de France', desc: 'Terminer les 101 départements', icon: 'star', xp: 75, goal: 1, n: u => played(u, `quiz='dep'`) },
  { id: 'gpref', name: 'Digne d’un préfet', desc: 'Marquer 95 % des points sur les 101 départements', icon: 'crown', xp: 100, goal: 1, n: u => played(u, `quiz='dep' AND points>=9595`) },
  { id: 'gfleuve', name: 'Au fil de l’eau', desc: 'Trouver les douze fleuves sans erreur', icon: 'check', xp: 25, goal: 1, n: u => played(u, `quiz='riv' AND errors=0`) },
  { id: 'gpin', name: 'Dans le mille', desc: 'Marquer 90 % des points sur les vingt grandes villes', icon: 'target', xp: 75, goal: 1, n: u => played(u, `quiz='city' AND points>=1800`) },
  { id: 'gbzh', name: 'Breton pur beurre', desc: 'Marquer 90 % des points sur les vingt villes de Bretagne', icon: 'target', xp: 75, goal: 1, n: u => played(u, `quiz='bzh20' AND points>=1800`) },
  { id: 'gfl', name: 'Porte-drapeau', desc: 'Vingt drapeaux du monde sans erreur, en Classique ou Sans choix', icon: 'check', xp: 25, goal: 1, n: u => played(u, `quiz='fm20' AND mode<>'facile' AND errors=0`) },
  { id: 'gfm', name: 'Tour du monde', desc: 'Terminer les 197 drapeaux du monde', icon: 'star', xp: 75, goal: 1, n: u => played(u, `quiz='fm'`) },
  { id: 'gcap', name: 'Globe-trotteur', desc: 'Vingt capitales du monde sans erreur, en Classique ou Sans choix', icon: 'check', xp: 25, goal: 1, n: u => played(u, `quiz='cm20' AND mode<>'facile' AND errors=0`) },
  { id: 'gcm', name: 'Ambassadeur', desc: 'Terminer les 195 capitales du monde', icon: 'crown', xp: 75, goal: 1, n: u => played(u, `quiz='cm'`) },
  { id: 'geau', name: 'Les pieds dans l’eau', desc: 'Trouver les douze cours d’eau des Côtes-d’Armor sans erreur', icon: 'check', xp: 25, goal: 1, n: u => played(u, `quiz='cdar12' AND errors=0`) },
  { id: 'gche', name: 'Chef-lieu', desc: 'Vingt préfectures sans erreur, en Classique ou plus difficile', icon: 'check', xp: 25, goal: 1, n: u => played(u, `quiz IN ('pre20','prq20') AND mode<>'facile' AND errors=0`) },
  { id: 'gmas', name: 'Premier de cordée', desc: 'Les vingt-deux massifs des Alpes sans erreur', icon: 'star', xp: 50, goal: 1, n: u => played(u, `quiz='alpesm22' AND errors=0`) },
  { id: 'gsf', name: 'Boussole interne', desc: 'Vingt départements sans frontières, sans erreur', icon: 'target', xp: 100, goal: 1, n: u => played(u, `quiz='dep20' AND mode='expert' AND errors=0`) },
];
const AGAIN = 2; // au-delà, la même carte rapporte moitié moins ce jour-là
const history = (uid, before, n) => all('SELECT * FROM geo_games WHERE user_id=? AND at<? ORDER BY at DESC LIMIT ?', uid, before, n).map(r => { const q = QUIZZES.find(q => q.id === r.quiz), m = modesOf(q).find(m => m.id === r.mode); return { at: r.at, title: `${q.name}, ${m.name.toLowerCase()}`, text: `${Math.round(r.points / q.count)} %, ${slips(r.quiz, r.errors)}, ${Math.floor(r.seconds / 60)} min ${String(r.seconds % 60).padStart(2, '0')}`, good: r.points === 100 * q.count ? 1 : 0, more: r.missed ? { text: 'À revoir : ' + r.missed + '.' } : null }; });
const rules = [...QUIZZES.map(q => [q.name, q.xp]), ['Découverte', '−20 %'], ['Sans frontières, sans repères, sans choix', '+30 %'], ['Erreurs et distances', 'selon les points perdus'], ['Adversaires battus dans l’Arène', 'jusqu’à +30 %'], ['Même carte plus de deux fois par jour', 'moitié moins']];
const shuffled = (q, mode = 'normal') => { if (q.duel) return drawDuels(mapOf(q), q, mode, n => randomInt(n)); const l = [...POOLS[q.id]]; for (let i = l.length - 1; i > 0; i--) { const j = randomInt(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l.slice(0, q.count); };
// ---- Arène : mêmes lieux dans le même ordre, chacun à son rythme. Les points d'abord, puis le temps ----
const pts = p => p.data.m.reduce((s, n) => s + POINTS[Math.min(3, n)], 0) - (p.done ? 0 : POINTS[Math.min(3, p.data.m.at(-1))]);
const cities = { // villes : une épingle par ville, c = distances
  play(d, p, { body, now }) { const c = p.data.c, i = c.length, id = d.ids[i]; if (body.i !== i || p.done) return { idle: true }; const q = quizOf(d.quiz), km = Math.round(away(q, id, [body.x, body.y])); c.push(km); if (c.length === d.ids.length) p.done = now; return { km, points: cityPoints(km, q), want: id }; },
  points: (d, p) => p.data.c.reduce((s, km) => s + cityPoints(km, quizOf(d.quiz)), 0),
};
const scored = (d, p) => p.data.c ? cities.points(d, p) : pts(p), at = p => p.data.c ? p.data.c.length : p.data.m.length - 1;
const arena = {
  choices: FAMILIES.flatMap(f => QUIZZES.filter(q => familyOf(q) === f).map(q => { const part = f.parts.find(p => p[1].includes(themeOf(q)))[0]; return [q.id, q.name, f.name, f.parts.length > 1 && !['reg', 'dep'].includes(themeOf(q)) ? `${part} : ${zoneOf(q)}` : zoneOf(q), q.short || '']; })), first: 'reg', end: (d, start) => start + (d.o?.time || 20) * 6e4,
  options: id => [{ id: 'mode', name: 'Niveau', first: 'normal', values: modesOf(quizOf(id)).map(m => [m.id, m.name]) }, { id: 'time', name: 'Durée maximale', first: 20, values: [[3, '3 minutes'], [5, '5 minutes'], [10, '10 minutes'], [20, '20 minutes']] }],
  setup: (id, o) => ({ quiz: id, ids: shuffled(quizOf(id), o?.mode) }), seat: d => isPin(quizOf(d.quiz)) ? { c: [] } : { m: [0] }, // m : erreurs par lieu, le dernier est celui en cours
  play(d, p, { body, now }) {
    if (p.data.c) return cities.play(d, p, { body, now });
    const q = quizOf(d.quiz), m = p.data.m, i = m.length - 1, want = d.ids[i], skip = body.skip === true && (q.duel || d.o?.mode === 'expert' && isFlag(q)); if (body.i !== i || !skip && (q.duel ? body.id !== want : !Object.hasOwn(itemsOf(q), body.id))) return { idle: true };
    const hit = body.id === want; if (!hit) m[i] = skip ? 3 : m[i] + 1; if (hit || m[i] >= 3) { if (m.length === d.ids.length) p.done = now; else m.push(0); } return { hit, errors: m[i], want: hit || m[i] >= 3 ? want : null };
  },
  look: (d, p, { over }) => ({ quiz: d.quiz, mode: d.o?.mode || 'normal', past: d.o?.mode === 'facile' ? d.ids.slice(0, p.done ? d.ids.length : at(p)) : undefined, total: d.ids.length, i: p.done ? d.ids.length : at(p), target: p.done ? null : d.ids[at(p)], ids: over ? d.ids : undefined, errors: p.done || p.data.c ? 0 : p.data.m.at(-1), points: scored(d, p) }),
  rate: (d, p, { start, now }) => ({ sort: [scored(d, p), -(p.done || now)], value: scored(d, p).toLocaleString('fr-FR') + ' pts', note: p.done ? `${Math.floor((p.done - start) / 6e4)} min ${String(Math.floor((p.done - start) / 1000) % 60).padStart(2, '0')}` : `${at(p)} sur ${d.ids.length}` }),
  cells: (d, p) => { const l = p.data.c || (p.done ? p.data.m : p.data.m.slice(0, -1)); return d.ids.map((_, i) => l[i] ?? null); }, // distance en km, ou nombre d'erreurs ; null : pas atteint
  reward: (d, p) => { const q = quizOf(d.quiz), l = p.data.c || (p.done ? p.data.m : p.data.m.slice(0, -1)), bad = l.map(n => p.data.c ? n > farOf(q) : n > 0); if (!q.duel) remember(p.id, keyOf(q), d.ids.filter((_, i) => bad[i]), d.ids.filter((_, i) => bad[i] === false)); const x = q.xp * scored(d, p) / (100 * q.count), m = modesOf(q).find(m => m.id === d.o?.mode); return [[q.name, x], ...(m && m.factor !== 1 ? [[m.name, x * (m.factor - 1)]] : [])]; },
};
const G = defineModule({ id: 'geo', name: 'Géographie', game: true, badges, rules, history, arena, home: u => ({ revanche: ready(u.id), played: played(u.id), regions: num(`SELECT max(points) n FROM geo_games WHERE user_id=? AND quiz='reg'`, u.id) }) });

const boardOf = (u, quiz, mode) => { const near = closeTo(u), seen = new Set(); return all('SELECT g.user_id, g.points, g.errors, g.seconds, u.name, u.is_admin FROM geo_games g JOIN users u ON u.id=g.user_id WHERE g.quiz=? AND g.mode=? AND u.disabled=0 AND u.guest=0 ORDER BY g.points DESC, g.seconds, g.id', quiz, mode).filter(r => !seen.has(r.user_id) && seen.add(r.user_id) && near({ id: r.user_id, is_admin: r.is_admin })).slice(0, 20).map(r => ({ name: r.name, me: r.user_id === u.id, points: r.points, errors: r.errors, seconds: r.seconds })); };
G('GET', '/api/geo', ({ user }) => ({ revanche: ready(user.id), xp: gameXp(user.id, 'geo'), played: played(user.id), boards: Object.fromEntries(QUIZZES.flatMap(q => modesOf(q).map(m => [q.id + ':' + m.id, boardOf(user, q.id, m.id)]))) }));
G('POST', '/api/geo/start', ({ user, body }) => {
  const q = quizOf(body.quiz), m = q && modesOf(q).find(m => m.id === body.mode); need(q && m, 400, 'Carte inconnue.');
  const ids = shuffled(q, m.id), started = Date.now();
  run('INSERT OR REPLACE INTO geo_run VALUES(?,?,?,?,?)', user.id, q.id, m.id, ids.join(' '), started); return { key: started, ids };
});
G('POST', '/api/geo/finish', ({ user, body }) => {
  const r = get('SELECT * FROM geo_run WHERE user_id=?', user.id); need(r && r.started === body.key, 409, 'Cette partie a été remplacée par une autre.');
  const q = quizOf(r.quiz), city = isPin(q), pins = city && body.pins && typeof body.pins === 'object' ? body.pins : {}, ids = r.ids.split(' '), kms = city ? ids.map(i => Math.round(away(q, i, pins[i]))) : [], miss = body.misses && typeof body.misses === 'object' ? body.misses : {}, tries = ids.map(i => Math.min(3, Math.max(0, Math.floor(Number(miss[i]) || 0)))), points = city ? kms.reduce((s, km) => s + cityPoints(km, q), 0) : tries.reduce((s, t) => s + POINTS[t], 0), errors = city ? Math.round(kms.reduce((s, km) => s + km, 0) / ids.length) : q.duel ? tries.filter(t => t).length : tries.reduce((s, t) => s + t, 0); // villes : distance moyenne
  // Moins d'une demi-seconde par réponse : la partie n'a pas été jouée.
  const now = Date.now(), seconds = Math.round((now - r.started) / 1000); need(now - r.started >= ids.length * 500, 400, 'Partie invalide.');
  const m = modesOf(q).find(m => m.id === r.mode), x = q.xp * m.factor, part = points / (100 * ids.length), old = get('SELECT points, seconds FROM geo_games WHERE user_id=? AND quiz=? AND mode=? ORDER BY points DESC, seconds LIMIT 1', user.id, q.id, m.id);
  return tx(() => {
    const again = num('SELECT count(*) n FROM geo_games WHERE user_id=? AND quiz=? AND mode=? AND day=?', user.id, q.id, m.id, today()) >= AGAIN;
    run('DELETE FROM geo_run WHERE user_id=?', user.id); run('INSERT INTO geo_games(user_id,quiz,mode,points,errors,seconds,day,at,missed) VALUES(?,?,?,?,?,?,?,?,?)', user.id, q.id, m.id, points, errors, seconds, today(), now, ids.flatMap((id, i) => city ? kms[i] > farOf(q) ? [`${nameOf(q, id)} (${kms[i]} km)`] : [] : tries[i] ? [nameOf(q, id)] : []).join(', '));
    const bad = (i, k) => city ? kms[k] > farOf(q) : tries[k] > 0; if (!q.duel) remember(user.id, keyOf(q), ids.filter(bad), ids.filter((i, k) => !bad(i, k)));
    const gain = award(user.id, 'geo', `${q.name}, ${m.name.toLowerCase()}`, [[q.name, q.xp], [m.name, x - q.xp], [city ? 'Distances' : 'Erreurs', -x * (1 - part)], ['Carte rejouée', again ? -x * part / 2 : 0]]);
    return { points, max: 100 * ids.length, errors, seconds, record: !old || points > old.points || (points === old.points && seconds < old.seconds), first: !old, best: old ? { points: old.points, seconds: old.seconds } : null, gain, board: boardOf(user, q.id, m.id) };
  });
});
// ---- La revanche : deux XP par bonne réponse, une fois par jour ----
G('POST', '/api/geo/revanche', ({ user }) => { const items = tx(() => open(user.id)); need(items, 409, 'La revanche est terminée pour aujourd’hui.'); return { items }; });
G('POST', '/api/geo/revanche/fin', ({ user, body }) => tx(() => { const n = close(user.id, body.right); need(n !== null, 409, 'La revanche est terminée pour aujourd’hui.'); return { right: n, gain: n ? award(user.id, 'geo', 'La revanche', [['Bonnes réponses', 2 * n]]) : null }; }));
