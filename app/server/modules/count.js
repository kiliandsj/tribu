// Le compte est bon : six plaques, un nombre à atteindre. Compte du jour, séries, et parties dans l'Arène.
import { readFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { all, get, run, exec, tx } from '../db.js';
import { need, id, defineModule, closeTo } from '../core.js';
import { arenaWins, arenaPlays } from '../arena.js';
import { award, gameXp, today, shift } from '../progress.js';
import { calc, scoreOf, FULL } from '../../public/shared/count.js';

exec(`CREATE TABLE IF NOT EXISTS count_games(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, kind TEXT NOT NULL, day TEXT NOT NULL, draws TEXT NOT NULL, tries TEXT NOT NULL, round INTEGER NOT NULL DEFAULT 0, until INTEGER, ended INTEGER, points INTEGER);
CREATE INDEX IF NOT EXISTS count_user ON count_games(user_id,kind,day);`);
const ROUNDS = 5, SOLO = 9e4, GROUP = 6e4, PAUSE = 13e3, LATE = 900;
// Tirages préparés à l'avance, tous réalisables : « plaques|nombre|solution ».
const DRAWS = readFileSync(new URL('../data/comptes.txt', import.meta.url), 'utf8').trim().split('\n'), parse = i => { const [p, t, s] = DRAWS[i % DRAWS.length].split('|'); return { tiles: p.split(' ').map(Number), target: +t, best: s.split(' ') }; };
const draw = n => { const s = new Set(); while (s.size < n) s.add(randomInt(DRAWS.length)); return [...s]; }, daily = day => Math.round(Date.parse(day + 'T00:00:00Z') / 864e5) * 1237 % DRAWS.length;

// Rejoue les opérations envoyées ; renvoie le nombre obtenu, ou null si l'une d'elles est impossible.
function check(steps, tiles) {
  if (!Array.isArray(steps) || steps.length > 5) return null; const l = [...tiles]; let last = null;
  for (const s of steps) { const m = /^(\d{1,7})([-+*/])(\d{1,7})$/.exec(s); if (!m) return null; for (const x of [+m[1], +m[3]]) { const i = l.indexOf(x); if (i < 0) return null; l.splice(i, 1); } last = calc(+m[1], m[2], +m[3]); if (typeof last !== 'number') return null; l.push(last); }
  return last;
}
// Garde la proposition la plus proche. t = { v: nombre obtenu, s: opérations, ms: temps mis }
function keep(t, d, steps, ms) { const v = check(steps, d.tiles); if (v === null) return { refused: 'Calcul impossible' }; if (t && Math.abs(t.v - d.target) <= Math.abs(v - d.target)) return {}; return { t: { v, s: steps, ms: Math.round(ms) } }; }
const pointsOf = (t, d) => t ? scoreOf(t.v, d.target) : 0, sum = (tries, draws) => draws.reduce((s, i, k) => s + pointsOf(tries[k], parse(i)), 0), spent = tries => tries.reduce((s, t) => s + (t?.ms ?? 0), 0);
const resultOf = (i, t) => { const d = parse(i); return { tiles: d.tiles, target: d.target, mine: t?.v ?? null, steps: t?.s || [], points: pointsOf(t, d), ms: t?.ms ?? null, best: d.best }; };

const num = (sql, ...a) => get(sql, ...a)?.n || 0, count = (uid, w) => num(`SELECT count(*) n FROM count_games WHERE user_id=? AND ended IS NOT NULL AND ${w}`, uid);
const rounds = uid => all('SELECT draws,tries FROM count_games WHERE user_id=? AND ended IS NOT NULL', uid).flatMap(g => { const t = JSON.parse(g.tries); return JSON.parse(g.draws).map((d, i) => resultOf(d, t[i])); }).concat(arenaPlays(uid, 'count').flatMap(m => m.shared.draws.map((d, i) => resultOf(d, m.data.t[i]))));
function streaks(uid) { let n = 0, best = 0, prev = null; for (const { day } of all(`SELECT DISTINCT day FROM count_games WHERE user_id=? AND kind='jour' AND ended IS NOT NULL AND points>0 ORDER BY day`, uid)) { n = prev && shift(prev, 1) === day ? n + 1 : 1; best = Math.max(best, n); prev = day; } return { best, now: prev && prev >= shift(today(), -1) ? n : 0 }; }
const exact = uid => rounds(uid).filter(r => r.points === FULL);
const badges = [
  { id: 'cpt-c1', name: 'Le compte est bon', desc: 'Atteindre le nombre exact', icon: 'check', xp: 25, goal: 1, n: u => exact(u).length },
  { id: 'cpt-c50', name: 'Cinquante comptes', desc: 'Atteindre cinquante fois le nombre exact', icon: 'trophy', xp: 150, goal: 50, n: u => exact(u).length },
  { id: 'cpt-cs', name: 'Série parfaite', desc: 'Cinq comptes exacts dans la même série', icon: 'star', xp: 100, goal: 1, n: u => count(u, `kind='serie' AND points=${ROUNDS * FULL}`) },
  { id: 'cpt-cv', name: 'Calcul éclair', desc: 'Trouver le compte en moins de 15 secondes', icon: 'bolt', xp: 50, goal: 1, n: u => exact(u).filter(r => r.ms < 15e3).length },
  { id: 'cpt-cp', name: 'Toutes les plaques', desc: 'Trouver le compte en utilisant les six plaques', icon: 'grid', xp: 50, goal: 1, n: u => exact(u).filter(r => r.steps.length === 5).length },
  { id: 'cpt-cd1', name: 'Compte du jour', desc: 'Jouer un compte du jour', icon: 'sun', xp: 25, goal: 1, n: u => count(u, `kind='jour' AND points>0`) },
  { id: 'cpt-cd7', name: 'Semaine de comptes', desc: 'Jouer sept comptes du jour de suite', icon: 'crown', xp: 100, goal: 7, n: u => streaks(u).best },
  { id: 'cpt-ca', name: 'Maître des plaques', desc: 'Gagner une partie dans l’Arène', icon: 'bolt', xp: 75, goal: 1, n: u => arenaWins(u, 'count') },
];
const XP = { jour: 15, serie: 75, arena: 55 }, DAILY = 30;
const rules = [['Compte du jour', `jusqu’à ${XP.jour}, +${DAILY}`], ['Série de cinq comptes', 'jusqu’à ' + XP.serie], ['Dans l’Arène', 'jusqu’à ' + XP.arena], ['Adversaires battus', 'jusqu’à +30 %'], ['Écart avec le nombre', 'réduit le gain']];
const lines = (label, x, points, max) => [[label, x], ['Écart avec le nombre', -x * (1 - points / max)]];
const title = k => k === 'jour' ? 'Compte du jour' : 'Série de cinq comptes', hits = l => l.filter(r => r.points === FULL).length;
const history = (uid, before, n) => all('SELECT * FROM count_games WHERE user_id=? AND ended IS NOT NULL AND ended<? ORDER BY ended DESC LIMIT ?', uid, before, n).map(g => { const t = JSON.parse(g.tries), l = JSON.parse(g.draws).map((d, i) => resultOf(d, t[i])), k = hits(l); return { at: g.ended, title: title(g.kind), text: g.kind === 'jour' ? k ? 'Le compte est bon' : l[0].mine === null ? 'Aucun calcul' : `${l[0].mine} pour ${l[0].target}` : `${k} bon${k > 1 ? 's' : ''} sur ${l.length}, ${g.points} points`, good: k === l.length ? 1 : 0 }; });

// ---- Arène : mêmes plaques au même instant ; à points égaux, le plus rapide l'emporte ----
// Réglages de l'hôte : nombre de manches et durée de chacune.
const spanOf = d => d.o ? d.o.time * 1e3 : GROUP, stepOf = d => spanOf(d) + PAUSE, closed = (d, start, now, over) => over ? d.draws.length : Math.max(0, Math.min(d.draws.length, Math.floor((now - start + PAUSE) / stepOf(d))));
const arena = {
  choices: [['5', 'Cinq comptes']], first: '5', end: (d, start) => start + d.draws.length * stepOf(d) - PAUSE + LATE,
  options: () => [{ id: 'n', name: 'Nombre de comptes', first: 5, always: true, values: [[3, '3', '3 comptes'], [5, '5', '5 comptes'], [8, '8', '8 comptes'], [10, '10', '10 comptes']] }, { id: 'time', name: 'Temps par compte', first: 60, always: true, values: [[45, '45 secondes', '45 secondes par compte'], [60, '60 secondes', '60 secondes par compte'], [90, '90 secondes', '90 secondes par compte'], [120, '120 secondes', '120 secondes par compte']] }], setup: (c, o) => ({ draws: draw(o.n) }), seat: d => ({ t: d.draws.map(() => null) }),
  play(d, p, { body, now, start }) {
    const r = body.round, t = start + r * stepOf(d); if (!Number.isInteger(r) || r < 0 || r >= d.draws.length || now < t || now > t + spanOf(d) + LATE) return { idle: true, refused: 'Temps écoulé' };
    const k = keep(p.data.t[r], parse(d.draws[r]), body.steps, now - t); if (!k.t) return { idle: true, ...k }; p.data.t[r] = k.t; return { ok: true };
  },
  look(d, p, { start, now, over }) {
    const round = over ? d.draws.length - 1 : Math.min(d.draws.length - 1, Math.floor((now - start) / stepOf(d))), t = start + round * stepOf(d), play = !over && now < t + spanOf(d), { tiles, target } = parse(d.draws[round]);
    return { phase: play ? 'play' : 'recap', sealed: !play && !over && now > t + spanOf(d) + LATE, round, n: d.draws.length, tiles, target, until: over ? null : play ? t + spanOf(d) : t + stepOf(d), span: spanOf(d), mine: p.data.t[round]?.v ?? null, results: d.draws.slice(0, closed(d, start, now, over)).map((x, i) => resultOf(x, p.data.t[i])) };
  },
  turn: (d, p, i) => { const t = p.data.t[i], { target } = parse(d.draws[i]), gap = t && Math.abs(t.v - target); return { text: t ? String(t.v) : null, note: t ? gap ? `à ${gap} du compte` : `compte exact en ${Math.round(t.ms / 1000)} s` : 'aucun calcul', points: pointsOf(t, parse(d.draws[i])) }; },
  rate(d, p, { start, now, over }) { const k = closed(d, start, now, over), t = p.data.t.slice(0, k), n = sum(t, d.draws.slice(0, k)); return { sort: [n, -spent(t)], value: `${n} pts`, note: over ? `${hits(d.draws.map((x, i) => resultOf(x, p.data.t[i])))} sur ${d.draws.length} exacts` : null }; },
  reward: (d, p) => lines(`${d.draws.length} comptes`, XP.arena * d.draws.length / ROUNDS, sum(p.data.t, d.draws), d.draws.length * FULL),
};
const K = defineModule({ id: 'count', name: 'Le compte est bon', game: true, badges, rules, history, arena, home: u => { const d = dayGame(u.id); return { daily: d?.ended ? { points: d.points, max: FULL } : null, days: streaks(u.id).now }; } });

// ---- Seul : compte du jour et séries ----
const dayGame = uid => get(`SELECT * FROM count_games WHERE user_id=? AND kind='jour' AND day=?`, uid, today()), live = uid => get(`SELECT * FROM count_games WHERE user_id=? AND kind='serie' AND ended IS NULL ORDER BY id DESC LIMIT 1`, uid);
function board(u) { const near = closeTo(u); return all(`SELECT g.*, u.name, u.is_admin FROM count_games g JOIN users u ON u.id=g.user_id WHERE g.kind='jour' AND g.day=? AND g.ended IS NOT NULL AND u.disabled=0 AND u.guest=0`, today()).filter(g => near({ id: g.user_id, is_admin: g.is_admin })).map(g => { const t = JSON.parse(g.tries)[0]; return { name: g.name, me: g.user_id === u.id, points: g.points, v: t?.v ?? null, ms: t?.ms ?? 1e9 }; }).sort((a, b) => b.points - a.points || a.ms - b.ms); }
function view(g, u, extra = {}) {
  const draws = JSON.parse(g.draws), tries = JSON.parse(g.tries), now = Date.now(), over = !!g.ended, shut = over || !g.until || now > g.until + LATE, k = over ? draws.length : shut ? g.round + 1 : g.round, d = parse(draws[g.round]);
  return { id: g.id, kind: g.kind, n: draws.length, round: g.round, phase: over ? 'over' : shut ? 'recap' : 'play', tiles: d.tiles, target: d.target, until: shut ? null : g.until, span: SOLO, now, mine: tries[g.round]?.v ?? null, results: draws.slice(0, k).map((x, i) => resultOf(x, tries[i])), points: sum(tries, draws.slice(0, k)), max: k * FULL, board: over && g.kind === 'jour' && g.day === today() ? board(u) : null, ...extra };
}
const begin = (u, kind, draws) => get('SELECT * FROM count_games WHERE id=?', Number(run('INSERT INTO count_games(user_id,kind,day,draws,tries,until) VALUES(?,?,?,?,?,?)', u.id, kind, today(), JSON.stringify(draws), JSON.stringify(draws.map(() => null)), Date.now() + SOLO).lastInsertRowid));
function finish(g, u) {
  return tx(() => {
    const draws = JSON.parse(g.draws), points = sum(JSON.parse(g.tries), draws), max = draws.length * FULL, at = Date.now(), day = g.kind === 'jour'; run('UPDATE count_games SET ended=?,points=? WHERE id=?', at, points, g.id); Object.assign(g, { ended: at, points });
    return view(g, u, { gain: points ? award(u.id, 'count', title(g.kind), [...lines(day ? 'Compte' : 'Cinq comptes', XP[g.kind], points, max), ['Compte du jour', day ? DAILY : 0]]) : null });
  });
}
const tidy = (g, u) => { if (g && !g.ended && g.kind === 'jour' && (!g.until || Date.now() > g.until + LATE)) finish(g, u); return g; }; // le compte du jour ne se rejoue pas

K('GET', '/api/count', ({ user }) => {
  const d = tidy(dayGame(user.id), user), s = live(user.id), l = exact(user.id), t = d?.ended ? resultOf(JSON.parse(d.draws)[0], JSON.parse(d.tries)[0]) : null;
  return { xp: gameXp(user.id, 'count'), daily: d ? t ? { points: t.points, mine: t.mine, target: t.target } : { live: true } : null, days: streaks(user.id).now, board: board(user), serie: s ? { id: s.id, round: s.round + 1 } : null, series: count(user.id, `kind='serie'`), record: get(`SELECT max(points) n FROM count_games WHERE user_id=? AND kind='serie' AND ended IS NOT NULL`, user.id).n, exact: l.length, fast: l.length ? Math.min(...l.map(r => r.ms)) : null };
});
K('POST', '/api/count/jour', ({ user }) => view(tidy(dayGame(user.id), user) || begin(user, 'jour', [daily(today())]), user));
K('POST', '/api/count/serie', ({ user, body }) => { const s = live(user.id); if (s && !body.fresh) return view(s, user); run(`DELETE FROM count_games WHERE user_id=? AND kind='serie' AND ended IS NULL`, user.id); return view(begin(user, 'serie', draw(ROUNDS)), user); });
K('DELETE', '/api/count/serie', ({ user }) => { run(`DELETE FROM count_games WHERE user_id=? AND kind='serie' AND ended IS NULL`, user.id); return { ok: true }; });
K('POST', '/api/count/solo/:id/:action', ({ user, p, body }) => {
  const g = get('SELECT * FROM count_games WHERE id=? AND user_id=?', id(p.id), user.id); need(g, 404, 'Partie introuvable.'); if (g.ended || body.round !== g.round) return view(g, user);
  const draws = JSON.parse(g.draws), running = g.until && Date.now() <= g.until + LATE, stop = () => { g.until = null; run('UPDATE count_games SET until=NULL WHERE id=?', g.id); return g.kind === 'jour' ? finish(g, user) : view(g, user); };
  if (p.action === 'try') {
    if (!running) return view(g, user, { refused: 'Temps écoulé' }); const tries = JSON.parse(g.tries), d = parse(draws[g.round]), k = keep(tries[g.round], d, body.steps, Date.now() - (g.until - SOLO)); if (!k.t) return view(g, user, k);
    tries[g.round] = k.t; g.tries = JSON.stringify(tries); run('UPDATE count_games SET tries=? WHERE id=?', g.tries, g.id); return k.t.v === d.target ? stop() : view(g, user, { ok: true }); // compte exact : inutile d'attendre
  }
  if (p.action === 'stop') return stop();
  need(p.action === 'next', 404, 'Action inconnue.'); if (running) return view(g, user); if (g.round + 1 >= draws.length) return finish(g, user);
  g.round++; g.until = Date.now() + SOLO; run('UPDATE count_games SET round=?,until=? WHERE id=?', g.round, g.until, g.id); return view(g, user);
});
