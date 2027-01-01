import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { all, get, run } from './db.js';

export class Oops extends Error { constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; } }
export const need = (ok, status, msg) => { if (!ok) throw new Oops(status, msg); };
export const str = (v, max, label, required) => {
  v = typeof v === 'string' ? v.trim().normalize('NFC') : '';
  need(v.length <= max, 400, `${label} : ${max} caractères maximum.`);
  need(!required || v, 400, `${label} : champ requis.`);
  return v;
};
// Réponse binaire (images) au lieu de JSON.
export class Raw { constructor(type, data) { this.type = type; this.data = data; } }
export const id = v => { const n = Number(v); need(Number.isInteger(n) && n > 0, 400, 'Identifiant invalide.'); return n; };

// ---- Modules : chaque service s'enregistre ici ----
export const modules = new Map();
export const routes = [];
export function route(method, path, fn, opts = {}) {
  const keys = []; const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$');
  routes.push({ method, re, keys, fn, ...opts });
}
// game: true range le module dans l'espace Jeux ; badges, past et rules le relient à la progression (progress.js).
export function defineModule({ id, name, home, game = false, ...more }) {
  modules.set(id, { id, name, home, game, ...more });
  return (method, path, fn) => route(method, path, fn, { module: id });
}

// ---- Codes, sessions, liens ----
const kdf = promisify(scrypt);
export const token = () => randomBytes(24).toString('base64url');
export const sha = s => createHash('sha256').update(String(s)).digest('hex');
export async function hashPass(p) { const salt = randomBytes(16); return salt.toString('hex') + ':' + (await kdf(p, salt, 32)).toString('hex'); }
export async function checkPass(p, stored) {
  const [s, h] = (stored || '00'.repeat(16) + ':' + '00'.repeat(32)).split(':');
  return timingSafeEqual(await kdf(p, Buffer.from(s, 'hex'), 32), Buffer.from(h, 'hex')) && !!stored;
}
export function validCode(p, admin) {
  need(typeof p === 'string' && p.length <= 100, 400, 'Mot de passe invalide.');
  if (admin) need(p.length >= 10, 400, 'Compte principal : 10 caractères minimum.');
  need(p.length >= 6, 400, 'Le mot de passe doit contenir au moins 6 caractères.');
  const steps = new Set([...p].slice(1).map((c, i) => c.charCodeAt(0) - p.charCodeAt(i)));
  need(!(steps.size === 1 && Math.abs([...steps][0]) <= 1) && !/^(..)\1+$|^(...)\2$/.test(p), 400, 'Ce mot de passe est trop facile à deviner.');
  return p;
}
const DAYS = 180;
// until et plain : session d'un invité, courte et utilisable en HTTP sur le réseau local.
export function openSession(userId, { until = Date.now() + DAYS * 864e5, plain = process.env.COOKIE_SECURE === 'false' } = {}) {
  const t = token();
  run('INSERT INTO sessions VALUES(?,?,?)', sha(t), userId, until);
  return `tribu=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor((until - Date.now()) / 1000)}${plain ? '' : '; Secure'}`;
}
export const CLEAR = 'tribu=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
// Chaque porte a ses sessions : un compte n'est jamais reconnu par la porte des invités, ni l'inverse.
export function userFrom(req, door = 'main') {
  const t = /(?:^|; )tribu=([\w-]+)/.exec(req.headers.cookie || '')?.[1]; if (!t) return null;
  const u = get('SELECT u.*, s.hash AS session FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires>? AND u.disabled=0', sha(t), Date.now());
  return u && (u.guest > 0) === (door === 'guest') ? u : null;
}

// ---- Droits ----
export const ALL_GAMES = '*games'; // accès à tous les jeux, y compris ceux ajoutés plus tard
export const granted = u => all('SELECT module FROM user_modules WHERE user_id=?', u.id).map(r => r.module);
export const userModules = u => { if (u.is_admin) return [...modules.keys()]; const g = granted(u); return [...modules.values()].filter(m => g.includes(m.id) || (m.game && g.includes(ALL_GAMES))).map(m => m.id); };
export const userGroups = u => u.is_admin
  ? all('SELECT id, name, 1 AS can_edit FROM groups ORDER BY name')
  : all('SELECT g.id, g.name, m.can_edit FROM groups g JOIN members m ON m.group_id=g.id WHERE m.user_id=? ORDER BY g.name', u.id);
// Les personnes visibles : mêmes groupes, plus le compte principal. Les invités sont visibles de tous pour jouer, et ne voient qu'eux-mêmes.
export const closeTo = u => { const mine = new Set(userGroups(u).map(g => g.id)); return o => o.id === u.id || o.guest > 0 || !u.guest && (!!u.is_admin || !!o.is_admin || userGroups(o).some(g => mine.has(g.id))); };
export function inGroup(u, gid) { const g = userGroups(u).find(g => g.id === Number(gid)); need(g, 403, 'Tu ne fais pas partie de ce groupe.'); return g; }

// ---- Limitation des tentatives ----
const hits = new Map();
export function limit(key, max, minutes) {
  const now = Date.now(), list = (hits.get(key) || []).filter(t => t > now - minutes * 6e4);
  need(list.length < max, 429, 'Trop de tentatives. Réessaie dans quelques minutes.');
  list.push(now); hits.set(key, list);
}
export const unlimit = key => hits.delete(key);
setInterval(() => { const t = Date.now() - 36e5; for (const [k, l] of hits) if (l.at(-1) < t) hits.delete(k); run('DELETE FROM sessions WHERE expires<?', Date.now()); run('DELETE FROM links WHERE expires<?', Date.now()); }, 6e5).unref();

// ---- Temps réel (Server-Sent Events) ----
const streams = new Map();
// Un appareil peut se fermer à tout moment : écrire dans une connexion terminée arrêterait le serveur.
const push = (r, text) => { if (!r.writableEnded && !r.destroyed) r.write(text); };
export function subscribe(u, req, res) {
  const set = streams.get(u.id) || new Set(); streams.set(u.id, set);
  if (set.size >= 8) { const old = set.values().next().value; old.end(); set.delete(old); }
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  res.on('error', () => {}); push(res, 'retry: 2000\n\n'); set.add(res);
  const beat = setInterval(() => push(res, ': ok\n\n'), 25000);
  req.on('close', () => { clearInterval(beat); set.delete(res); if (!set.size && streams.get(u.id) === set) streams.delete(u.id); });
}
export const online = uid => streams.has(uid);
export const kick = uid => { const l = streams.get(uid) || []; streams.delete(uid); for (const r of l) r.end(); };
export function send(uid, type, data = {}) { for (const r of streams.get(uid) || []) push(r, `data: ${JSON.stringify({ type, ...data })}\n\n`); }
export function sendGroup(gid, type, data, except) {
  for (const { id } of all('SELECT user_id AS id FROM members WHERE group_id=? UNION SELECT id FROM users WHERE is_admin=1', gid)) if (id !== except) send(id, type, data);
}
