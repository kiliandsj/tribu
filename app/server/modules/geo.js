// Géographie : retrouver régions, départements, fleuves et villes sur la carte.
import { readFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { all, get, run, exec, tx, addColumn } from '../db.js';
import { need, defineModule, closeTo } from '../core.js';
import { award, gameXp, today } from '../progress.js';
import { QUIZZES, MODES, POINTS, FAR, cityPoints } from '../../public/shared/geo.js';

exec(`CREATE TABLE IF NOT EXISTS geo_run(user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE, quiz TEXT NOT NULL, mode TEXT NOT NULL, ids TEXT NOT NULL, started INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS geo_games(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, quiz TEXT NOT NULL, mode TEXT NOT NULL, points INTEGER NOT NULL, errors INTEGER NOT NULL, seconds INTEGER NOT NULL, day TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS geo_user ON geo_games(user_id,quiz,mode);`);
addColumn('geo_games', "missed TEXT NOT NULL DEFAULT ''");
const MAP = JSON.parse(readFileSync(new URL('../../public/maps/france.json', import.meta.url), 'utf8')), CODES = Object.fromEntries(['reg', 'dep', 'riv', 'city'].map(l => [l, Object.keys(MAP[l])])), quizOf = id => QUIZZES.find(q => q.id === id);
// Distance en kilomètres entre l'épingle et la ville ; sans épingle valable, la réponse ne compte pas.
const away = (id, at) => { const c = MAP.city[id]; return Array.isArray(at) && at.length === 2 && at.every(Number.isFinite) ? Math.hypot(at[0] - c.x, at[1] - c.y) * MAP.km : 2000; };
const slips = (quiz, n) => quizOf(quiz).layer === 'city' ? `${n} km en moyenne` : n ? `${n} erreur${n > 1 ? 's' : ''}` : 'sans faute';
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
  { id: 'gsf', name: 'Boussole interne', desc: 'Vingt départements sans frontières, sans erreur', icon: 'target', xp: 100, goal: 1, n: u => played(u, `quiz='dep20' AND mode='expert' AND errors=0`) },
];
const AGAIN = 2; // au-delà, la même carte rapporte moitié moins ce jour-là
const history = (uid, before, n) => all('SELECT * FROM geo_games WHERE user_id=? AND at<? ORDER BY at DESC LIMIT ?', uid, before, n).map(r => { const q = QUIZZES.find(q => q.id === r.quiz), m = MODES.find(m => m.id === r.mode); return { at: r.at, title: `${q.name}, ${m.name.toLowerCase()}`, text: `${Math.round(r.points / q.count)} %, ${slips(r.quiz, r.errors)}, ${Math.floor(r.seconds / 60)} min ${String(r.seconds % 60).padStart(2, '0')}`, good: r.points === 100 * q.count ? 1 : 0, more: r.missed ? { text: 'À revoir : ' + r.missed + '.' } : null }; });
const rules = [...QUIZZES.map(q => [q.name, q.xp]), ['Découverte', '−20 %'], ['Sans frontières', '+30 %'], ['Erreurs et distances', 'selon les points perdus'], ['Adversaires battus dans l’Arène', 'jusqu’à +30 %'], ['Même carte plus de deux fois par jour', 'moitié moins']];
const shuffled = q => { const l = CODES[q.layer].filter(c => !q.big || MAP[q.layer][c].b); for (let i = l.length - 1; i > 0; i--) { const j = randomInt(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l.slice(0, q.count); };
// ---- Arène : mêmes lieux dans le même ordre, chacun à son rythme. Les points d'abord, puis le temps ----
const pts = p => p.data.m.reduce((s, n) => s + POINTS[Math.min(3, n)], 0) - (p.done ? 0 : POINTS[Math.min(3, p.data.m.at(-1))]);
const cities = { // villes : une épingle par ville, c = distances
  play(d, p, { body, now }) { const c = p.data.c, i = c.length, id = d.ids[i]; if (body.i !== i || p.done) return { idle: true }; const km = Math.round(away(id, [body.x, body.y])); c.push(km); if (c.length === d.ids.length) p.done = now; return { km, points: cityPoints(km), want: id }; },
  points: p => p.data.c.reduce((s, km) => s + cityPoints(km), 0),
};
const scored = p => p.data.c ? cities.points(p) : pts(p), at = p => p.data.c ? p.data.c.length : p.data.m.length - 1;
const arena = {
  choices: QUIZZES.map(q => [q.id, q.name]), first: 'reg', minutes: 20, setup: id => { const q = QUIZZES.find(q => q.id === id); return { quiz: id, ids: shuffled(q) }; }, seat: d => quizOf(d.quiz).layer === 'city' ? { c: [] } : { m: [0] }, // m : erreurs par lieu, le dernier est celui en cours
  play(d, p, { body, now }) {
    if (p.data.c) return cities.play(d, p, { body, now });
    const m = p.data.m, i = m.length - 1, want = d.ids[i]; if (body.i !== i || !d.ids.includes(body.id) && !CODES[quizOf(d.quiz).layer].includes(body.id)) return { idle: true };
    const hit = body.id === want; if (!hit) m[i]++; if (hit || m[i] >= 3) { if (m.length === d.ids.length) p.done = now; else m.push(0); } return { hit, errors: m[i], want: hit || m[i] >= 3 ? want : null };
  },
  look: (d, p, { over }) => ({ quiz: d.quiz, total: d.ids.length, i: p.done ? d.ids.length : at(p), target: p.done ? null : d.ids[at(p)], ids: over ? d.ids : undefined, errors: p.done || p.data.c ? 0 : p.data.m.at(-1), points: scored(p) }),
  rate: (d, p, { start, now }) => ({ sort: [scored(p), -(p.done || now)], value: scored(p).toLocaleString('fr-FR') + ' pts', note: p.done ? `${Math.floor((p.done - start) / 6e4)} min ${String(Math.floor((p.done - start) / 1000) % 60).padStart(2, '0')}` : `${at(p)} sur ${d.ids.length}` }),
  cells: (d, p) => { const l = p.data.c || (p.done ? p.data.m : p.data.m.slice(0, -1)); return d.ids.map((_, i) => l[i] ?? null); }, // distance en km, ou nombre d'erreurs ; null : pas atteint
  reward: (d, p) => { const q = quizOf(d.quiz); return [[q.name, q.xp * scored(p) / (100 * q.count)]]; },
};
const G = defineModule({ id: 'geo', name: 'Géographie', game: true, badges, rules, history, arena, home: u => ({ played: played(u.id), regions: num(`SELECT max(points) n FROM geo_games WHERE user_id=? AND quiz='reg'`, u.id) }) });

const boardOf = (u, quiz, mode) => { const near = closeTo(u), seen = new Set(); return all('SELECT g.user_id, g.points, g.errors, g.seconds, u.name, u.is_admin FROM geo_games g JOIN users u ON u.id=g.user_id WHERE g.quiz=? AND g.mode=? AND u.disabled=0 AND u.guest=0 ORDER BY g.points DESC, g.seconds, g.id', quiz, mode).filter(r => !seen.has(r.user_id) && seen.add(r.user_id) && near({ id: r.user_id, is_admin: r.is_admin })).slice(0, 20).map(r => ({ name: r.name, me: r.user_id === u.id, points: r.points, errors: r.errors, seconds: r.seconds })); };
G('GET', '/api/geo', ({ user }) => ({ xp: gameXp(user.id, 'geo'), played: played(user.id), boards: Object.fromEntries(QUIZZES.flatMap(q => MODES.map(m => [q.id + ':' + m.id, boardOf(user, q.id, m.id)]))) }));
G('POST', '/api/geo/start', ({ user, body }) => {
  const q = QUIZZES.find(q => q.id === body.quiz), m = MODES.find(m => m.id === body.mode); need(q && m, 400, 'Carte inconnue.');
  const ids = shuffled(q), started = Date.now();
  run('INSERT OR REPLACE INTO geo_run VALUES(?,?,?,?,?)', user.id, q.id, m.id, ids.join(' '), started); return { key: started, ids };
});
G('POST', '/api/geo/finish', ({ user, body }) => {
  const r = get('SELECT * FROM geo_run WHERE user_id=?', user.id); need(r && r.started === body.key, 409, 'Cette partie a été remplacée par une autre.');
  const q = quizOf(r.quiz), city = q.layer === 'city', pins = city && body.pins && typeof body.pins === 'object' ? body.pins : {}, ids = r.ids.split(' '), kms = city ? ids.map(i => Math.round(away(i, pins[i]))) : [], miss = body.misses && typeof body.misses === 'object' ? body.misses : {}, tries = ids.map(i => Math.min(3, Math.max(0, Math.floor(Number(miss[i]) || 0)))), points = city ? kms.reduce((s, km) => s + cityPoints(km), 0) : tries.reduce((s, t) => s + POINTS[t], 0), errors = city ? Math.round(kms.reduce((s, km) => s + km, 0) / ids.length) : tries.reduce((s, t) => s + t, 0); // villes : distance moyenne
  // Moins d'une demi-seconde par réponse : la partie n'a pas été jouée.
  const now = Date.now(), seconds = Math.round((now - r.started) / 1000); need(now - r.started >= ids.length * 500, 400, 'Partie invalide.');
  const m = MODES.find(m => m.id === r.mode), x = q.xp * m.factor, part = points / (100 * ids.length), old = get('SELECT points, seconds FROM geo_games WHERE user_id=? AND quiz=? AND mode=? ORDER BY points DESC, seconds LIMIT 1', user.id, q.id, m.id);
  return tx(() => {
    const again = num('SELECT count(*) n FROM geo_games WHERE user_id=? AND quiz=? AND mode=? AND day=?', user.id, q.id, m.id, today()) >= AGAIN;
    run('DELETE FROM geo_run WHERE user_id=?', user.id); run('INSERT INTO geo_games(user_id,quiz,mode,points,errors,seconds,day,at,missed) VALUES(?,?,?,?,?,?,?,?,?)', user.id, q.id, m.id, points, errors, seconds, today(), now, ids.flatMap((id, i) => city ? kms[i] > FAR ? [`${MAP.city[id].n} (${kms[i]} km)`] : [] : tries[i] ? [MAP[q.layer][id].n] : []).join(', '));
    const gain = award(user.id, 'geo', `${q.name}, ${m.name.toLowerCase()}`, [[q.name, q.xp], [m.name, x - q.xp], [city ? 'Distances' : 'Erreurs', -x * (1 - part)], ['Carte rejouée', again ? -x * part / 2 : 0]]);
    return { points, max: 100 * ids.length, errors, seconds, record: !old || points > old.points || (points === old.points && seconds < old.seconds), first: !old, best: old ? { points: old.points, seconds: old.seconds } : null, gain, board: boardOf(user, q.id, m.id) };
  });
});
