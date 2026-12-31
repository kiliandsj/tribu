// Mot le plus long : neuf lettres, une minute. Tirage du jour, séries, et battles jouées en direct.
import { readFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { all, get, run, exec, tx } from '../db.js';
import { need, id, defineModule, closeTo, userModules, send, online } from '../core.js';
import { award, gainOf, gameXp, today, shift } from '../progress.js';
import { plain } from '../../public/shared/word.js';

exec(`CREATE TABLE IF NOT EXISTS long_games(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, kind TEXT NOT NULL, day TEXT NOT NULL, draws TEXT NOT NULL, words TEXT NOT NULL, round INTEGER NOT NULL DEFAULT 0, until INTEGER, ended INTEGER, points INTEGER, max INTEGER);
CREATE INDEX IF NOT EXISTS long_user ON long_games(user_id,kind,day);
CREATE TABLE IF NOT EXISTS long_duels(id INTEGER PRIMARY KEY, p1 INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, p2 INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, state TEXT NOT NULL, created INTEGER NOT NULL, start_at INTEGER, draws TEXT, w1 TEXT, w2 TEXT, ended INTEGER, winner INTEGER, reason TEXT, s1 INTEGER, s2 INTEGER, max INTEGER);`);
const SIZE = 9, ROUNDS = 5, SOLO = 6e4, DUEL = 45e3, PAUSE = 9e3, COUNT = 5e3, INVITE = 15 * 6e4, LATE = 700;

// ---- Dictionnaire et tirages ----
const [seedLine, wordLine] = readFileSync(new URL('../data/lettres.txt', import.meta.url), 'utf8').trim().split('\n'), SEEDS = seedLine.split(' ');
const mask = w => { let m = 0; for (let i = 0; i < w.length; i++) m |= 1 << (w.charCodeAt(i) - 97); return m; };
const WORDS = wordLine.split(' ').map(x => { const hidden = x[0] === '!', show = hidden ? x.slice(1) : x, w = plain(show); return { w, show, hidden, m: mask(w) }; }), DICT = new Map(WORDS.map(x => [x.w, x])); // triés par longueur, puis par fréquence
const fits = (w, letters) => { const l = [...letters]; for (const c of w) { const i = l.indexOf(c); if (i < 0) return false; l.splice(i, 1); } return true; };
const memo = new Map();
export function solve(letters) { // le meilleur du tirage : les mots les plus longs, les plus courants d'abord
  if (memo.has(letters)) return memo.get(letters); const m = mask(letters), best = []; let len = 0;
  for (const x of WORDS) { if (len && x.w.length < len) break; if (!x.hidden && !(x.m & ~m) && fits(x.w, letters)) { len = x.w.length; if (best.length < 8) best.push(x.show); } }
  const r = { len, best }; if (memo.size > 500) memo.clear(); memo.set(letters, r); return r;
}
const BAG = 'eeeeeeeeaaaaaiiiiiooouuussssnnnnrrrrttttllllddmmmccppbfghvq';
export function draw(rand = n => randomInt(n)) {
  for (;;) { const l = [...SEEDS[rand(SEEDS.length)]]; while (l.length < SIZE) l.push(BAG[rand(BAG.length)]); for (let i = SIZE - 1; i; i--) { const j = rand(i + 1); [l[i], l[j]] = [l[j], l[i]]; } const s = l.join(''), v = l.filter(c => 'aeiouy'.includes(c)).length; if (v >= 3 && v <= 6 && !DICT.has(s)) return s; }
}
function dailyDraw(day) { let s = Math.round(Date.parse(day + 'T00:00:00Z') / 864e5) * 48271 % 2147483647; for (let i = 0; i < 5; i++) s = s * 16807 % 2147483647; return draw(n => (s = s * 16807 % 2147483647) % n); }
// Vérifie un mot proposé ; renvoie un refus en clair, ou null.
const refusal = (w, letters, have) => w.length < 3 ? 'Trois lettres minimum' : !fits(w, letters) ? 'Lettres non disponibles' : !DICT.has(w) ? 'Mot absent du dictionnaire' : have.includes(w) ? 'Mot déjà proposé' : null;
const longest = l => l.reduce((a, w) => w.length > a.length ? w : a, ''), show = w => DICT.get(w)?.show || w, sorted = l => [...l].sort((a, b) => b.length - a.length).map(show);
const clean = b => { const w = plain(b.word || ''); need(/^[a-z]{1,9}$/.test(w), 400, 'Mot invalide.'); return w; };

const num = (sql, ...a) => get(sql, ...a)?.n || 0, count = (uid, w) => num(`SELECT count(*) n FROM long_games WHERE user_id=? AND ended IS NOT NULL AND ${w}`, uid);
const rounds = uid => all('SELECT draws,words FROM long_games WHERE user_id=? AND ended IS NOT NULL', uid).flatMap(g => { const w = JSON.parse(g.words); return JSON.parse(g.draws).map((d, i) => [d, longest(w[i] || [])]); })
  .concat(all(`SELECT * FROM long_duels WHERE state='ended' AND draws IS NOT NULL AND (p1=? OR p2=?)`, uid, uid).flatMap(d => { const w = JSON.parse(d.p1 === uid ? d.w1 : d.w2); return JSON.parse(d.draws).map((x, i) => [x, longest(w[i] || [])]); }));
function streaks(uid) { let n = 0, best = 0, prev = null; for (const { day } of all(`SELECT DISTINCT day FROM long_games WHERE user_id=? AND kind='jour' AND ended IS NOT NULL AND points>0 ORDER BY day`, uid)) { n = prev && shift(prev, 1) === day ? n + 1 : 1; best = Math.max(best, n); prev = day; } return { best, now: prev && prev >= shift(today(), -1) ? n : 0 }; }
const badges = [
  { id: 'l1', name: 'Première série', desc: 'Terminer une série de cinq tirages', icon: 'grid', xp: 25, goal: 1, n: u => count(u, `kind='serie'`) },
  { id: 'l10', name: 'Dix séries', desc: 'Terminer dix séries', icon: 'grid', xp: 50, goal: 10, n: u => count(u, `kind='serie'`) },
  { id: 'l70', name: 'Soixante-dix séries', desc: 'Terminer soixante-dix séries', icon: 'trophy', xp: 150, goal: 70, n: u => count(u, `kind='serie'`) },
  { id: 'l9', name: 'Neuf sur neuf', desc: 'Placer les neuf lettres dans un seul mot', icon: 'star', xp: 100, goal: 9, n: u => Math.max(0, ...rounds(u).map(r => r[1].length)) },
  { id: 'lmax', name: 'Rien au-dessus', desc: 'Trouver un mot de la longueur maximale du tirage', icon: 'target', xp: 50, goal: 1, n: u => rounds(u).some(([d, w]) => w && w.length >= solve(d).len) ? 1 : 0 },
  { id: 'ld1', name: 'Tirage du jour', desc: 'Jouer un tirage du jour', icon: 'sun', xp: 25, goal: 1, n: u => count(u, `kind='jour' AND points>0`) },
  { id: 'ld7', name: 'Semaine de tirages', desc: 'Jouer sept tirages du jour de suite', icon: 'crown', xp: 100, goal: 7, n: u => streaks(u).best },
  { id: 'lv', name: 'Le dernier mot', desc: 'Gagner une battle', icon: 'bolt', xp: 75, goal: 1, n: u => num(`SELECT count(*) n FROM long_duels WHERE winner=? AND reason='played'`, u) },
];
const XP = { jour: 10, serie: 50, duel: 45 }, DAILY = 30, WIN = .3;
const rules = [['Tirage du jour', `jusqu’à ${XP.jour}, +${DAILY}`], ['Série de cinq tirages', 'jusqu’à ' + XP.serie], ['Battle', 'jusqu’à ' + XP.duel], ['Battle gagnée', '+30 %'], ['Lettres manquées', 'réduisent le gain']];
const lines = (label, x, points, max) => { const r = max ? (points / max) ** 2 : 0; return [[label, x], ['Lettres manquées', -x * (1 - r)]]; };

function history(uid, before, n) {
  const solo = all('SELECT * FROM long_games WHERE user_id=? AND ended IS NOT NULL AND ended<? ORDER BY ended DESC LIMIT ?', uid, before, n).map(g => { const w = JSON.parse(g.words); return { at: g.ended, title: g.kind === 'jour' ? 'Tirage du jour' : 'Série de cinq tirages', text: `${g.points} lettres sur ${g.max}`, good: g.points >= g.max ? 1 : 0, more: { draws: JSON.parse(g.draws).map((d, i) => ({ letters: d, mine: show(longest(w[i] || [])), best: solve(d).best[0] })) } }; });
  const duels = all(`SELECT * FROM long_duels WHERE state='ended' AND ended<? AND (p1=? OR p2=?) ORDER BY ended DESC LIMIT ?`, before, uid, uid, n).map(d => { const a = d.p1 === uid; return { at: d.ended, title: `Battle contre ${name(a ? d.p2 : d.p1)}`, text: d.reason === 'forfeit' ? (d.winner === uid ? 'Gagnée par abandon' : 'Abandonnée') : `${d.winner === uid ? 'Gagnée' : d.winner ? 'Perdue' : 'Égalité'}, ${a ? d.s1 : d.s2} à ${a ? d.s2 : d.s1}`, good: d.winner === uid ? 1 : d.winner ? -1 : 0, more: { link: 'long/battle/' + d.id } }; });
  return [...solo, ...duels].sort((a, b) => b.at - a.at).slice(0, n);
}
const L = defineModule({ id: 'long', name: 'Mot le plus long', game: true, badges, rules, history, home: u => { const d = dayGame(u.id); return { daily: d?.ended ? { points: d.points, max: d.max } : null, days: streaks(u.id).now, duels: openDuels(u) }; } });

// ---- Seul : tirage du jour et séries ----
const dayGame = uid => get(`SELECT * FROM long_games WHERE user_id=? AND kind='jour' AND day=?`, uid, today());
const mineGame = (gid, u) => { const g = get('SELECT * FROM long_games WHERE id=? AND user_id=?', id(gid), u.id); need(g, 404, 'Partie introuvable.'); return g; };
function board(u) { const near = closeTo(u); return all(`SELECT g.*, u.name, u.is_admin FROM long_games g JOIN users u ON u.id=g.user_id WHERE g.kind='jour' AND g.day=? AND g.ended IS NOT NULL AND u.disabled=0`, today()).filter(g => near({ id: g.user_id, is_admin: g.is_admin })).sort((a, b) => b.points - a.points || a.ended - b.ended).map(g => ({ name: g.name, me: g.user_id === u.id, points: g.points, word: show(longest(JSON.parse(g.words)[0] || [])) })); }
function view(g, u, extra = {}) {
  const draws = JSON.parse(g.draws), words = JSON.parse(g.words), now = Date.now(), over = !!g.ended, closed = over || !g.until || now > g.until + LATE, k = over ? draws.length : closed ? g.round + 1 : g.round;
  return { id: g.id, kind: g.kind, n: draws.length, round: g.round, phase: over ? 'over' : closed ? 'recap' : 'play', letters: draws[Math.min(g.round, draws.length - 1)], until: closed ? null : g.until, now, words: sorted(words[g.round] || []),
    results: draws.slice(0, k).map((d, i) => ({ letters: d, mine: show(longest(words[i] || [])), len: longest(words[i] || []).length, max: solve(d).len, best: solve(d).best })), points: over ? g.points : words.reduce((s, w) => s + longest(w).length, 0), max: draws.slice(0, k).reduce((s, d) => s + solve(d).len, 0), board: over && g.kind === 'jour' && g.day === today() ? board(u) : null, ...extra };
}
function begin(u, kind, draws) { const w = JSON.stringify(draws.map(() => [])), gid = Number(run('INSERT INTO long_games(user_id,kind,day,draws,words,until) VALUES(?,?,?,?,?,?)', u.id, kind, today(), JSON.stringify(draws), w, Date.now() + SOLO).lastInsertRowid); return get('SELECT * FROM long_games WHERE id=?', gid); }
function finish(g, u) {
  return tx(() => {
    const draws = JSON.parse(g.draws), words = JSON.parse(g.words), points = words.reduce((s, w) => s + longest(w).length, 0), max = draws.reduce((s, d) => s + solve(d).len, 0), at = Date.now();
    run('UPDATE long_games SET ended=?,points=?,max=? WHERE id=?', at, points, max, g.id); Object.assign(g, { ended: at, points, max });
    const day = g.kind === 'jour'; return view(g, u, { gain: points ? award(u.id, 'long', day ? 'Tirage du jour' : 'Série de cinq tirages', [...lines(day ? 'Tirage' : 'Cinq tirages', XP[g.kind], points, max), ['Tirage du jour', day ? DAILY : 0]]) : null });
  });
}
// Une partie quittée en route se termine d'elle-même : le tirage du jour ne peut pas être rejoué.
const tidy = (g, u) => { if (g && !g.ended && g.kind === 'jour' && Date.now() > g.until + LATE) finish(g, u); return g; };

L('GET', '/api/long', ({ user }) => {
  const d = tidy(dayGame(user.id), user), s = get(`SELECT * FROM long_games WHERE user_id=? AND kind='serie' AND ended IS NULL ORDER BY id DESC LIMIT 1`, user.id), r = get('SELECT max(points*1000/max) n FROM long_games WHERE user_id=? AND kind=\'serie\' AND ended IS NOT NULL', user.id).n;
  return { xp: gameXp(user.id, 'long'), daily: d ? d.ended ? { points: d.points, max: d.max, word: show(longest(JSON.parse(d.words)[0])) } : { live: true } : null, days: streaks(user.id).now, board: board(user), serie: s ? { id: s.id, round: s.round + 1 } : null, series: count(user.id, `kind='serie'`), record: r === null ? null : Math.round(r / 10), top: show(rounds(user.id).reduce((a, [, w]) => w.length > a.length ? w : a, '')),
    duels: openDuels(user), opponents: opponents(user).map(o => { const r = get(`SELECT coalesce(sum(winner=?),0) w, coalesce(sum(winner=?),0) l FROM long_duels WHERE state='ended' AND ((p1=? AND p2=?) OR (p1=? AND p2=?))`, user.id, o.id, user.id, o.id, o.id, user.id); return { id: o.id, name: o.name, online: online(o.id), won: r.w, lost: r.l }; }) };
});
L('POST', '/api/long/jour', ({ user }) => view(tidy(dayGame(user.id), user) || begin(user, 'jour', [dailyDraw(today())]), user));
L('POST', '/api/long/serie', ({ user, body }) => {
  const s = get(`SELECT * FROM long_games WHERE user_id=? AND kind='serie' AND ended IS NULL ORDER BY id DESC LIMIT 1`, user.id); if (s && !body.fresh) return view(s, user);
  run(`DELETE FROM long_games WHERE user_id=? AND kind='serie' AND ended IS NULL`, user.id); return view(begin(user, 'serie', Array.from({ length: ROUNDS }, () => draw())), user);
});
L('DELETE', '/api/long/serie', ({ user }) => { run(`DELETE FROM long_games WHERE user_id=? AND kind='serie' AND ended IS NULL`, user.id); return { ok: true }; });
L('POST', '/api/long/solo/:id/:action', ({ user, p, body }) => {
  const g = mineGame(p.id, user); if (g.ended || body.round !== g.round) return view(g, user);
  const words = JSON.parse(g.words), draws = JSON.parse(g.draws), live = g.until && Date.now() <= g.until + LATE;
  if (p.action === 'word') { if (!live) return view(g, user, { refused: 'Temps écoulé' }); const w = clean(body), no = refusal(w, draws[g.round], words[g.round]); if (no) return view(g, user, { refused: no }); words[g.round].push(w); g.words = JSON.stringify(words); run('UPDATE long_games SET words=? WHERE id=?', g.words, g.id); return view(g, user, { ok: w.length }); }
  if (p.action === 'stop') { g.until = null; run('UPDATE long_games SET until=NULL WHERE id=?', g.id); return g.round + 1 >= draws.length ? finish(g, user) : view(g, user); }
  need(p.action === 'next', 404, 'Action inconnue.'); if (live) return view(g, user); if (g.round + 1 >= draws.length) return finish(g, user);
  g.round++; g.until = Date.now() + SOLO; run('UPDATE long_games SET round=?,until=? WHERE id=?', g.round, g.until, g.id); return view(g, user);
});

// ---- Battle : tout est calé sur l'horloge du serveur, les deux joueurs voient le même tirage au même instant ----
const name = uid => get('SELECT name FROM users WHERE id=?', uid)?.name, duel = did => get('SELECT * FROM long_duels WHERE id=?', did), STEP = DUEL + PAUSE, endOf = d => d.start_at + ROUNDS * STEP - PAUSE;
const opponents = u => { const near = closeTo(u); return all('SELECT * FROM users WHERE disabled=0 AND id<>? ORDER BY name', u.id).filter(o => userModules(o).includes('long') && near(o)); };
function duelView(d, uid) {
  const a = d.p1 === uid, now = Date.now(), opp = a ? d.p2 : d.p1, base = { id: d.id, kind: 'duel', n: ROUNDS, state: d.state, reason: d.reason, now, created: d.created, incoming: !a, startAt: d.start_at, endedAt: d.ended, opponent: { id: opp, name: name(opp), online: online(opp) }, winner: d.winner, won: d.winner === uid };
  if (!d.draws || (d.state === 'active' && now < d.start_at)) return { ...base, phase: d.state === 'active' ? 'count' : d.state === 'ended' ? 'over' : d.state, results: [], points: 0, theirs: 0, gain: null };
  const draws = JSON.parse(d.draws), w = JSON.parse(a ? d.w1 : d.w2), o = JSON.parse(a ? d.w2 : d.w1), over = d.state === 'ended', round = over ? ROUNDS - 1 : Math.min(ROUNDS - 1, Math.floor((now - d.start_at) / STEP)), t = d.start_at + round * STEP, play = !over && now < t + DUEL, k = over ? Math.max(0, Math.min(ROUNDS, Math.floor((d.ended + PAUSE + 50 - d.start_at) / STEP))) : play ? round : round + 1, L2 = x => longest(x || []);
  return { ...base, phase: over ? 'over' : play ? 'play' : 'recap', round, letters: draws[round], until: over ? null : play ? t + DUEL : t + STEP, words: play ? sorted(w[round] || []) : [], oppLen: play ? L2(o[round]).length : 0,
    results: draws.slice(0, k).map((x, i) => ({ letters: x, mine: show(L2(w[i])), len: L2(w[i]).length, theirs: show(L2(o[i])), theirLen: L2(o[i]).length, max: solve(x).len, best: solve(x).best })), points: w.slice(0, k).reduce((s, x) => s + L2(x).length, 0), theirs: o.slice(0, k).reduce((s, x) => s + L2(x).length, 0), gain: over ? gainOf(uid, 'long:' + d.id) : null };
}
const ping = did => { const d = duel(did); for (const u of [d.p1, d.p2]) send(u, 'duel', { duel: duelView(d, u) }); };
function settle(did, forfeit) {
  const d = duel(did); if (d.state !== 'active') return;
  tx(() => {
    const now = Date.now(), sum = j => JSON.parse(j).reduce((s, w) => s + longest(w).length, 0), s1 = sum(d.w1), s2 = sum(d.w2), max = JSON.parse(d.draws).reduce((s, x) => s + solve(x).len, 0), winner = forfeit ? (forfeit === d.p1 ? d.p2 : d.p1) : s1 === s2 ? null : s1 > s2 ? d.p1 : d.p2;
    run(`UPDATE long_duels SET state='ended',ended=?,winner=?,reason=?,s1=?,s2=?,max=? WHERE id=?`, now, winner, forfeit ? 'forfeit' : 'played', s1, s2, max, did);
    for (const [u, s] of [[d.p1, s1], [d.p2, s2]]) if (u !== forfeit && s) { const l = lines('Battle', XP.duel, s, max); award(u, 'long', winner === u ? 'Battle gagnée' : 'Battle jouée', [...l, ['Victoire', winner === u ? (l[0][1] + l[1][1]) * WIN : 0]], 'long:' + did); }
  }); ping(did);
}
function sweep() {
  const now = Date.now();
  for (const d of all(`SELECT * FROM long_duels WHERE state='active' AND start_at<?`, now - ROUNDS * STEP + PAUSE)) settle(d.id);
  for (const d of all(`SELECT * FROM long_duels WHERE state='pending' AND created<?`, now - INVITE)) { run(`UPDATE long_duels SET state='declined',reason='expired',ended=? WHERE id=?`, now, d.id); ping(d.id); }
}
setInterval(sweep, 2e4).unref();
const openDuels = u => { sweep(); return all(`SELECT * FROM long_duels WHERE state IN('pending','active') AND (p1=? OR p2=?) ORDER BY id DESC`, u.id, u.id).map(d => duelView(d, u.id)); };
const busy = uid => get(`SELECT 1 FROM long_duels WHERE state='active' AND (p1=? OR p2=?)`, uid, uid);
const mineDuel = (did, u) => { sweep(); const d = duel(id(did)); need(d && (d.p1 === u.id || d.p2 === u.id), 404, 'Battle introuvable.'); return d; };
L('POST', '/api/long/duels', ({ user, body }) => {
  sweep(); const o = opponents(user).find(o => o.id === Number(body.opponent)); need(o, 404, 'Adversaire introuvable.'); need(!busy(user.id), 409, 'Tu as déjà une battle en cours.');
  for (const d of all(`SELECT id FROM long_duels WHERE state='pending' AND p1=?`, user.id)) { run(`UPDATE long_duels SET state='declined',reason='cancelled',ended=? WHERE id=?`, Date.now(), d.id); ping(d.id); }
  const did = Number(run(`INSERT INTO long_duels(p1,p2,state,created) VALUES(?,?,'pending',?)`, user.id, o.id, Date.now()).lastInsertRowid); ping(did); return duelView(duel(did), user.id);
});
L('GET', '/api/long/duels/:id', ({ user, p }) => duelView(mineDuel(p.id, user), user.id));
L('POST', '/api/long/duels/:id/:action', ({ user, p, body }) => {
  const d = mineDuel(p.id, user), a = d.p1 === user.id, now = Date.now(), fresh = (x = {}) => ({ ...duelView(duel(d.id), user.id), ...x });
  if (p.action === 'accept') {
    need(d.state === 'pending' && !a, 409, 'Ce défi n’est plus disponible.'); need(!busy(user.id), 409, 'Tu as déjà une battle en cours.'); need(!busy(d.p1), 409, 'Ton adversaire joue déjà une battle.');
    const empty = JSON.stringify(Array.from({ length: ROUNDS }, () => [])); run(`UPDATE long_duels SET state='active',start_at=?,draws=?,w1=?,w2=? WHERE id=?`, now + COUNT, JSON.stringify(Array.from({ length: ROUNDS }, () => draw())), empty, empty, d.id); setTimeout(() => { try { settle(d.id); } catch (e) { console.error(e); } }, endOf(duel(d.id)) - now + LATE).unref();
  } else if (p.action === 'decline') { need(d.state === 'pending', 409, 'Ce défi n’est plus disponible.'); run(`UPDATE long_duels SET state='declined',reason=?,ended=? WHERE id=?`, a ? 'cancelled' : 'declined', now, d.id); }
  else if (p.action === 'forfeit') { need(d.state === 'active', 409, 'La battle est terminée.'); settle(d.id, user.id); return fresh(); }
  else {
    need(p.action === 'word', 404, 'Action inconnue.'); const v = duelView(d, user.id); if (d.state !== 'active') return v;
    const t = d.start_at + body.round * STEP; if (!Number.isInteger(body.round) || body.round < 0 || body.round >= ROUNDS || now < t || now > t + DUEL + LATE) return fresh({ refused: 'Temps écoulé' });
    const f = a ? 'w1' : 'w2', all2 = JSON.parse(d[f]), w = clean(body), no = refusal(w, JSON.parse(d.draws)[body.round], all2[body.round]); if (no) return fresh({ refused: no });
    const up = w.length > longest(all2[body.round]).length; all2[body.round].push(w); run(`UPDATE long_duels SET ${f}=? WHERE id=?`, JSON.stringify(all2), d.id); if (up) send(a ? d.p2 : d.p1, 'duel', { duel: duelView(duel(d.id), a ? d.p2 : d.p1) }); return fresh({ ok: w.length });
  }
  ping(d.id); return fresh();
});
