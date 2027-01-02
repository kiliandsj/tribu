// L'Arène : les parties à plusieurs, communes à tous les jeux. Un salon réunit des joueurs, l'hôte choisit un jeu et lance ;
// on reste ensemble d'une partie à l'autre, avec un score de soirée (un point par adversaire battu).
// Un jeu s'y branche avec defineModule({ arena }) : { choices, first, minutes | end(data, start), setup(choix), seat(data),
//   play(data, joueur, { action, body, now, start }), look(data, joueur, { start, now, over }), rate(data, joueur, { start, now, over }), reward(data, joueur) }
//   options(choix) → réglages de l'hôte : [{ id, name, first, values: [[valeur, texte, mention]], always }] ; setup reçoit (choix, réglages) et les garde dans data.o ;
//   turn(data, joueur, i) → { text, note, points } pour les jeux en manches, cells(data, joueur) pour le détail final ;
//   joueur = { data, done, left } ; rate renvoie { sort: [nombres, le plus grand gagne], value: texte court, note }.
import { all, get, run, exec, tx, addColumn } from './db.js';
import { need, id, route, modules, userModules, closeTo, send, online } from './core.js';
import { award, gainOf } from './progress.js';

exec(`CREATE TABLE IF NOT EXISTS arena_rooms(id INTEGER PRIMARY KEY, host INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, open INTEGER NOT NULL DEFAULT 1, game TEXT NOT NULL, choice TEXT NOT NULL, created INTEGER NOT NULL, touched INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS arena_seats(room INTEGER NOT NULL REFERENCES arena_rooms ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, state TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, PRIMARY KEY(room,user_id)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS arena_matches(id INTEGER PRIMARY KEY, room INTEGER NOT NULL, game TEXT NOT NULL, choice TEXT NOT NULL, data TEXT NOT NULL, start_at INTEGER NOT NULL, until INTEGER NOT NULL, ended INTEGER);
CREATE TABLE IF NOT EXISTS arena_players(match INTEGER NOT NULL REFERENCES arena_matches ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, data TEXT NOT NULL, done INTEGER, left_at INTEGER, place INTEGER, beaten INTEGER, PRIMARY KEY(match,user_id)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS arena_user ON arena_players(user_id,match);`);
addColumn('arena_rooms', "opts TEXT NOT NULL DEFAULT '{}'");
const COUNT = 5000, IDLE = 3 * 36e5, WIN = .3;

const games = () => [...modules.values()].filter(m => m.arena), arenaOf = g => modules.get(g).arena;
const playable = u => { const l = userModules(u); return games().filter(m => l.includes(m.id)).map(m => m.id); };
const userOf = uid => get('SELECT * FROM users WHERE id=? AND disabled=0', uid);
// Réglages retenus pour un jeu : ceux de l'hôte s'ils existent encore pour ce choix, sinon ceux d'origine.
const settings = (g, c, kept = {}) => (arenaOf(g).options?.(c) || []).map(o => ({ ...o, value: o.values.some(v => v[0] === kept[o.id]) ? kept[o.id] : o.first }));
const chosen = l => Object.fromEntries(l.map(o => [o.id, o.value]));
const labelOf = (g, c, kept) => { const a = arenaOf(g); return [a.choices.length > 1 && a.choices.find(x => x[0] === c)?.[1], ...settings(g, c, kept).filter(o => o.always || o.value !== o.first).map(o => { const v = o.values.find(v => v[0] === o.value); return v[2] || v[1]; })].filter(Boolean).map((t, i) => i ? t[0].toLowerCase() + t.slice(1) : t).join(', '); };
// Pour les succès des jeux : nombre de victoires, avec une condition facultative.
export const arenaWins = (uid, game, ok) => { const l = all('SELECT p.data FROM arena_players p JOIN arena_matches m ON m.id=p.match WHERE p.user_id=? AND m.game=? AND p.place=1 AND p.beaten>0 AND p.left_at IS NULL', uid, game); return ok ? l.filter(r => ok(JSON.parse(r.data))).length : l.length; };
export const arenaPlays = (uid, game) => all('SELECT m.data AS shared, p.data FROM arena_players p JOIN arena_matches m ON m.id=p.match WHERE p.user_id=? AND m.game=? AND m.ended IS NOT NULL', uid, game).map(r => ({ shared: JSON.parse(r.shared), data: JSON.parse(r.data) }));

// ---- Parties ----
const matchRow = mid => { const m = get('SELECT * FROM arena_matches WHERE id=?', mid); return m && { ...m, data: JSON.parse(m.data) }; };
const playersOf = mid => all('SELECT p.*, u.name FROM arena_players p JOIN users u ON u.id=p.user_id WHERE p.match=?', mid).map(p => ({ id: p.user_id, name: p.name, data: JSON.parse(p.data), done: p.done, left: p.left_at, place: p.place, beaten: p.beaten }));
const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (b[i] || 0) - (a[i] || 0); if (d) return d; } return 0; };
function standing(m, players, now) { // classement, ex æquo compris ; ceux qui sont partis ferment la marche
  const a = arenaOf(m.game), over = !!m.ended, l = players.map(p => ({ p, r: a.rate(m.data, p, { start: m.start_at, now, over }) })).map(x => ({ ...x, s: [x.p.left ? 0 : 1, ...x.r.sort] })).sort((x, y) => cmp(x.s, y.s));
  l.forEach((x, i) => { x.place = i && !cmp(l[i - 1].s, x.s) ? l[i - 1].place : i + 1; x.beaten = l.filter(y => cmp(x.s, y.s) < 0).length; }); return l;
}
// Les réponses de chacun pour une manche finie, de la meilleure à la moins bonne.
function roundOf(a, m, players, i, uid) {
  return players.map(p => ({ name: p.name, me: p.id === uid, ...a.turn(m.data, p, i), total: Array.from({ length: i + 1 }, (_, k) => a.turn(m.data, p, k).points).reduce((x, y) => x + y, 0) })).sort((x, y) => y.points - x.points || y.total - x.total);
}
const SHOWN = 4; // colonnes du détail final : les premiers, et soi
function sheetOf(a, m, players, uid, l) { const top = l.filter((x, i) => i < SHOWN - 1 || x.p.id === uid).slice(0, SHOWN); return top.map(({ p }) => ({ name: p.name, me: p.id === uid, cells: a.cells(m.data, p) })); }
function matchView(m, uid) {
  const now = Date.now(), a = arenaOf(m.game), players = playersOf(m.id), me = players.find(p => p.id === uid), base = { id: m.id, room: m.room, game: m.game, choice: labelOf(m.game, m.choice, m.data.o), now, startAt: m.start_at, until: m.until, endedAt: m.ended };
  if (now < m.start_at && !m.ended) return { ...base, state: 'count', names: players.map(p => p.name), board: [] };
  const over = !!m.ended, free = over || !!me.done, host = get('SELECT host, open FROM arena_rooms WHERE id=?', m.room), mine = a.look(m.data, me, { start: m.start_at, now, over }), l = free ? standing(m, players, now) : [];
  return { ...base, state: over ? 'over' : 'play', host: host?.host === uid, open: !!host?.open, done: !!me.done, left: !!me.left, // Pendant la partie, rien sur les autres : le classement n'arrive qu'une fois que l'on a fini.
    board: l.map(({ p, r, place, beaten }) => ({ name: p.name, me: p.id === uid, place, beaten, value: r.value, note: r.note || null, done: !!p.done, left: !!p.left })),
    turn: a.turn && !over && mine.sealed ? roundOf(a, m, players, mine.round, uid) : null, rounds: a.turn && over ? mine.results.map((_, i) => roundOf(a, m, players, i, uid)) : null, sheet: a.cells && over ? sheetOf(a, m, players, uid, l) : null,
    mine, gain: over ? gainOf(uid, 'arena:' + m.id) : null };
}
const pingMatch = (m, by) => { for (const { user_id } of all('SELECT user_id FROM arena_players WHERE match=? AND left_at IS NULL AND (? OR done IS NOT NULL OR user_id=?)', m.id, m.ended ? 1 : 0, by || 0)) if (online(user_id)) send(user_id, 'match', { match: matchView(m, user_id) }); };
function settle(m) {
  if (m.ended) return; const now = Date.now(), a = arenaOf(m.game);
  tx(() => {
    if (run('UPDATE arena_matches SET ended=? WHERE id=? AND ended IS NULL', now, m.id).changes === 0) return; m.ended = now; const players = playersOf(m.id), n = players.length;
    for (const { p, place, beaten } of standing(m, players, now)) {
      run('UPDATE arena_players SET place=?, beaten=? WHERE match=? AND user_id=?', place, beaten, m.id, p.id); if (p.left) continue;
      run('UPDATE arena_seats SET points=points+? WHERE room=? AND user_id=?', beaten, m.room, p.id);
      const parts = a.reward(m.data, p), sum = parts.reduce((s, x) => s + x[1], 0); award(p.id, m.game, `Arène, ${place === 1 && beaten ? 'gagnée' : 'jouée'}`, [...parts, ['Adversaires battus', sum * WIN * beaten / Math.max(1, n - 1)]], 'arena:' + m.id);
    }
    run('UPDATE arena_rooms SET touched=? WHERE id=?', now, m.room);
  });
  pingMatch(m); pingRoom(m.room);
}
// Termine la partie si tout le monde a fini, s'il ne reste qu'un joueur, ou si le temps est écoulé.
function check(m) {
  if (m.ended) return m; const now = Date.now(), l = all('SELECT done, left_at FROM arena_players WHERE match=?', m.id), here = l.filter(p => !p.left_at);
  if (now >= m.until || here.length < 2 || here.every(p => p.done)) settle(m); return m;
}
const live = rid => { const m = get('SELECT id FROM arena_matches WHERE room=? AND ended IS NULL ORDER BY id DESC LIMIT 1', rid); return m && matchRow(m.id); };

// ---- Salons ----
const roomRow = rid => get('SELECT * FROM arena_rooms WHERE id=?', rid), touch = rid => run('UPDATE arena_rooms SET touched=? WHERE id=?', Date.now(), rid);
const seats = rid => all('SELECT s.*, u.name FROM arena_seats s JOIN users u ON u.id=s.user_id WHERE s.room=? AND u.disabled=0 ORDER BY s.at', rid), inside = rid => seats(rid).filter(s => s.state === 'in');
const myRoom = uid => get(`SELECT r.* FROM arena_rooms r JOIN arena_seats s ON s.room=r.id WHERE s.user_id=? AND s.state='in' AND r.open=1 ORDER BY r.id DESC LIMIT 1`, uid);
const invitesOf = uid => all(`SELECT r.id, u.name AS host FROM arena_seats s JOIN arena_rooms r ON r.id=s.room JOIN users u ON u.id=r.host WHERE s.user_id=? AND s.state='invited' AND r.open=1 ORDER BY r.id DESC`, uid);
function roomView(r, uid) {
  const l = seats(r.id).filter(s => s.state === 'in' || s.state === 'invited'), here = l.filter(s => s.state === 'in'), can = new Map(here.map(s => [s.user_id, playable(userOf(s.user_id))])), m = live(r.id), mine = m && get('SELECT left_at FROM arena_players WHERE match=? AND user_id=?', m.id, uid);
  return { id: r.id, host: get('SELECT name FROM users WHERE id=?', r.host).name, mine: r.host === uid, game: r.game, choice: r.choice, brief: labelOf(r.game, r.choice, JSON.parse(r.opts)[r.game]), settings: settings(r.game, r.choice, JSON.parse(r.opts)[r.game]).map(({ id, name, value, values }) => ({ id, name, value, values: values.map(v => v.slice(0, 2)) })), games: games().map(g => ({ id: g.id, choices: g.arena.choices, first: g.arena.first, without: here.filter(s => !can.get(s.user_id).includes(g.id)).map(s => s.name) })),
    seats: l.map(s => ({ id: s.user_id, name: s.name, me: s.user_id === uid, host: s.user_id === r.host, state: s.state, online: online(s.user_id), points: s.points })), match: m ? { id: m.id, game: m.game, playing: !!mine && !mine.left_at } : null, played: get('SELECT count(*) n FROM arena_matches WHERE room=? AND ended IS NOT NULL', r.id).n };
}
function pingRoom(rid) { const r = roomRow(rid); if (r) for (const s of seats(rid)) if (s.state === 'in' && online(s.user_id)) send(s.user_id, 'arena', { room: roomView(r, s.user_id) }); }
function close(rid) { const l = seats(rid); run('UPDATE arena_rooms SET open=0 WHERE id=?', rid); for (const s of l) if (s.state === 'invited') send(s.user_id, 'arena', { gone: rid }); }
function leave(rid, uid) {
  const m = live(rid); if (m) quitMatch(m, uid); run(`UPDATE arena_seats SET state='out' WHERE room=? AND user_id=?`, rid, uid);
  const l = inside(rid), r = roomRow(rid); if (!l.length) { close(rid); return; } if (r.host === uid) run('UPDATE arena_rooms SET host=? WHERE id=?', (l.find(s => online(s.user_id)) || l[0]).user_id, rid); touch(rid); pingRoom(rid);
}
export const leaveArena = uid => { for (const { room } of all(`SELECT room FROM arena_seats s JOIN arena_rooms r ON r.id=s.room WHERE s.user_id=? AND s.state<>'out' AND r.open=1`, uid)) leave(room, uid); };
function quitMatch(m, uid) { if (m.ended) return; run('UPDATE arena_players SET left_at=? WHERE match=? AND user_id=? AND left_at IS NULL', Date.now(), m.id, uid); check(m); if (!m.ended) pingMatch(m); }
function invite(r, u, ids) {
  const near = closeTo(u), l = [...new Set((Array.isArray(ids) ? ids : []).map(Number))].filter(x => x !== u.id);
  for (const uid of l) { const o = userOf(uid); need(o && near(o) && playable(o).length, 404, 'Personne introuvable.'); const s = get('SELECT state FROM arena_seats WHERE room=? AND user_id=?', r.id, uid); if (s?.state === 'in') continue;
    run(`INSERT INTO arena_seats(room,user_id,state,at) VALUES(?,?,'invited',?) ON CONFLICT(room,user_id) DO UPDATE SET state='invited', at=excluded.at`, r.id, uid, Date.now()); send(uid, 'arena', { invite: { id: r.id, host: u.name } }); }
}
function sweep() {
  for (const { id: mid } of all('SELECT id FROM arena_matches WHERE ended IS NULL AND until<?', Date.now())) settle(matchRow(mid));
  for (const { id: rid } of all('SELECT id FROM arena_rooms WHERE open=1 AND touched<?', Date.now() - IDLE)) if (!live(rid)) close(rid);
}
setInterval(() => { try { sweep(); } catch (e) { console.error(e); } }, 15e3).unref();

// Ce que les autres voient avant d'être dans le même salon : une personne masquée y passe pour absente.
const seen = o => !o.hidden && online(o.id), mates = u => { const near = closeTo(u); return all('SELECT * FROM users WHERE disabled=0 AND id<>? ORDER BY name', u.id).filter(o => near(o) && playable(o).length); };
export function arenaHome(u) { if (!playable(u).length) return null; const r = myRoom(u.id), v = r && roomView(r, u.id); return { here: mates(u).filter(seen).length, invites: invitesOf(u.id), room: v ? { live: v.match?.playing ? v.match.id : null } : null }; }
export const arenaHistory = (uid, list, before, n) => all('SELECT m.*, p.place, p.beaten, p.left_at FROM arena_players p JOIN arena_matches m ON m.id=p.match WHERE p.user_id=? AND m.ended IS NOT NULL AND m.ended<? ORDER BY m.ended DESC LIMIT ?', uid, before, n).filter(m => list.includes(m.game)).map(m => {
  const l = playersOf(m.id), others = l.filter(p => p.id !== uid).sort((a, b) => a.place - b.place).map(p => p.name); return { game: m.game, at: m.ended, title: `Arène, ${others.length > 1 ? `${l.length} joueurs` : `contre ${others[0] || 'personne'}`}`, text: m.left_at ? 'Partie quittée' : `${m.place === 1 ? '1er' : m.place + 'e'} sur ${l.length}`, good: m.left_at ? -1 : m.place === 1 ? 1 : m.beaten ? 0 : -1, more: { link: 'arene/partie/' + m.id } }; });

const A = (method, path, fn) => route(method, path, c => { need(playable(c.user).length, 403, 'Tu n’as accès à aucun jeu de l’Arène.'); return fn(c); });
A('GET', '/api/arena', ({ user }) => {
  const r = myRoom(user.id), s = get('SELECT count(*) n, coalesce(sum(place=1 AND beaten>0),0) w, coalesce(sum(beaten),0) b FROM arena_players p JOIN arena_matches m ON m.id=p.match WHERE p.user_id=? AND m.ended IS NOT NULL AND p.left_at IS NULL', user.id);
  return { room: r ? roomView(r, user.id) : null, invites: invitesOf(user.id), stats: { played: s.n, won: s.w, beaten: s.b },
    people: mates(user).map(o => ({ id: o.id, name: o.name, online: seen(o), guest: o.guest > 0 })).sort((a, b) => b.online - a.online) };
});
A('POST', '/api/arena/rooms', ({ user, body }) => {
  const old = myRoom(user.id); if (old) leave(old.id, user.id); const l = playable(user), last = get('SELECT game, choice, opts FROM arena_rooms WHERE host=? ORDER BY id DESC LIMIT 1', user.id), g = last && l.includes(last.game) ? last.game : l.includes('long') ? 'long' : l[0], c = last?.game === g && arenaOf(g).choices.some(x => x[0] === last.choice) ? last.choice : arenaOf(g).first, now = Date.now();
  const rid = Number(run('INSERT INTO arena_rooms(host,game,choice,created,touched,opts) VALUES(?,?,?,?,?,?)', user.id, g, c, now, now, last?.opts || '{}').lastInsertRowid); run(`INSERT INTO arena_seats(room,user_id,state,at) VALUES(?,?,'in',?)`, rid, user.id, now); invite({ id: rid }, user, body.people); return roomView(roomRow(rid), user.id);
});
A('POST', '/api/arena/rooms/:id/:action', ({ user, p, body }) => {
  const r = roomRow(id(p.id)), seat = r && get('SELECT * FROM arena_seats WHERE room=? AND user_id=?', r.id, user.id), act = p.action; need(r && seat, 404, 'Salon introuvable.'); need(r.open, 409, 'Ce salon est fermé.');
  if (act === 'join') { need(seat.state !== 'declined' && seat.state !== 'out' || seat.state === 'out', 409, 'Cette invitation n’est plus valable.'); const old = myRoom(user.id); if (old && old.id !== r.id) leave(old.id, user.id); run(`UPDATE arena_seats SET state='in' WHERE room=? AND user_id=?`, r.id, user.id); }
  else if (act === 'decline') { need(seat.state === 'invited', 409, 'Tu as déjà répondu.'); run(`UPDATE arena_seats SET state='declined' WHERE room=? AND user_id=?`, r.id, user.id); send(r.host, 'arena', { say: `${user.name} ne peut pas venir` }); }
  else {
    need(seat.state === 'in', 403, 'Tu n’es pas dans ce salon.');
    if (act === 'leave') { leave(r.id, user.id); return { ok: true }; }
    if (act === 'invite') invite(r, user, body.people);
    else {
      need(r.host === user.id, 403, 'Seul l’hôte du salon peut faire ce choix.');
      if (act === 'choose') { const g = games().find(g => g.id === body.game); need(g && playable(user).includes(g.id), 400, 'Jeu inconnu.'); need(g.arena.choices.some(c => c[0] === body.choice), 400, 'Réglage inconnu.'); const opts = JSON.parse(r.opts), set = body.set;
        if (set) { const o = settings(g.id, body.choice).find(o => o.id === set.id); need(o?.values.some(v => v[0] === set.value), 400, 'Réglage inconnu.'); opts[g.id] = { ...opts[g.id], [o.id]: set.value }; }
        run('UPDATE arena_rooms SET game=?, choice=?, opts=? WHERE id=?', g.id, body.choice, JSON.stringify(opts), r.id); }
      else if (act === 'start') {
        need(!live(r.id), 409, 'Une partie est déjà en cours.'); const l = inside(r.id).filter(s => s.user_id === user.id || online(s.user_id)); need(l.length > 1, 409, 'Il faut être au moins deux, connectés et présents dans le salon.');
        const no = l.filter(s => !playable(userOf(s.user_id)).includes(r.game)); need(!no.length, 409, `${no.map(s => s.name).join(', ')} : pas d’accès à ce jeu.`);
        const a = arenaOf(r.game), o = chosen(settings(r.game, r.choice, JSON.parse(r.opts)[r.game])), data = { ...a.setup(r.choice, o), o }, start = Date.now() + COUNT, until = a.end ? a.end(data, start) : start + a.minutes * 6e4;
        const mid = tx(() => { const mid = Number(run('INSERT INTO arena_matches(room,game,choice,data,start_at,until) VALUES(?,?,?,?,?,?)', r.id, r.game, r.choice, JSON.stringify(data), start, until).lastInsertRowid); for (const s of l) run('INSERT INTO arena_players(match,user_id,data) VALUES(?,?,?)', mid, s.user_id, JSON.stringify(a.seat(data))); return mid; });
        setTimeout(() => { try { const m = matchRow(mid); if (m) check(m); } catch (e) { console.error(e); } }, until - Date.now() + 50).unref(); for (const s of l) send(s.user_id, 'arena', { start: mid });
      } else need(false, 404, 'Action inconnue.');
    }
  }
  touch(r.id); pingRoom(r.id); const v = roomView(roomRow(r.id), user.id); return v;
});
const mineMatch = (mid, u) => { const m = matchRow(id(mid)); need(m && get('SELECT 1 FROM arena_players WHERE match=? AND user_id=?', m.id, u.id), 404, 'Partie introuvable.'); return check(m); };
A('GET', '/api/arena/match/:id', ({ user, p }) => matchView(mineMatch(p.id, user), user.id));
A('POST', '/api/arena/match/:id/:action', ({ user, p, body }) => {
  const m = mineMatch(p.id, user), now = Date.now(), out = reply => ({ match: matchView(m, user.id), reply: reply || {} }); if (m.ended) return out();
  if (p.action === 'leave') { quitMatch(m, user.id); return out(); }
  if (p.action === 'stop') { need(roomRow(m.room).host === user.id, 403, 'Seul l’hôte peut arrêter la partie.'); settle(m); return out(); }
  need(p.action === 'play', 404, 'Action inconnue.'); const row = get('SELECT * FROM arena_players WHERE match=? AND user_id=?', m.id, user.id), me = { data: JSON.parse(row.data), done: row.done, left: row.left_at }; if (now < m.start_at || me.done || me.left) return out();
  const reply = arenaOf(m.game).play(m.data, me, { action: body.action, body, now, start: m.start_at });
  if (!reply.idle) { run('UPDATE arena_players SET data=?, done=? WHERE match=? AND user_id=?', JSON.stringify(me.data), me.done ? now : null, m.id, user.id); if (me.done) check(m); if (!m.ended) pingMatch(m, user.id); }
  return out(reply);
});
