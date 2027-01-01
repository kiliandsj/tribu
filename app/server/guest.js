// Mode invité : une deuxième porte, sur le réseau de la maison, réservée aux jeux. Éteinte par défaut, elle se coupe seule au bout de 24 heures.
// Les invités n'ont ni compte ni mot de passe ; leur profil est effacé à la fermeture. Les vrais comptes n'existent pas pour cette porte.
import { randomInt, timingSafeEqual } from 'node:crypto';
import { all, get, run, exec, tx } from './db.js';
import { need, str, id, route, sha, openSession, limit, send, kick, online, ALL_GAMES } from './core.js';
import { leaveArena } from './arena.js';

exec('CREATE TABLE IF NOT EXISTS guest_mode(id INTEGER PRIMARY KEY CHECK(id=1), code TEXT NOT NULL, until INTEGER NOT NULL)');
const HOURS = 24, MAX = 60, URL = (process.env.GUEST_URL || '').trim().replace(/\/+$/, ''), key = n => n.normalize('NFC').toLocaleLowerCase('fr');
const mode = () => get('SELECT * FROM guest_mode WHERE until>?', Date.now());
export const guestOpen = () => !!mode();
const guests = () => all('SELECT id,name FROM users WHERE guest>0 ORDER BY id');

// Efface un invité. S'il a joué avec d'autres, sa place reste dans leurs parties sous le nom « Invité ».
function erase(uid) {
  leaveArena(uid); kick(uid);
  tx(() => {
    if (get('SELECT 1 FROM arena_players p WHERE p.user_id=? AND EXISTS(SELECT 1 FROM arena_players q JOIN users u ON u.id=q.user_id WHERE q.match=p.match AND u.guest=0)', uid)) {
      const ghost = Number(run(`INSERT INTO users(name,name_key,pass,disabled,guest,created) VALUES('Invité',?,'',1,-1,?)`, `*${uid}-${Date.now()}`, Date.now()).lastInsertRowid); run('UPDATE arena_players SET user_id=? WHERE user_id=?', ghost, uid);
    }
    run('DELETE FROM users WHERE id=? AND guest>0', uid);
  });
}
function shut() { run('DELETE FROM guest_mode'); for (const g of guests()) erase(g.id); }
const sweep = () => { if (!mode() && (get('SELECT 1 FROM guest_mode') || guests().length)) shut(); };
sweep(); setInterval(() => { try { sweep(); } catch (e) { console.error(e); } }, 3e4).unref();

const view = () => { const m = mode(); return { url: URL || null, on: m ? { code: m.code, until: m.until } : null, guests: guests().map(g => ({ ...g, online: online(g.id) })) }; }, admin = (m, p, f) => route(m, p, f, { admin: true });
admin('GET', '/api/guest/mode', view);
admin('POST', '/api/guest/mode', () => { need(URL, 400, 'L’adresse locale n’est pas encore réglée sur le serveur.'); if (!mode()) { shut(); run('INSERT INTO guest_mode VALUES(1,?,?)', String(randomInt(1e6)).padStart(6, '0'), Date.now() + HOURS * 36e5); } return view(); });
admin('DELETE', '/api/guest/mode', () => { shut(); return view(); });
admin('DELETE', '/api/guest/people/:id', ({ p }) => { const g = get('SELECT id FROM users WHERE id=? AND guest>0', id(p.id)); need(g, 404, 'Invité introuvable.'); erase(g.id); return view(); });

// L'invité s'en va : tout est effacé aussitôt.
route('DELETE', '/api/guest', ({ user }) => { need(user.guest > 0, 404, 'Introuvable.'); erase(user.id); return { ok: true }; });

// Seule route ouverte sans compte, et seulement par la porte locale (voir index.js).
route('POST', '/api/guest', ({ body, ip, res, door }) => {
  need(door === 'guest', 404, 'Introuvable.'); limit('guest:' + ip, 40, 15); limit('guest', 200, 60);
  const m = mode(); need(m && timingSafeEqual(Buffer.from(sha(String(body.code || '').replace(/\s/g, ''))), Buffer.from(sha(m.code))), 403, 'Ce code n’est pas le bon. Demande-le à la personne qui t’invite.');
  const wish = str(body.name, 20, 'Prénom', true); need(guests().length < MAX, 409, 'Il y a déjà trop d’invités.');
  let name = wish; for (let i = 2; get('SELECT 1 FROM users WHERE name_key=? OR (name=? AND disabled=0)', key(name), name); i++) name = `${wish} ${i}`; // deux « Paul » restent distincts
  const uid = tx(() => { const u = Number(run(`INSERT INTO users(name,name_key,pass,guest,created) VALUES(?,?,'',?,?)`, name, key(name), m.until, Date.now()).lastInsertRowid); run('INSERT INTO user_modules VALUES(?,?)', u, ALL_GAMES); return u; });
  for (const a of all('SELECT id FROM users WHERE is_admin=1')) send(a.id, 'joined');
  res.setHeader('Set-Cookie', openSession(uid, { until: m.until, plain: true })); return { ok: true };
}, { public: true });
