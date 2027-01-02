import { Worker } from 'node:worker_threads';
import { all, get, run, tx } from '../db.js';
import { need, defineModule } from '../core.js';
import { award, gameXp } from '../progress.js';
import { arenaWins } from '../arena.js';
import { LEVELS, generate } from '../../public/shared/sudoku.js';

const PENALTY = 10_000;
const isLevel = l => need(LEVELS.some(x => x.id === l), 400, 'Niveau inconnu.');
// Réserve de grilles préparées en arrière-plan : une partie démarre sans attente.
const pool = Object.fromEntries(LEVELS.map(l => [l.id, []]));
const worker = new Worker(new URL('../puzzle-worker.js', import.meta.url)); worker.unref();
worker.on('error', e => console.error('Générateur :', e.message));
worker.on('message', ({ level, ...p }) => pool[level].push(p));
for (let k = 0; k < 4; k++) for (const l of LEVELS) worker.postMessage(l.id);
const take = level => { worker.postMessage(level); return pool[level].shift() || generate(level); };
const filled = s => 81 - s.split('0').length + 1;

// ---- XP : selon le niveau, moins les aides ; à plusieurs, selon la part de grille remplie ----
const XP = { facile: 50, moyen: 100, difficile: 180, expert: 300 }, WIN = .3, KIND = { facile: 'facile', moyen: 'moyenne', difficile: 'difficile', expert: 'expert' };
const soloParts = (level, holes, hints, errors) => { const x = XP[level], h = Math.min(1, 1.5 * hints / holes), e = (1 - h) * Math.min(.4, .04 * errors); return [['Grille ' + KIND[level], x], [`${hints} indice${hints > 1 ? 's' : ''}`, -x * h], [`${errors} erreur${errors > 1 ? 's' : ''}`, -x * e]]; };
const share = (b, uid) => { const base = filled(b.puzzle); return (filled(b.p1 === uid ? b.g1 : b.g2) - base) / (81 - base); };
const duelParts = (b, uid) => { const x = XP[b.level] * share(b, uid); return [['Duel', x], ['Victoire', b.winner === uid ? x * WIN : 0]]; }; // duels d'avant l'Arène
const num = (sql, ...a) => get(sql, ...a).n, solos = (uid, w = '1') => num(`SELECT count(*) n FROM solo_results WHERE user_id=? AND ${w}`, uid), wins = (uid, w = '1') => num(`SELECT count(*) n FROM battles WHERE winner=? AND reason='solved' AND ${w}`, uid) + arenaWins(uid, 'sudoku', w === '1' ? null : d => d.e === 0);
const badges = [
  { id: 's1', name: 'Première grille', desc: 'Terminer une grille', icon: 'grid', xp: 25, goal: 1, n: u => solos(u) },
  { id: 's10', name: 'Dix grilles', desc: 'Terminer dix grilles', icon: 'grid', xp: 50, goal: 10, n: u => solos(u) },
  { id: 's50', name: 'Cinquante grilles', desc: 'Terminer cinquante grilles', icon: 'trophy', xp: 150, goal: 50, n: u => solos(u) },
  { id: 's4', name: 'Les quatre niveaux', desc: 'Terminer une grille de chaque niveau', icon: 'star', xp: 75, goal: 4, n: u => num('SELECT count(DISTINCT level) n FROM solo_results WHERE user_id=?', u) },
  { id: 'spur', name: 'Main sûre', desc: 'Terminer une grille difficile ou expert sans erreur ni indice', icon: 'target', xp: 100, goal: 1, n: u => solos(u, `level IN('difficile','expert') AND hints=0 AND errors=0`) },
  { id: 'b1', name: 'Première victoire', desc: 'Gagner une partie dans l’Arène', icon: 'bolt', xp: 25, goal: 1, n: u => wins(u) },
  { id: 'b10', name: 'Dix victoires', desc: 'Gagner dix parties dans l’Arène', icon: 'crown', xp: 100, goal: 10, n: u => wins(u) },
  { id: 'bpur', name: 'Sans trembler', desc: 'Gagner une partie dans l’Arène sans aucune erreur', icon: 'check', xp: 50, goal: 1, n: u => wins(u, '(CASE WHEN p1=winner THEN e1 ELSE e2 END)=0') },
];
const sum = p => p.reduce((s, x) => s + x[1], 0);
const past = uid => all('SELECT * FROM solo_results WHERE user_id=?', uid).reduce((s, r) => s + Math.max(0, sum(soloParts(r.level, 52, r.hints, r.errors))), 0) + all(`SELECT * FROM battles WHERE state='ended' AND puzzle<>'' AND (p1=? OR p2=?)`, uid, uid).reduce((s, b) => s + (b.winner && !(b.reason === 'forfeit' && b.winner !== uid) ? sum(duelParts(b, uid)) : 0), 0);
const spent = s => `${s >= 3600 ? Math.floor(s / 3600) + ' h ' : ''}${Math.floor(s / 60) % 60} min ${String(Math.round(s) % 60).padStart(2, '0')}`, some = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
function history(uid, before, n) {
  const solo = all('SELECT * FROM solo_results WHERE user_id=? AND at<? ORDER BY at DESC LIMIT ?', uid, before, n).map(r => ({ at: r.at, title: 'Grille ' + KIND[r.level], text: [spent(r.seconds), r.errors && some(r.errors, 'erreur'), r.hints && some(r.hints, 'indice')].filter(Boolean).join(', ') + (r.errors + r.hints ? '' : ', sans faute'), good: r.errors + r.hints ? 0 : 1 }));
  const duels = all(`SELECT * FROM battles WHERE state='ended' AND ended_at<? AND (p1=? OR p2=?) ORDER BY ended_at DESC LIMIT ?`, before, uid, uid, n).map(b => ({ at: b.ended_at, title: `Duel contre ${name(b.p1 === uid ? b.p2 : b.p1)}`, text: b.reason === 'expired' ? 'Non terminé' : b.reason === 'forfeit' ? b.winner === uid ? 'Gagné par abandon' : 'Abandonné' : `${b.winner === uid ? 'Gagné' : 'Perdu'} en ${spent((b.ended_at - b.start_at) / 1000)}`, good: b.winner === uid ? 1 : b.winner ? -1 : 0 }));
  return [...solo, ...duels].sort((a, b) => b.at - a.at).slice(0, n);
}
const rules = [...LEVELS.map(l => [`Grille ${KIND[l.id]}`, XP[l.id]]), ['Chaque erreur', '−4 %'], ['Chaque indice', '−3 % environ'], ['Dans l’Arène', 'selon la part de grille remplie'], ['Adversaires battus', 'jusqu’à +30 %']];

const name = uid => get('SELECT name FROM users WHERE id=?', uid)?.name;
run(`UPDATE battles SET state=CASE state WHEN 'active' THEN 'ended' ELSE 'declined' END, reason='expired', ended_at=created WHERE state IN('pending','active')`); // duels restés ouverts avant l'Arène

// ---- Arène : même grille pour tous, une erreur bloque dix secondes, classement à l'arrivée ----
const part = (d, g) => { const base = filled(d.puzzle); return (filled(g) - base) / (81 - base); };
const arena = {
  choices: LEVELS.map(l => [l.id, l.name]), first: 'facile', end: (d, start) => start + (d.o?.time || 60) * 6e4,
  options: () => [{ id: 'wait', name: 'Après une erreur', first: 10, values: [[0, 'Rien', 'sans attente'], [5, '5 secondes', '5 s d’attente par erreur'], [10, '10 secondes', '10 s d’attente par erreur'], [30, '30 secondes', '30 s d’attente par erreur']] }, { id: 'time', name: 'Durée maximale', first: 60, values: [[10, '10 minutes'], [20, '20 minutes'], [30, '30 minutes'], [60, 'Une heure']] }], setup: level => { const g = take(level); return { level, puzzle: g.puzzle, solution: g.solution }; }, seat: d => ({ g: d.puzzle, e: 0, t: 0 }),
  play(d, p, { body, now }) {
    const me = p.data, cell = Number(body.cell), v = String(body.value); need(Number.isInteger(cell) && cell >= 0 && cell < 81 && /^[1-9]$/.test(v), 400, 'Coup invalide.'); if (now < me.t || me.g[cell] !== '0') return { idle: true };
    if (d.solution[cell] !== v) { me.e++; me.t = now + (d.o ? d.o.wait * 1e3 : PENALTY); return { wrong: true }; } me.g = me.g.slice(0, cell) + v + me.g.slice(cell + 1); if (me.g === d.solution) p.done = now; return { ok: true };
  },
  look: (d, p) => ({ puzzle: d.puzzle, grid: p.data.g, errors: p.data.e, blockedUntil: p.data.t }),
  rate: (d, p, { start }) => p.done ? { sort: [1, -p.done], value: spent((p.done - start) / 1000), note: some(p.data.e, 'erreur') } : { sort: [0, part(d, p.data.g), -p.data.e], value: Math.round(part(d, p.data.g) * 100) + ' %', note: some(p.data.e, 'erreur') },
  reward: (d, p) => [['Grille ' + KIND[d.level], XP[d.level] * part(d, p.data.g)]],
};
const soloOf = u => { const s = get('SELECT * FROM solo WHERE user_id=?', u.id); return s ? { level: s.level, puzzle: s.puzzle, solution: s.solution, updated: s.updated, ...JSON.parse(s.state) } : null; };

const S = defineModule({ id: 'sudoku', name: 'Sudoku', game: true, badges, past, rules, history, arena, home: u => { const s = soloOf(u); return { solo: s && { level: s.level, puzzle: s.puzzle, grid: s.grid, seconds: s.seconds } }; } });
S('GET', '/api/sudoku', ({ user }) => ({
  solo: soloOf(user), xp: gameXp(user.id, 'sudoku'),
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
    run('DELETE FROM solo WHERE user_id=?', user.id); return { ok: true, done: true, record: best === null || st.seconds < best, best, gain: award(user.id, 'sudoku', 'Grille ' + KIND[s.level], soloParts(s.level, 81 - filled(s.puzzle), st.hints, st.errors)) };
  });
  run('UPDATE solo SET state=?, updated=? WHERE user_id=?', JSON.stringify(st), Date.now(), user.id); return { ok: true };
});
