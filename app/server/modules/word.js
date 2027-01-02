// Mot caché : un mot du jour commun, et des mots à volonté. Le mot à trouver ne quitte jamais le serveur avant la fin.
import { readFileSync } from 'node:fs';
import { FORMS, PROPER, unknown } from '../dico.js';
import { randomInt } from 'node:crypto';
import { all, get, run, exec, tx, addColumn } from '../db.js';
import { need, defineModule, closeTo } from '../core.js';
import { award, gameXp, today, shift } from '../progress.js';
import { LENGTHS, TRIES, HINTS, plain, marks } from '../../public/shared/word.js';

exec(`CREATE TABLE IF NOT EXISTS word_games(user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, slot TEXT NOT NULL, word TEXT NOT NULL, guesses TEXT NOT NULL DEFAULT '', hints TEXT NOT NULL DEFAULT '',
  started INTEGER NOT NULL, ended INTEGER, solved INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id,slot)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS word_log(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, word TEXT NOT NULL, len INTEGER NOT NULL, tries INTEGER NOT NULL, hints INTEGER NOT NULL, solved INTEGER NOT NULL, daily INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS word_log_user ON word_log(user_id);`);

addColumn('word_log', "guesses TEXT NOT NULL DEFAULT ''");
const [answers, others] = readFileSync(new URL('../data/mots.txt', import.meta.url), 'utf8').trim().split('\n').map(l => l.split(' '));
const NICE = new Map(answers.map(w => [plain(w), w])), KNOWN = new Set([...NICE.keys(), ...[...others, ...FORMS.keys()].filter(w => !PROPER.has(w))]), BY = Object.fromEntries(LENGTHS.map(n => [n, [...NICE.keys()].filter(w => w.length === n)]));
// De plus en plus long au fil de la semaine, du dimanche (8 lettres) au samedi.
const WEEK = [8, 5, 5, 6, 6, 7, 7];
export function dailyWord(day) { const n = Math.round(Date.parse(day + 'T00:00:00Z') / 864e5), l = BY[WEEK[new Date(day + 'T00:00:00Z').getUTCDay()]]; return l[(n * 7919 + 311) % l.length]; }

const list = s => s ? s.split(' ') : [], game = (uid, slot) => get('SELECT * FROM word_games WHERE user_id=? AND slot=?', uid, slot), secs = g => Math.round((g.ended - g.started) / 1000);
const num = (sql, ...a) => get(sql, ...a)?.n || 0, found = (uid, w = '1') => num(`SELECT count(*) n FROM word_log WHERE user_id=? AND solved=1 AND ${w}`, uid);
const solvedOn = (uid, day) => !!game(uid, day)?.solved;
function days(uid) { let d = today(), n = 0; if (!solvedOn(uid, d)) d = shift(d, -1); while (solvedOn(uid, d)) { n++; d = shift(d, -1); } return n; }
function longest(uid) { let n = 0, best = 0, prev; for (const { slot } of all(`SELECT slot FROM word_games WHERE user_id=? AND solved=1 AND slot<>'libre' ORDER BY slot`, uid)) { n = prev && shift(prev, 1) === slot ? n + 1 : 1; best = Math.max(best, n); prev = slot; } return best; }
const done = g => g?.ended ? { solved: !!g.solved, tries: list(g.guesses).length, hints: list(g.hints).length, seconds: secs(g) } : null;
// Le dessin des essais des autres n'apparaît qu'une fois sa propre partie finie.
function board(u) {
  const near = closeTo(u), show = !!game(u.id, today())?.ended;
  return all('SELECT g.*, u.name, u.is_admin FROM word_games g JOIN users u ON u.id=g.user_id WHERE g.slot=? AND g.ended IS NOT NULL AND u.disabled=0 AND u.guest=0', today()).filter(g => near({ id: g.user_id, is_admin: g.is_admin }))
    .map(g => ({ name: g.name, me: g.user_id === u.id, ...done(g), rows: show ? list(g.guesses).map(w => marks(w, g.word)) : null })).sort((a, b) => b.solved - a.solved || a.tries + a.hints - b.tries - b.hints || a.seconds - b.seconds);
}
const view = (g, u) => ({ key: g.started, len: g.word.length, rows: list(g.guesses).map(w => ({ w, m: marks(w, g.word) })), hints: Object.fromEntries(list(g.hints).map(i => [i, g.word[i]])), elapsed: (g.ended || Date.now()) - g.started, done: done(g), word: g.ended ? NICE.get(g.word) || g.word : null, board: g.ended && g.slot !== 'libre' ? board(u) : null });

const XP = { 5: 25, 6: 30, 7: 35, 8: 40 }, HINT = .3, LOST = .2, DAILY = 30;
const parts = (g, daily) => { const x = XP[g.word.length], h = list(g.hints).length; return g.solved ? [[`Mot de ${g.word.length} lettres`, x], [`${h} indice${h > 1 ? 's' : ''}`, -x * HINT * h], ['Mot du jour', daily ? DAILY : 0]] : [['Mot non trouvé', x * LOST]]; };
const badges = [
  { id: 'w1', name: 'Premier mot', desc: 'Trouver un mot', icon: 'grid', xp: 25, goal: 1, n: u => found(u) },
  { id: 'w30', name: 'Trente mots', desc: 'Trouver trente mots', icon: 'grid', xp: 50, goal: 30, n: u => found(u) },
  { id: 'w200', name: 'Deux cents mots', desc: 'Trouver deux cents mots', icon: 'trophy', xp: 150, goal: 200, n: u => found(u) },
  { id: 'wlen', name: 'Du court au long', desc: 'Trouver un mot de chaque longueur', icon: 'star', xp: 75, goal: 4, n: u => num('SELECT count(DISTINCT len) n FROM word_log WHERE user_id=? AND solved=1', u) },
  { id: 'w2', name: 'Fin limier', desc: 'Trouver un mot en deux essais, sans indice', icon: 'target', xp: 100, goal: 1, n: u => found(u, 'tries<=2 AND hints=0') },
  { id: 'wd1', name: 'Mot du jour', desc: 'Trouver un mot du jour', icon: 'sun', xp: 25, goal: 1, n: u => found(u, 'daily=1') },
  { id: 'wd7', name: 'Semaine de mots', desc: 'Trouver sept mots du jour de suite', icon: 'crown', xp: 100, goal: 7, n: longest },
  { id: 'w8', name: 'Grand mot', desc: 'Trouver un mot de huit lettres sans indice', icon: 'check', xp: 50, goal: 1, n: u => found(u, 'len=8 AND hints=0') },
];
const history = (uid, before, n) => all('SELECT * FROM word_log WHERE user_id=? AND at<? ORDER BY at DESC LIMIT ?', uid, before, n).map(r => { const g = r.guesses || (r.daily && get(`SELECT guesses FROM word_games WHERE user_id=? AND ended=? AND slot<>'libre'`, uid, r.at)?.guesses) || ''; return { at: r.at, title: `${r.daily ? 'Mot du jour' : 'Mot à volonté'} : ${NICE.get(r.word) || r.word}`, text: r.solved ? `Trouvé en ${r.tries} essai${r.tries > 1 ? 's' : ''}${r.hints ? `, ${r.hints} indice${r.hints > 1 ? 's' : ''}` : ''}` : 'Pas trouvé', good: r.solved ? 1 : -1, more: g ? { rows: list(g).map(w => ({ w, m: marks(w, r.word) })) } : null }; });
const rules = [...LENGTHS.map(n => [`Mot de ${n} lettres`, XP[n]]), ['Chaque indice', '−30 %'], ['Mot non trouvé', '20 % des XP'], ['Mot du jour trouvé', '+' + DAILY], ['Adversaires battus dans l’Arène', 'jusqu’à +30 %']];
// ---- Arène : même mot pour tous, sans indice. Le moins d'essais gagne, puis le plus rapide ----
const mmss = ms => `${Math.floor(ms / 6e4)} min ${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`, greens = (d, p) => Math.max(0, ...p.data.w.map(x => [...marks(x, d.word)].filter(m => m === '2').length));
const arena = {
  choices: LENGTHS.map(n => [String(n), `${n} lettres`]), first: '6', end: (d, start) => start + (d.o?.time || 10) * 6e4,
  options: () => [{ id: 'tries', name: 'Nombre d’essais', first: TRIES, values: [[TRIES, String(TRIES), TRIES + ' essais'], [5, '5', '5 essais'], [4, '4', '4 essais']] }, { id: 'help', name: 'Première lettre', first: 0, values: [[0, 'Cachée', 'première lettre cachée'], [1, 'Donnée', 'première lettre donnée']] }, { id: 'time', name: 'Durée maximale', first: 10, values: [[3, '3 minutes'], [5, '5 minutes'], [10, '10 minutes']] }], setup: n => { const l = BY[Number(n)], day = dailyWord(today()); let w; do w = l[randomInt(l.length)]; while (w === day); return { word: w }; }, seat: () => ({ w: [], ok: false }),
  play(d, p, { body, now }) {
    const w = plain(body.word || ''); need(/^[a-z]+$/.test(w) && w.length === d.word.length, 400, `Il faut ${d.word.length} lettres.`); if (!KNOWN.has(w)) return { idle: true, refused: unknown(w) }; if (p.data.w.includes(w)) return { idle: true, refused: 'Mot déjà essayé' };
    p.data.w.push(w); p.data.ok = w === d.word; if (p.data.ok || p.data.w.length >= (d.o?.tries || TRIES)) p.done = now; return { ok: true };
  },
  look: (d, p, { over }) => ({ len: d.word.length, tries: d.o?.tries || TRIES, rows: p.data.w.map(w => ({ w, m: marks(w, d.word) })), hints: d.o?.help ? { 0: d.word[0] } : {}, done: p.done || over ? { solved: p.data.ok } : null, word: p.done || over ? NICE.get(d.word) || d.word : null }),
  rate(d, p, { start }) { const n = p.data.w.length; return p.data.ok ? { sort: [1, -n, -p.done], value: `${n} essai${n > 1 ? 's' : ''}`, note: mmss(p.done - start) } : { sort: [0, greens(d, p)], value: p.done ? 'Pas trouvé' : `essai ${Math.min(d.o?.tries || TRIES, n + 1)}`, note: p.done ? null : `${greens(d, p)} bien placée${greens(d, p) > 1 ? 's' : ''}` }; },
  cells: (d, p) => p.data.w.map(w => ({ w, m: marks(w, d.word) })),
  reward: (d, p) => p.data.ok ? [[`Mot de ${d.word.length} lettres`, XP[d.word.length]], ...(d.o?.help ? [['Première lettre donnée', -.3 * XP[d.word.length]]] : [])] : p.done ? [['Mot non trouvé', XP[d.word.length] * LOST]] : [],
};
const W = defineModule({ id: 'word', name: 'Caché', game: true, badges, rules, history, arena, home: u => { const f = game(u.id, 'libre'), d = game(u.id, today()); return { daily: done(d), started: !!d, len: dailyWord(today()).length, free: !!f && !f.ended && !!f.guesses, days: days(u.id) }; } });

W('GET', '/api/word', ({ user }) => {
  const uid = user.id, f = game(uid, 'libre'), n = num('SELECT count(*) n FROM word_log WHERE user_id=?', uid);
  return { xp: gameXp(uid, 'word'), len: dailyWord(today()).length, daily: done(game(uid, today())), started: !!game(uid, today()), free: f && !f.ended && f.guesses ? { len: f.word.length, tries: list(f.guesses).length } : null, board: board(user), days: days(uid), played: n, found: found(uid),
    spread: Array.from({ length: TRIES }, (_, i) => found(uid, 'tries=' + (i + 1))) };
});
W('POST', '/api/word/new', ({ user, body }) => {
  const n = Number(body.len) || LENGTHS[Math.floor(Math.random() * 4)]; need(LENGTHS.includes(n), 400, 'Longueur inconnue.');
  const seen = new Set(all('SELECT word FROM word_log WHERE user_id=? ORDER BY id DESC LIMIT 1500', user.id).map(r => r.word)), day = dailyWord(today()), pool = BY[n].filter(w => w !== day), fresh = pool.filter(w => !seen.has(w)), l = fresh.length ? fresh : pool;
  run('INSERT OR REPLACE INTO word_games(user_id,slot,word,started) VALUES(?,?,?,?)', user.id, 'libre', l[Math.floor(Math.random() * l.length)], Date.now()); return view(game(user.id, 'libre'), user);
});
const slotOf = s => { need(s === 'jour' || s === 'libre', 404, 'Partie inconnue.'); return s === 'jour' ? today() : 'libre'; };
W('POST', '/api/word/:slot/open', ({ user, p }) => {
  const slot = slotOf(p.slot); if (slot !== 'libre') run('INSERT OR IGNORE INTO word_games(user_id,slot,word,started) VALUES(?,?,?,?)', user.id, slot, dailyWord(slot), Date.now());
  const g = game(user.id, slot); need(g, 404, 'Aucune partie en cours.'); return view(g, user);
});
W('POST', '/api/word/:slot/:action', ({ user, p, body }) => {
  const slot = slotOf(p.slot), g = game(user.id, slot); need(g && g.started === body.key, 409, 'Cette partie a changé. Reviens à l’accueil du jeu.'); if (g.ended) return view(g, user);
  const save = f => { Object.assign(g, f); run('UPDATE word_games SET guesses=?,hints=?,ended=?,solved=? WHERE user_id=? AND slot=?', g.guesses, g.hints, g.ended ?? null, g.solved, user.id, slot); };
  const finish = solved => tx(() => {
    save({ ended: Date.now(), solved: solved ? 1 : 0 }); const tries = list(g.guesses).length, daily = slot !== 'libre';
    run('INSERT INTO word_log(user_id,word,len,tries,hints,solved,daily,at,guesses) VALUES(?,?,?,?,?,?,?,?,?)', user.id, g.word, g.word.length, tries, list(g.hints).length, g.solved, daily ? 1 : 0, g.ended, g.guesses);
    return { ...view(g, user), gain: solved || tries >= TRIES ? award(user.id, 'word', daily ? 'Mot du jour' : `Mot de ${g.word.length} lettres`, parts(g, daily)) : null };
  });
  if (p.action === 'giveup') return finish(false);
  if (p.action === 'hint') {
    const known = new Set([...list(g.hints).map(Number), ...list(g.guesses).flatMap(w => [...marks(w, g.word)].flatMap((m, i) => m === '2' ? [i] : []))]), free = [...g.word].map((_, i) => i).filter(i => !known.has(i));
    need(list(g.hints).length < HINTS, 409, 'Tu as déjà utilisé tes deux indices.'); need(free.length > 1, 409, 'Il ne te manque presque rien, à toi de jouer.');
    save({ hints: [...list(g.hints), free[Math.floor(Math.random() * free.length)]].join(' ') }); return view(g, user);
  }
  need(p.action === 'guess', 404, 'Action inconnue.'); const w = plain(body.word || ''); need(/^[a-z]+$/.test(w) && w.length === g.word.length, 400, `Il faut ${g.word.length} lettres.`);
  if (!KNOWN.has(w)) return { ...view(g, user), refused: unknown(w) }; if (list(g.guesses).includes(w)) return { ...view(g, user), refused: 'Mot déjà essayé' };
  save({ guesses: [...list(g.guesses), w].join(' ') }); return w === g.word || list(g.guesses).length >= TRIES ? finish(w === g.word) : view(g, user);
});
