import { all, get, run, tx } from './db.js';
import { summary } from './progress.js';
import { arenaHome } from './arena.js';
import './guest.js';
import { Oops, need, str, id, route, modules, token, sha, hashPass, checkPass, validCode, openSession, CLEAR, userModules, granted, ALL_GAMES, userGroups, limit, unlimit, send, kick } from './core.js';

const APP = process.env.APP_NAME || 'Tribu';
const hasUsers = () => !!get('SELECT 1 FROM users LIMIT 1');
const SETUP = process.env.SETUP_CODE || token().slice(0, 10);
if (!hasUsers()) console.log(`\n  Première ouverture : code d'installation = ${SETUP}\n`);

const key = n => n.normalize('NFC').toLocaleLowerCase('fr');
const me = u => ({ id: u.id, name: u.name, admin: !!u.is_admin, guest: u.guest > 0, until: u.guest > 0 ? u.guest : undefined, hidden: !!u.hidden, modules: userModules(u), groups: userGroups(u) });
const freeName = (n, except = 0) => need(!get('SELECT 1 FROM users WHERE name_key=? AND id<>?', key(n), except), 409, 'Ce pseudo est déjà pris.');
const PUB = { public: true };

route('GET', '/api/state', ({ user, door }) => ({ app: APP, now: Date.now(), door, setup: !hasUsers(), me: user && me(user), modules: [...modules.values()].map(({ id, name, game }) => ({ id, name, game })) }), PUB);

route('POST', '/api/setup', async ({ body, ip, res }) => {
  limit('setup:' + ip, 10, 15); limit('setup', 40, 60);
  need(!hasUsers(), 403, 'L’application est déjà configurée.');
  need(sha(body.setup) === sha(SETUP), 403, 'Code d’installation incorrect.');
  const name = str(body.name, 30, 'Pseudo', true), pass = await hashPass(validCode(body.code, true)), group = str(body.group, 40, 'Groupe', true);
  const uid = tx(() => {
    need(!hasUsers(), 403, 'L’application est déjà configurée.');
    const uid = Number(run('INSERT INTO users(name,name_key,pass,is_admin,created) VALUES(?,?,?,1,?)', name, key(name), pass, Date.now()).lastInsertRowid);
    const gid = run('INSERT INTO groups(name) VALUES(?)', group).lastInsertRowid;
    run('INSERT INTO members VALUES(?,?,1)', gid, uid); return uid;
  });
  res.setHeader('Set-Cookie', openSession(uid)); return { ok: true };
}, PUB);

route('POST', '/api/login', async ({ body, ip, res }) => {
  const k = key(str(body.name, 30, 'Pseudo', true)); need(typeof body.code === 'string' && body.code.length <= 100, 400, 'Mot de passe invalide.');
  // Par adresse, par couple compte + adresse, puis par compte toutes adresses confondues.
  limit('ip:' + ip, 30, 15); limit(`u:${k}:${ip}`, 6, 15); limit('u:' + k, 25, 60);
  const u = get('SELECT * FROM users WHERE name_key=?', k), ok = await checkPass(body.code, u?.pass);
  need(ok, 401, 'Pseudo ou mot de passe incorrect.'); need(!u.disabled, 403, 'Ce compte est désactivé.');
  unlimit(`u:${k}:${ip}`); unlimit('u:' + k);
  res.setHeader('Set-Cookie', openSession(u.id)); return { ok: true };
}, PUB);
route('POST', '/api/logout', ({ user, res }) => { run('DELETE FROM sessions WHERE hash=?', user.session); res.setHeader('Set-Cookie', CLEAR); return { ok: true }; });

const link = t => { const l = get('SELECT * FROM links WHERE hash=? AND expires>?', sha(t || ''), Date.now()); need(l, 404, 'Ce lien n’est plus valable. Demande-en un nouveau.'); return l; };
route('POST', '/api/link/check', ({ body, ip }) => {
  limit('link:' + ip, 40, 15); const l = link(body.token);
  return { kind: l.kind, name: l.user_id ? get('SELECT name FROM users WHERE id=?', l.user_id).name : l.label };
}, PUB);
route('POST', '/api/link/use', async ({ body, ip, res }) => {
  limit('link:' + ip, 40, 15); const l = link(body.token);
  const admin = l.user_id && get('SELECT is_admin FROM users WHERE id=?', l.user_id).is_admin;
  const pass = await hashPass(validCode(body.code, admin)); let uid = l.user_id;
  tx(() => {
    link(body.token);
    if (l.kind === 'reset') { run('UPDATE users SET pass=? WHERE id=?', pass, uid); run('DELETE FROM sessions WHERE user_id=?', uid); }
    else {
      const name = str(body.name, 30, 'Pseudo', true); freeName(name);
      uid = Number(run('INSERT INTO users(name,name_key,pass,created) VALUES(?,?,?,?)', name, key(name), pass, Date.now()).lastInsertRowid);
      for (const m of JSON.parse(l.modules)) run('INSERT OR IGNORE INTO user_modules VALUES(?,?)', uid, m);
      for (const g of JSON.parse(l.groups)) if (get('SELECT 1 FROM groups WHERE id=?', g)) run('INSERT OR IGNORE INTO members VALUES(?,?,0)', g, uid);
    }
    run('DELETE FROM links WHERE hash=?', l.hash);
  });
  for (const a of all('SELECT id FROM users WHERE is_admin=1')) send(a.id, 'joined'); // la page Gestion se met à jour
  res.setHeader('Set-Cookie', openSession(uid)); return { ok: true };
}, PUB);

route('PUT', '/api/me/presence', ({ user, body }) => { run('UPDATE users SET hidden=? WHERE id=?', body.hidden ? 1 : 0, user.id); return { hidden: !!body.hidden }; });
route('PUT', '/api/me', async ({ user, body }) => {
  const name = str(body.name, 30, 'Pseudo', true); freeName(name, user.id);
  if (body.code) {
    limit('pw:' + user.id, 8, 15); need(await checkPass(String(body.current || '').slice(0, 100), user.pass), 403, 'Mot de passe actuel incorrect.');
    run('UPDATE users SET pass=? WHERE id=?', await hashPass(validCode(body.code, user.is_admin)), user.id);
    run('DELETE FROM sessions WHERE user_id=? AND hash<>?', user.id, user.session);
  }
  run('UPDATE users SET name=?, name_key=? WHERE id=?', name, key(name), user.id); return { ok: true };
});

route('GET', '/api/home', ({ user }) => { const l = userModules(user); return { ...Object.fromEntries(l.map(m => [m, modules.get(m).home?.(user) ?? null])), ...(l.some(m => modules.get(m).game) && { xp: summary(user), arena: arenaHome(user) }) }; });

// ---- Administration ----
const admin = (m, p, f) => route(m, p, f, { admin: true });
const cleanModules = l => [...new Set(Array.isArray(l) ? l : [])].filter(m => modules.has(m) || m === ALL_GAMES);
const cleanGroups = l => (Array.isArray(l) ? l : []).map(id).filter(g => get('SELECT 1 FROM groups WHERE id=?', g));
const newLink = (kind, days, o = {}) => { const t = token(); run('INSERT INTO links VALUES(?,?,?,?,?,?,?)', sha(t), kind, o.user ?? null, o.label ?? '', JSON.stringify(o.modules ?? []), JSON.stringify(o.groups ?? []), Date.now() + days * 864e5); return { token: t, days }; };
const other = (uid, u) => { const t = get('SELECT * FROM users WHERE id=? AND guest=0', id(uid)); need(t, 404, 'Compte introuvable.'); need(t.id !== u.id, 400, 'Action impossible sur ton propre compte.'); return t; };

admin('GET', '/api/admin', () => ({
  users: all('SELECT id,name,is_admin,disabled FROM users WHERE guest=0 ORDER BY is_admin DESC, name').map(u => ({ ...u, modules: userModules(u), granted: granted(u), groups: all('SELECT group_id AS id, can_edit FROM members WHERE user_id=?', u.id) })),
  groups: all('SELECT g.*, (SELECT count(*) FROM persons p WHERE p.group_id=g.id) AS persons FROM groups g ORDER BY name'),
  invites: all(`SELECT hash,label,expires FROM links WHERE kind='invite' AND expires>? ORDER BY expires`, Date.now()),
}));
admin('PUT', '/api/admin/users/:id', ({ p, body, user }) => {
  const t = get('SELECT * FROM users WHERE id=? AND guest=0', id(p.id)); need(t, 404, 'Compte introuvable.');
  if (body.disabled !== undefined) { other(t.id, user); run('UPDATE users SET disabled=? WHERE id=?', body.disabled ? 1 : 0, t.id); if (body.disabled) { run('DELETE FROM sessions WHERE user_id=?', t.id); kick(t.id); } }
  if (body.modules) tx(() => { run('DELETE FROM user_modules WHERE user_id=?', t.id); for (const m of cleanModules(body.modules)) run('INSERT INTO user_modules VALUES(?,?)', t.id, m); });
  if (body.groups) tx(() => { run('DELETE FROM members WHERE user_id=?', t.id); for (const g of body.groups) if (cleanGroups([g.id]).length) run('INSERT OR IGNORE INTO members VALUES(?,?,?)', id(g.id), t.id, g.can_edit ? 1 : 0); });
  send(t.id, 'access'); return { ok: true };
});
admin('DELETE', '/api/admin/users/:id', ({ p, user }) => { const t = other(p.id, user); run('DELETE FROM users WHERE id=?', t.id); kick(t.id); return { ok: true }; });
admin('POST', '/api/admin/users/:id/reset', ({ p, user }) => newLink('reset', 2, { user: other(p.id, user).id }));
admin('POST', '/api/admin/invites', ({ body }) => newLink('invite', 7, { label: str(body.label, 30, 'Prénom'), modules: cleanModules(body.modules), groups: cleanGroups(body.groups) }));
admin('DELETE', '/api/admin/invites/:hash', ({ p }) => { run(`DELETE FROM links WHERE hash=? AND kind='invite'`, p.hash); return { ok: true }; });
admin('POST', '/api/admin/groups', ({ body, user }) => { const g = Number(run('INSERT INTO groups(name) VALUES(?)', str(body.name, 40, 'Nom du groupe', true)).lastInsertRowid); run('INSERT INTO members VALUES(?,?,1)', g, user.id); return { id: g }; });
admin('PUT', '/api/admin/groups/:id', ({ p, body }) => { run('UPDATE groups SET name=? WHERE id=?', str(body.name, 40, 'Nom du groupe', true), id(p.id)); return { ok: true }; });
admin('DELETE', '/api/admin/groups/:id', ({ p }) => { run('DELETE FROM groups WHERE id=?', id(p.id)); return { ok: true }; });
