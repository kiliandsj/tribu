// Progression commune à tous les jeux : XP, niveaux, rangs, succès, classement de la semaine.
// Repère d'équilibre : environ 10 XP par minute de jeu, quel que soit le jeu.
import { all, get, run, exec, tx } from './db.js';
import { need, route, modules, userModules, userGroups } from './core.js';
import { levelOf, rankOf } from '../public/shared/levels.js';

exec(`CREATE TABLE IF NOT EXISTS xp_events(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, game TEXT NOT NULL, kind TEXT NOT NULL,
  label TEXT NOT NULL, xp INTEGER NOT NULL, day TEXT NOT NULL, at INTEGER NOT NULL, ref TEXT, gain TEXT, UNIQUE(user_id,ref));
CREATE INDEX IF NOT EXISTS xp_user ON xp_events(user_id,day);
CREATE TABLE IF NOT EXISTS badges(user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(user_id,id)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS xp_meta(k TEXT PRIMARY KEY);`);

export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: process.env.TZ || 'Europe/Paris' });
export const shift = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const monday = day => shift(day, -((new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7));
const FIRST = 20, SECOND = 20; // première partie du jour, puis deuxième jeu différent le même jour

export const total = uid => get('SELECT coalesce(sum(xp),0) n FROM xp_events WHERE user_id=?', uid).n;
export const gameXp = (uid, game) => get('SELECT coalesce(sum(xp),0) n FROM xp_events WHERE user_id=? AND game=?', uid, game).n;
const week = uid => get(`SELECT coalesce(sum(xp),0) n FROM xp_events WHERE user_id=? AND day>=? AND kind<>'past'`, uid, monday(today())).n;
const gamesOn = (uid, day) => all(`SELECT DISTINCT game FROM xp_events WHERE user_id=? AND day=? AND kind='play'`, uid, day).map(r => r.game);
function runs(uid) { // série de jours en cours et meilleure série
  const days = all(`SELECT DISTINCT day FROM xp_events WHERE user_id=? AND kind='play' ORDER BY day`, uid).map(r => r.day); let n = 0, best = 0, prev = null;
  for (const d of days) { n = prev && shift(prev, 1) === d ? n + 1 : 1; best = Math.max(best, n); prev = d; }
  return { now: prev && prev >= shift(today(), -1) ? n : 0, best };
}
const allGames = () => [...modules.values()].filter(m => m.game);
const COMMON = [
  { id: 'duo', name: 'Touche-à-tout', desc: 'Jouer à deux jeux différents le même jour', icon: 'dice', xp: 25, goal: 2, n: uid => get(`SELECT coalesce(max(c),0) n FROM (SELECT count(DISTINCT game) c FROM xp_events WHERE user_id=? AND kind='play' GROUP BY day)`, uid).n },
  { id: 'jours3', name: 'Trois jours de suite', desc: 'Jouer trois jours d’affilée', icon: 'flame', xp: 25, goal: 3, n: uid => runs(uid).best },
  { id: 'jours7', name: 'Une semaine entière', desc: 'Jouer sept jours d’affilée', icon: 'flame', xp: 75, goal: 7, n: uid => runs(uid).best },
  { id: 'jours30', name: 'Un mois entier', desc: 'Jouer trente jours d’affilée', icon: 'flame', xp: 200, goal: 30, n: uid => runs(uid).best },
  { id: 'semaine', name: 'Grosse semaine', desc: 'Gagner 600 XP dans une même semaine', icon: 'bolt', xp: 75, goal: 600, n: uid => { const w = {}; for (const e of all(`SELECT day, sum(xp) x FROM xp_events WHERE user_id=? AND kind='play' GROUP BY day`, uid)) w[monday(e.day)] = (w[monday(e.day)] || 0) + e.x; return Math.max(0, ...Object.values(w)); } },
];
const badgesOf = game => game ? modules.get(game).badges || [] : COMMON;

function add(uid, game, kind, label, xp, ref = null) { return Number(run('INSERT INTO xp_events(user_id,game,kind,label,xp,day,at,ref) VALUES(?,?,?,?,?,?,?,?)', uid, game, kind, label, xp, today(), Date.now(), ref).lastInsertRowid); }
function unlock(uid, game) {
  const have = new Set(all('SELECT id FROM badges WHERE user_id=?', uid).map(r => r.id)), won = [];
  for (const g of [game, '']) for (const b of badgesOf(g)) if (!have.has(b.id) && b.n(uid) >= b.goal) { run('INSERT INTO badges VALUES(?,?,?)', uid, b.id, Date.now()); add(uid, g, 'badge', b.name, b.xp); won.push({ id: b.id, name: b.name, icon: b.icon, xp: b.xp }); }
  return won;
}
// À appeler une fois les tables du jeu à jour, dans la même transaction. parts : [[libellé, XP], …], les pertes en négatif.
export function award(uid, game, label, parts, ref) {
  if (ref && gainOf(uid, ref)) return gainOf(uid, ref);
  const lines = parts.map(([l, x]) => [l, Math.round(x)]).filter(p => p[1]), base = lines.reduce((s, p) => s + p[1], 0), old = { game: gameXp(uid, game), all: total(uid) };
  if (base <= 0) return null;
  const played = gamesOn(uid, today());
  if (!played.length) lines.push(['Première partie du jour', FIRST]); else if (played.length === 1 && played[0] !== game) lines.push(['Deuxième jeu du jour', SECOND]);
  const eid = add(uid, game, 'play', label, lines.reduce((s, p) => s + p[1], 0), ref), won = unlock(uid, game);
  const now = { game: gameXp(uid, game), all: total(uid) }, gain = { id: eid, game, xp: now.all - old.all, lines, badges: won, before: old, after: now, rankUp: rankOf(levelOf(now.all)) > rankOf(levelOf(old.all)) };
  if (ref) run('UPDATE xp_events SET gain=? WHERE id=?', JSON.stringify(gain), eid);
  return gain;
}
export const gainOf = (uid, ref) => { const r = get('SELECT gain FROM xp_events WHERE user_id=? AND ref=?', uid, ref); return r?.gain ? JSON.parse(r.gain) : null; };

// Les parties jouées avant l'arrivée d'un jeu dans la progression sont comptées une seule fois.
export function catchUp() {
  for (const m of allGames()) if (!get('SELECT 1 FROM xp_meta WHERE k=?', m.id)) tx(() => {
    run('INSERT INTO xp_meta VALUES(?)', m.id);
    for (const { id } of all('SELECT id FROM users')) { const xp = Math.round(m.past?.(id) || 0); if (xp > 0) { add(id, m.id, 'past', 'Parties d’avant', xp); unlock(id, m.id); } }
  });
}

const mine = u => userModules(u).filter(m => modules.get(m).game);
export const summary = u => ({ xp: total(u.id), week: week(u.id), days: runs(u.id).now, games: Object.fromEntries(mine(u).map(g => [g, gameXp(u.id, g)])) });
function board(u) {
  const groups = new Set(userGroups(u).map(g => g.id));
  return all('SELECT * FROM users WHERE disabled=0').filter(o => o.id === u.id || (!u.guest && !o.guest && mine(o).length && (u.is_admin || o.is_admin || userGroups(o).some(g => groups.has(g.id)))))
    .map(o => ({ name: o.name, me: o.id === u.id, week: week(o.id), xp: total(o.id) })).filter(o => o.xp || o.me).sort((a, b) => b.week - a.week || b.xp - a.xp);
}
route('GET', '/api/progress', ({ user }) => {
  const games = mine(user), at = Object.fromEntries(all('SELECT id, at FROM badges WHERE user_id=?', user.id).map(b => [b.id, b.at])); need(games.length, 403, 'Tu n’as accès à aucun jeu.');
  return { ...summary(user), best: runs(user.id).best, board: board(user),
    badges: [...games, ''].flatMap(g => badgesOf(g).filter(b => b.id !== 'duo' || games.length > 1 || at.duo).map(b => ({ id: b.id, game: g, name: b.name, desc: b.desc, icon: b.icon, xp: b.xp, goal: b.goal, at: at[b.id] || null, n: at[b.id] ? b.goal : Math.min(b.goal, b.n(user.id)) }))),
    log: all('SELECT game,kind,label,xp,at FROM xp_events WHERE user_id=? ORDER BY id DESC LIMIT 12', user.id), rules: { games: Object.fromEntries(games.map(g => [g, modules.get(g).rules || []])), first: FIRST, second: games.length > 1 ? SECOND : 0 } };
});
