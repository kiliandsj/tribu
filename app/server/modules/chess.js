// Problèmes d'échecs : un problème du jour commun, et des problèmes à volonté.
import { readFileSync } from 'node:fs';
import { Chess } from '../../public/vendor/chess.js';
import { all, get, run, exec, tx } from '../db.js';
import { need, defineModule, userGroups } from '../core.js';
import { award, gameXp, today, shift } from '../progress.js';

exec(`CREATE TABLE IF NOT EXISTS chess_users(user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE, rating INTEGER NOT NULL DEFAULT 1000, played INTEGER NOT NULL DEFAULT 0,
  solved INTEGER NOT NULL DEFAULT 0, streak INTEGER NOT NULL DEFAULT 0, best INTEGER NOT NULL DEFAULT 0, issued TEXT);
CREATE TABLE IF NOT EXISTS chess_seen(user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, pid TEXT NOT NULL, PRIMARY KEY(user_id,pid)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS chess_daily(day TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, step INTEGER NOT NULL DEFAULT 1, errors INTEGER NOT NULL DEFAULT 0,
  hints INTEGER NOT NULL DEFAULT 0, started INTEGER NOT NULL, ended INTEGER, solved INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day,user_id)) WITHOUT ROWID;`);

exec(`CREATE TABLE IF NOT EXISTS chess_log(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, pid TEXT NOT NULL, clean INTEGER NOT NULL, shown INTEGER NOT NULL, rating INTEGER NOT NULL, change INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS chess_log_user ON chess_log(user_id,at);`);
const [head, ...rows] = readFileSync(new URL('../data/echecs.txt', import.meta.url), 'utf8').trim().split('\n');
const TAGS = head.split(' '), P = rows.map(r => { const [id, fen, moves, rating, tags] = r.split('|'); return { id, fen: fen + ' 0 1', moves: moves.split(' '), rating: +rating, tags: [...tags].map(c => TAGS[parseInt(c, 36)]) }; });
const byId = new Map(P.map(p => [p.id, p]));
const LEVELS = { debutant: [0, 1000], facile: [1000, 1300], moyen: [1300, 1600], difficile: [1600, 1800], expert: [1800, 9999] };

// Du lundi (abordable) au dimanche (corsé), le même pour tout le monde.
const WEEK = [[1350, 1650], [900, 1100], [1000, 1200], [1100, 1300], [1200, 1400], [1250, 1500], [1300, 1600]];
export function dailyFor(day) {
  const n = Math.round(Date.parse(day + 'T00:00:00Z') / 864e5), [a, b] = WEEK[new Date(day + 'T00:00:00Z').getUTCDay()], list = P.filter(p => p.rating >= a && p.rating < b && p.moves.length >= 4);
  return list[(n * 7919) % list.length];
}
const me = u => { run('INSERT OR IGNORE INTO chess_users(user_id) VALUES(?)', u.id); return get('SELECT * FROM chess_users WHERE user_id=?', u.id); };
const daily = (day, uid) => get('SELECT * FROM chess_daily WHERE day=? AND user_id=?', day, uid);
function days(uid) { let d = today(), n = 0; if (!daily(d, uid)?.solved) d = shift(d, -1); while (daily(d, uid)?.solved) { n++; d = shift(d, -1); } return n; }
const done = d => d?.ended ? { solved: !!d.solved, errors: d.errors, hints: d.hints, seconds: Math.round((d.ended - d.started) / 1000) } : null;
function board(u) {
  const mine = new Set(userGroups(u).map(g => g.id));
  return all('SELECT d.*, u.name, u.is_admin FROM chess_daily d JOIN users u ON u.id=d.user_id WHERE d.day=? AND d.solved=1 AND u.disabled=0 AND u.guest=0', today())
    .filter(d => d.user_id === u.id || u.is_admin || d.is_admin || userGroups({ id: d.user_id }).some(g => mine.has(g.id)))
    .map(d => ({ name: d.name, me: d.user_id === u.id, ...done(d) })).sort((a, b) => a.errors + a.hints - b.errors - b.hints || a.seconds - b.seconds);
}
// ---- XP : selon la difficulté du problème ----
const XP = { debutant: 6, facile: 10, moyen: 15, difficile: 22, expert: 30 }, DAILY = 30, HELPED = .4, KIND = { debutant: 'débutant', facile: 'facile', moyen: 'moyen', difficile: 'difficile', expert: 'expert' };
const kind = r => Object.keys(LEVELS).find(k => r < LEVELS[k][1]);
const parts = (p, clean, day) => { const k = kind(p.rating), x = XP[k]; return [['Problème ' + KIND[k], x], ['Avec aide ou erreur', clean ? 0 : x * (HELPED - 1)], ['Problème du jour', day ? DAILY : 0]]; };
const num = (sql, ...a) => get(sql, ...a)?.n || 0, stat = (uid, c) => num(`SELECT ${c} n FROM chess_users WHERE user_id=?`, uid);
function longest(uid) { let n = 0, best = 0, prev; for (const { day } of all('SELECT day FROM chess_daily WHERE user_id=? AND solved=1 ORDER BY day', uid)) { n = prev && shift(prev, 1) === day ? n + 1 : 1; best = Math.max(best, n); prev = day; } return best; }
const badges = [
  { id: 'c1', name: 'Premier problème', desc: 'Réussir un problème sans faute', icon: 'grid', xp: 25, goal: 1, n: u => stat(u, 'solved') },
  { id: 'c50', name: 'Cinquante problèmes', desc: 'Réussir cinquante problèmes sans faute', icon: 'grid', xp: 50, goal: 50, n: u => stat(u, 'solved') },
  { id: 'c400', name: 'Quatre cents problèmes', desc: 'Réussir quatre cents problèmes sans faute', icon: 'trophy', xp: 150, goal: 400, n: u => stat(u, 'solved') },
  { id: 'c1300', name: 'Cote 1300', desc: 'Atteindre une cote de 1300', icon: 'star', xp: 75, goal: 1300, n: u => stat(u, 'rating') },
  { id: 'cs10', name: 'Dix d’affilée', desc: 'Réussir dix problèmes de suite sans faute', icon: 'target', xp: 100, goal: 10, n: u => stat(u, 'best') },
  { id: 'cd1', name: 'Rendez-vous du jour', desc: 'Résoudre un problème du jour', icon: 'sun', xp: 25, goal: 1, n: u => num('SELECT count(*) n FROM chess_daily WHERE user_id=? AND solved=1', u) },
  { id: 'cd7', name: 'Semaine d’échecs', desc: 'Résoudre sept problèmes du jour de suite', icon: 'crown', xp: 100, goal: 7, n: longest },
  { id: 'cdim', name: 'Roi du dimanche', desc: 'Résoudre sans faute le problème du dimanche, le plus corsé', icon: 'check', xp: 50, goal: 1, n: u => num(`SELECT count(*) n FROM chess_daily WHERE user_id=? AND solved=1 AND errors+hints=0 AND strftime('%w',day)='0'`, u) },
];
const past = uid => 10 * stat(uid, 'solved') + DAILY * num('SELECT count(*) n FROM chess_daily WHERE user_id=? AND solved=1', uid);
function history(uid, before, n) {
  const days = all('SELECT * FROM chess_daily WHERE user_id=? AND ended IS NOT NULL AND ended<? ORDER BY ended DESC LIMIT ?', uid, before, n).map(d => { const p = dailyFor(d.day), s = Math.round((d.ended - d.started) / 1000), e = d.errors + d.hints; return { at: d.ended, title: 'Problème du jour', text: d.solved ? `${e ? 'Résolu avec aide ou erreur' : 'Sans faute'}, ${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}` : 'Solution consultée', good: d.solved ? e ? 0 : 1 : -1, more: { href: 'https://lichess.org/training/' + p.id } }; });
  const free = all('SELECT * FROM chess_log WHERE user_id=? AND at<? ORDER BY at DESC LIMIT ?', uid, before, n).map(r => ({ at: r.at, title: 'Problème ' + KIND[kind(byId.get(r.pid)?.rating ?? 0)], text: `${r.clean ? 'Sans faute' : r.shown ? 'Solution consultée' : 'Résolu avec aide ou erreur'}, cote ${r.rating} (${r.change < 0 ? '−' : '+'}${Math.abs(r.change)})`, good: r.clean ? 1 : r.shown ? -1 : 0, more: { href: 'https://lichess.org/training/' + r.pid } }));
  return [...days, ...free].sort((a, b) => b.at - a.at).slice(0, n);
}
const rules = [...Object.keys(XP).map(k => ['Problème ' + KIND[k], XP[k]]), ['Avec aide ou erreur', '40 % des XP'], ['Problème du jour', '+' + DAILY]];
const C = defineModule({ id: 'chess', name: 'Échecs', game: true, badges, past, rules, history, home: u => { const d = daily(today(), u.id), m = me(u); return { daily: done(d), started: !!d, rating: m.rating, solved: m.solved, days: days(u.id) }; } });

C('GET', '/api/chess', ({ user }) => { const m = me(user), p = dailyFor(today()); return { day: today(), xp: gameXp(user.id, 'chess'), rating: m.rating, played: m.played, solved: m.solved, streak: m.streak, best: m.best, days: days(user.id), daily: done(daily(today(), user.id)), board: board(user), level: p.rating }; });

// ---- Problème du jour : chaque coup est jugé par le serveur, le classement est donc fiable ----
const position = (p, step) => { const g = new Chess(p.fen); for (const m of p.moves.slice(0, step)) g.move(m); return g; };
const sheet = (p, d, u) => ({ id: p.id, fen: p.fen, past: p.moves.slice(0, d.step), rating: p.rating, errors: d.errors, hints: d.hints, elapsed: (d.ended || Date.now()) - d.started, done: done(d), tags: d.ended ? p.tags : null, solution: d.ended ? p.moves : null, board: d.ended ? board(u) : null });
C('POST', '/api/chess/daily', ({ user }) => { const day = today(); run('INSERT OR IGNORE INTO chess_daily(day,user_id,started) VALUES(?,?,?)', day, user.id, Date.now()); return { day, ...sheet(dailyFor(day), daily(day, user.id), user) }; });
C('POST', '/api/chess/daily/:action', ({ user, p: { action }, body }) => {
  const day = today(); need(body.day === day, 409, 'Le problème du jour a changé. Reviens à l’accueil des échecs.'); const p = dailyFor(day), d = daily(day, user.id); need(d, 409, 'Ouvre d’abord le problème du jour.');
  const save = f => { const n = { ...d, ...f }; run('UPDATE chess_daily SET step=?,errors=?,hints=?,ended=?,solved=? WHERE day=? AND user_id=?', n.step, n.errors, n.hints, n.ended ?? null, n.solved, day, user.id); return sheet(p, n, user); };
  if (d.ended) return sheet(p, d, user);
  if (action === 'hint') return { ...save({ hints: d.hints + 1 }), from: p.moves[d.step].slice(0, 2) };
  if (action === 'solution') return save({ ended: Date.now(), solved: 0 });
  need(action === 'move', 404, 'Action inconnue.'); need(/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(body.move || ''), 400, 'Coup invalide.');
  const g = position(p, d.step); let ok = body.move === p.moves[d.step], mate = false;
  try { g.move(body.move); mate = g.isCheckmate(); } catch { need(false, 400, 'Coup impossible.'); }
  if (mate) ok = true; // plusieurs mats possibles : tous sont bons
  if (!ok) return { ...save({ errors: d.errors + 1 }), ok: false };
  if (mate || d.step + 1 >= p.moves.length) { const r = tx(() => { const clean = d.errors + d.hints === 0; finish(user, p, clean); const s = save({ step: Math.min(p.moves.length, d.step + 1), ended: Date.now(), solved: 1 }); return { ...s, gain: award(user.id, 'chess', 'Problème du jour', parts(p, clean, true)) }; }); return { ...r, ok: true }; }
  return { ...save({ step: d.step + 2 }), ok: true, reply: p.moves[d.step + 1] };
});

// ---- À volonté ----
function finish(u, p, clean) { // classement façon Elo, qui bouge plus vite au début
  const m = me(u), k = m.played < 25 ? 48 : 24, e = 1 / (1 + 10 ** ((p.rating - m.rating) / 400)), rating = Math.max(400, Math.round(m.rating + k * ((clean ? 1 : 0) - e))), streak = clean ? m.streak + 1 : 0;
  run('UPDATE chess_users SET rating=?,played=played+1,solved=solved+?,streak=?,best=max(best,?),issued=NULL WHERE user_id=?', rating, clean ? 1 : 0, streak, streak, u.id);
  run('INSERT OR IGNORE INTO chess_seen VALUES(?,?)', u.id, p.id); return { rating, change: rating - m.rating, streak };
}
C('POST', '/api/chess/next', ({ user, body }) => {
  const m = me(user), seen = new Set(all('SELECT pid FROM chess_seen WHERE user_id=?', user.id).map(r => r.pid)), th = body.theme && body.theme !== 'tous' ? String(body.theme) : null; need(!th || TAGS.includes(th), 400, 'Thème inconnu.');
  const base = th ? P.filter(p => p.tags.includes(th)) : P, day = dailyFor(today()).id, R = Math.min(1950, Math.max(800, m.rating)); let list = [];
  if (body.level === 'adapte') for (let w = 75; list.length < 12 && w < 2000; w *= 2) list = base.filter(p => Math.abs(p.rating - R) <= w && !seen.has(p.id) && p.id !== day);
  else { const l = LEVELS[body.level]; need(l, 400, 'Niveau inconnu.'); const band = base.filter(p => p.rating >= l[0] && p.rating < l[1] && p.id !== day); list = band.filter(p => !seen.has(p.id)); if (!list.length) list = band; }
  if (!list.length) list = base; need(list.length, 404, 'Aucun problème de ce thème à ce niveau. Essaie un autre niveau.');
  const p = list[Math.floor(Math.random() * list.length)]; run('UPDATE chess_users SET issued=? WHERE user_id=?', p.id, user.id);
  return { id: p.id, fen: p.fen, moves: p.moves, rating: p.rating, tags: p.tags, me: m.rating };
});
C('POST', '/api/chess/result', ({ user, body }) => { const m = me(user); if (!m.issued || m.issued !== body.id) return { rating: m.rating, change: 0, streak: m.streak }; const p = byId.get(m.issued); return tx(() => { const f = finish(user, p, body.clean === true); run('INSERT INTO chess_log(user_id,pid,clean,shown,rating,change,at) VALUES(?,?,?,?,?,?,?)', user.id, p.id, body.clean === true ? 1 : 0, body.shown === true ? 1 : 0, f.rating, f.change, Date.now()); return { ...f, gain: body.shown === true ? null : award(user.id, 'chess', 'Problème ' + KIND[kind(p.rating)], parts(p, body.clean === true)) }; }); });
C('GET', '/api/chess/themes', () => { const n = {}; for (const p of P) for (const t of p.tags) { const l = Object.keys(LEVELS).find(k => p.rating < LEVELS[k][1]); ((n[t] ??= {})[l] = (n[t][l] || 0) + 1); } return n; });
