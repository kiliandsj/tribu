import { Worker } from 'node:worker_threads';
import { all, get, run, tx } from '../db.js';
import { need, id, defineModule, userGroups, userModules, send, online } from '../core.js';
import { LEVELS, generate } from '../../public/shared/sudoku.js';

const PENALTY = 10_000, COUNTDOWN = 5_000, INVITE = 15 * 6e4, MAX = 3 * 36e5;
const isLevel = l => need(LEVELS.some(x => x.id === l), 400, 'Niveau inconnu.');
// Réserve de grilles préparées en arrière-plan : une partie démarre sans attente.
const pool = Object.fromEntries(LEVELS.map(l => [l.id, []]));
const worker = new Worker(new URL('../puzzle-worker.js', import.meta.url)); worker.unref();
worker.on('error', e => console.error('Générateur :', e.message));
worker.on('message', ({ level, ...p }) => pool[level].push(p));
for (let k = 0; k < 4; k++) for (const l of LEVELS) worker.postMessage(l.id);
const take = level => { worker.postMessage(level); return pool[level].shift() || generate(level); };
const filled = s => 81 - s.split('0').length + 1;

function sweep() {
  const now = Date.now();
  for (const b of all(`SELECT * FROM battles WHERE (state='pending' AND created<?) OR (state='active' AND start_at<?)`, now - INVITE, now - MAX)) {
    run(`UPDATE battles SET state=?, reason='expired', ended_at=? WHERE id=?`, b.state === 'pending' ? 'declined' : 'ended', now, b.id); ping(b.id);
  }
}
setInterval(sweep, 3e4).unref();
const name = uid => get('SELECT name FROM users WHERE id=?', uid)?.name;
function view(b, uid) {
  const a = b.p1 === uid, now = Date.now(), live = b.state !== 'pending' && b.puzzle && now >= b.start_at, opp = a ? b.p2 : b.p1;
  const base = live ? filled(b.puzzle) : 0;
  return {
    id: b.id, level: b.level, state: b.state, reason: b.reason, now, created: b.created, incoming: !a, startAt: b.start_at, endedAt: b.ended_at,
    opponent: { id: opp, name: name(opp), online: online(opp) }, winner: b.winner, won: b.winner === uid,
    puzzle: live ? b.puzzle : null, grid: live ? (a ? b.g1 : b.g2) : null, total: 81 - base,
    mine: live ? filled(a ? b.g1 : b.g2) - base : 0, theirs: live ? filled(a ? b.g2 : b.g1) - base : 0,
    errors: a ? b.e1 : b.e2, theirErrors: a ? b.e2 : b.e1, blockedUntil: a ? b.t1 : b.t2, solution: b.state === 'ended' && live ? b.solution : null,
  };
}
const battle = (bid, u) => { sweep(); const b = get('SELECT * FROM battles WHERE id=?', id(bid)); need(b && (b.p1 === u.id || b.p2 === u.id), 404, 'Battle introuvable.'); return b; };
function ping(bid) { const b = get('SELECT * FROM battles WHERE id=?', bid); for (const u of [b.p1, b.p2]) send(u, 'battle', { battle: view(b, u) }); }
const active = uid => get(`SELECT * FROM battles WHERE state='active' AND (p1=? OR p2=?)`, uid, uid);
const open = u => { sweep(); return all(`SELECT * FROM battles WHERE state IN('pending','active') AND (p1=? OR p2=?) ORDER BY id DESC`, u.id, u.id).map(b => view(b, u.id)); };
const opponents = u => {
  const mine = new Set(userGroups(u).map(g => g.id));
  return all('SELECT * FROM users WHERE disabled=0 AND id<>? ORDER BY name', u.id)
    .filter(o => userModules(o).includes('sudoku') && (u.is_admin || o.is_admin || userGroups(o).some(g => mine.has(g.id))));
};
const score = uid => { const r = get(`SELECT count(*) n, coalesce(sum(winner=?),0) w FROM battles WHERE state='ended' AND winner IS NOT NULL AND (p1=? OR p2=?)`, uid, uid, uid); return { won: r.w, lost: r.n - r.w }; };
const soloOf = u => { const s = get('SELECT * FROM solo WHERE user_id=?', u.id); return s ? { level: s.level, puzzle: s.puzzle, solution: s.solution, updated: s.updated, ...JSON.parse(s.state) } : null; };

const S = defineModule({ id: 'sudoku', name: 'Sudoku', game: true, home: u => { const s = soloOf(u); return { solo: s && { level: s.level, puzzle: s.puzzle, grid: s.grid, seconds: s.seconds }, battles: open(u), score: score(u.id) }; } });
S('GET', '/api/sudoku', ({ user }) => ({
  solo: soloOf(user), battles: open(user), score: score(user.id),
  opponents: opponents(user).map(o => { const r = get(`SELECT coalesce(sum(winner=?),0) w, coalesce(sum(winner=?),0) l FROM battles WHERE state='ended' AND ((p1=? AND p2=?) OR (p1=? AND p2=?))`, user.id, o.id, user.id, o.id, o.id, user.id); return { id: o.id, name: o.name, online: online(o.id), won: r.w, lost: r.l }; }),
  stats: all('SELECT level, count(*) AS played, min(seconds) AS best FROM solo_results WHERE user_id=? GROUP BY level', user.id),
}));
S('POST', '/api/sudoku/solo', ({ user, body }) => {
  isLevel(body.level); const p = take(body.level), state = { grid: p.puzzle, notes: [], seconds: 0, hints: 0, errors: 0 };
  run('INSERT OR REPLACE INTO solo VALUES(?,?,?,?,?,?)', user.id, body.level, p.puzzle, p.solution, JSON.stringify(state), Date.now());
  return soloOf(user);
});
S('DELETE', '/api/sudoku/solo', ({ user }) => { run('DELETE FROM solo WHERE user_id=?', user.id); return { ok: true }; });
const count = (v, max) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));
S('PUT', '/api/sudoku/solo', ({ user, body }) => {
  const s = get('SELECT * FROM solo WHERE user_id=?', user.id);
  if (!s || s.puzzle !== body.puzzle) return { ok: false }; // partie remplacée depuis un autre appareil
  need(/^\d{81}$/.test(body.grid) && [...s.puzzle].every((c, i) => c === '0' || c === body.grid[i]), 400, 'Grille invalide.');
  const st = { grid: body.grid, notes: (Array.isArray(body.notes) ? body.notes : []).slice(0, 81).map(n => count(n, 511)), seconds: count(body.seconds, 359999), hints: count(body.hints, 81), errors: count(body.errors, 9999) };
  if (st.grid === s.solution) return tx(() => {
    const best = get('SELECT min(seconds) b FROM solo_results WHERE user_id=? AND level=?', user.id, s.level).b;
    run('INSERT INTO solo_results(user_id,level,seconds,hints,errors,at) VALUES(?,?,?,?,?,?)', user.id, s.level, st.seconds, st.hints, st.errors, Date.now());
    run('DELETE FROM solo WHERE user_id=?', user.id); return { ok: true, done: true, record: best === null || st.seconds < best, best };
  });
  run('UPDATE solo SET state=?, updated=? WHERE user_id=?', JSON.stringify(st), Date.now(), user.id); return { ok: true };
});

S('POST', '/api/sudoku/battles', ({ user, body }) => {
  sweep(); isLevel(body.level); const o = opponents(user).find(o => o.id === Number(body.opponent)); need(o, 404, 'Adversaire introuvable.');
  need(!active(user.id), 409, 'Tu as déjà une battle en cours.');
  for (const b of all(`SELECT id FROM battles WHERE state='pending' AND p1=?`, user.id)) { run(`UPDATE battles SET state='declined', reason='cancelled', ended_at=? WHERE id=?`, Date.now(), b.id); ping(b.id); }
  const bid = Number(run(`INSERT INTO battles(p1,p2,level,state,created) VALUES(?,?,?,'pending',?)`, user.id, o.id, body.level, Date.now()).lastInsertRowid);
  ping(bid); return view(get('SELECT * FROM battles WHERE id=?', bid), user.id);
});
S('GET', '/api/sudoku/battles/:id', ({ user, p }) => view(battle(p.id, user), user.id));
S('POST', '/api/sudoku/battles/:id/:action', ({ user, p, body }) => {
  let b = battle(p.id, user); const a = b.p1 === user.id, now = Date.now(), opp = a ? b.p2 : b.p1;
  const fresh = () => view(get('SELECT * FROM battles WHERE id=?', b.id), user.id);
  if (p.action === 'accept') {
    need(b.state === 'pending' && !a, 409, 'Ce défi n’est plus disponible.');
    need(!active(user.id), 409, 'Tu as déjà une battle en cours.'); need(!active(opp), 409, 'Ton adversaire joue déjà une battle.');
    const g = take(b.level);
    run(`UPDATE battles SET state='active', puzzle=?, solution=?, g1=?, g2=?, start_at=? WHERE id=?`, g.puzzle, g.solution, g.puzzle, g.puzzle, Date.now() + COUNTDOWN, b.id);
  } else if (p.action === 'decline') {
    need(b.state === 'pending', 409, 'Ce défi n’est plus disponible.');
    run(`UPDATE battles SET state='declined', reason=?, ended_at=? WHERE id=?`, a ? 'cancelled' : 'declined', now, b.id);
  } else if (p.action === 'forfeit') {
    need(b.state === 'active', 409, 'La battle est terminée.');
    run(`UPDATE battles SET state='ended', reason='forfeit', winner=?, ended_at=? WHERE id=?`, opp, now, b.id);
  } else if (p.action === 'move') {
    if (b.state !== 'active') return fresh();
    need(now >= b.start_at, 409, 'La battle n’a pas commencé.');
    const cell = Number(body.cell), v = String(body.value); need(Number.isInteger(cell) && cell >= 0 && cell < 81 && /^[1-9]$/.test(v), 400, 'Coup invalide.');
    const g = a ? b.g1 : b.g2, k = a ? 1 : 2;
    if (now < (a ? b.t1 : b.t2) || g[cell] !== '0') return { ...fresh(), result: 'ignored' };
    if (b.solution[cell] !== v) { run(`UPDATE battles SET e${k}=e${k}+1, t${k}=? WHERE id=?`, now + PENALTY, b.id); ping(b.id); return { ...fresh(), result: 'wrong' }; }
    const ng = g.slice(0, cell) + v + g.slice(cell + 1);
    run(`UPDATE battles SET g${k}=? WHERE id=?`, ng, b.id);
    if (ng === b.solution) run(`UPDATE battles SET state='ended', reason='solved', winner=?, ended_at=? WHERE id=?`, user.id, now, b.id);
    ping(b.id); return { ...fresh(), result: 'ok' };
  } else need(false, 404, 'Action inconnue.');
  ping(b.id); return fresh();
});
