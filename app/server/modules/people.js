// Anniversaires et arbre partagent les mêmes fiches : une date saisie d'un côté apparaît de l'autre.
import { all, get, run, tx } from '../db.js';
import { need, str, id, route, Raw, defineModule, inGroup, userGroups, userModules, sendGroup } from '../core.js';

const today = () => { const [y, m, d] = new Date().toLocaleDateString('sv-SE', { timeZone: process.env.TZ || 'Europe/Paris' }).split('-').map(Number); return { y, m, d }; };
const leap = y => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
export function nextBirthday(bd, bm, by, t = today()) {
  const on = y => Date.UTC(y, bm - 1, bd === 29 && bm === 2 && !leap(y) ? 28 : bd), now = Date.UTC(t.y, t.m - 1, t.d);
  const y = on(t.y) >= now ? t.y : t.y + 1;
  return { days: Math.round((on(y) - now) / 864e5), age: by ? y - by : null };
}
function date(o, label, full) {
  const n = (v, a, b) => { if (v === null || v === undefined || v === '') return null; v = Number(v); need(Number.isInteger(v) && v >= a && v <= b, 400, `${label} : date invalide.`); return v; };
  const y = n(o?.y, 1, today().y), m = n(o?.m, 1, 12), d = n(o?.d, 1, 31);
  need(!d || m, 400, `${label} : indique aussi le mois.`); need(!full || (d && m), 400, `${label} : indique le jour et le mois.`);
  if (d) need(d <= new Date(Date.UTC(y && y > 99 ? y : 2000, m, 0)).getUTCDate(), 400, `${label} : ce jour n’existe pas.`);
  if (y === today().y && m) need(m < today().m || (m === today().m && (d || 1) <= today().d), 400, `${label} : date dans le futur.`);
  return [d, m, y];
}
const person = (u, pid) => { const p = get('SELECT * FROM persons WHERE id=?', id(pid)); need(p, 404, 'Fiche introuvable.'); p.group = inGroup(u, p.group_id); p.edit = !!(p.group.can_edit || p.created_by === u.id); return p; };
const editable = p => { need(p.edit, 403, 'Seule la personne qui a créé cette fiche, ou un gestionnaire, peut la modifier.'); return p; };
const full = p => [p.first, p.last].filter(Boolean).join(' ');
const changed = (gid, u) => sendGroup(gid, 'people', { group: gid }, u.id);
const mine = u => userGroups(u).map(g => g.id);
const listIn = ids => ids.length ? ids.join(',') : '0';

// ---------------- Photos ----------------
const PHOTO = '(SELECT v FROM photos f WHERE f.person_id=p.id) AS photo';
const allowed = u => need(userModules(u).some(m => m === 'birthdays' || m === 'tree'), 403, 'Tu n’as pas accès à ce service.');
route('GET', '/api/people/:id/photo/:v', ({ user, p }) => { allowed(user); const x = person(user, p.id), f = get('SELECT data FROM photos WHERE person_id=?', x.id); need(f, 404, 'Pas de photo.'); return new Raw('image/jpeg', Buffer.from(f.data)); });
route('PUT', '/api/people/:id/photo', ({ user, p, body }) => {
  allowed(user); const x = editable(person(user, p.id)), m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(body.image || ''); need(m, 400, 'Image invalide.');
  const data = Buffer.from(m[1], 'base64'); need(data.length <= 300_000 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff, 400, 'Image invalide.');
  run('INSERT OR REPLACE INTO photos VALUES(?,?,?)', x.id, data, Date.now()); changed(x.group_id, user); return { photo: get('SELECT v FROM photos WHERE person_id=?', x.id).v };
}, { max: 450_000 });
route('DELETE', '/api/people/:id/photo', ({ user, p }) => { allowed(user); const x = editable(person(user, p.id)); run('DELETE FROM photos WHERE person_id=?', x.id); changed(x.group_id, user); return { ok: true }; });

// ---------------- Anniversaires ----------------
const upcoming = u => all(`SELECT p.*, ${PHOTO} FROM persons p WHERE dead=0 AND bd IS NOT NULL AND bm IS NOT NULL AND group_id IN (${listIn(mine(u))})`)
  .map(p => ({ id: p.id, first: p.first, last: p.last, d: p.bd, m: p.bm, y: p.by, group: p.group_id, photo: p.photo, tree: !!p.in_tree, mine: p.created_by === u.id, ...nextBirthday(p.bd, p.bm, p.by) }))
  .sort((a, b) => a.days - b.days || a.first.localeCompare(b.first, 'fr'));
const B = defineModule({ id: 'birthdays', name: 'Anniversaires', home: u => upcoming(u).slice(0, 4) });
B('GET', '/api/birthdays', ({ user }) => { const g = userGroups(user); return upcoming(user).map(b => ({ ...b, edit: b.mine || !!g.find(x => x.id === b.group).can_edit })); });
B('POST', '/api/birthdays', ({ user, body }) => {
  const g = inGroup(user, id(body.group));
  const r = run('INSERT INTO persons(group_id,first,last,bd,bm,by,created_by) VALUES(?,?,?,?,?,?,?)', g.id, str(body.first, 60, 'Prénom', true), str(body.last, 60, 'Nom'), ...date(body.birth, 'Naissance', true), user.id);
  changed(g.id, user); return { id: Number(r.lastInsertRowid) };
});
B('PUT', '/api/birthdays/:id', ({ user, p, body }) => {
  const x = editable(person(user, p.id));
  run('UPDATE persons SET first=?,last=?,bd=?,bm=?,by=? WHERE id=?', str(body.first, 60, 'Prénom', true), str(body.last, 60, 'Nom'), ...date(body.birth, 'Naissance', true), x.id);
  changed(x.group_id, user); return { ok: true };
});
B('DELETE', '/api/birthdays/:id', ({ user, p }) => {
  const x = editable(person(user, p.id)); need(!x.in_tree, 409, 'Cette personne figure dans l’arbre : supprime-la depuis l’arbre.');
  run('DELETE FROM persons WHERE id=?', x.id); changed(x.group_id, user); return { ok: true };
});

// ---------------- Arbre généalogique ----------------
const T = defineModule({ id: 'tree', name: 'Arbre généalogique', home: u => {
  const ids = listIn(mine(u));
  return { faces: all(`SELECT p.id, p.first, ${PHOTO} FROM persons p WHERE in_tree=1 AND group_id IN (${ids}) ORDER BY photo IS NULL, id LIMIT 7`), persons: get(`SELECT count(*) n FROM persons WHERE in_tree=1 AND group_id IN (${ids})`).n, notes: get(`SELECT count(*) n FROM notes n JOIN persons p ON p.id=n.person_id WHERE p.in_tree=1 AND p.group_id IN (${ids})`).n };
} });
const view = (u, g) => p => ({ id: p.id, first: p.first, last: p.last, maiden: p.maiden, sex: p.sex, birth: { d: p.bd, m: p.bm, y: p.by }, photo: p.photo, place: p.place, job: p.job, dead: !!p.dead, death: { d: p.dd, m: p.dm, y: p.dy }, notes: p.notes, edit: !!(g.can_edit || p.created_by === u.id) });
T('GET', '/api/tree/:group', ({ user, p }) => {
  const g = inGroup(user, id(p.group));
  return {
    persons: all(`SELECT p.*, ${PHOTO}, (SELECT count(*) FROM notes n WHERE n.person_id=p.id) AS notes FROM persons p WHERE group_id=? AND in_tree=1 ORDER BY id`, g.id).map(view(user, g)),
    parents: all('SELECT l.child, l.parent FROM parents l JOIN persons p ON p.id=l.child WHERE p.group_id=?', g.id),
    couples: all('SELECT c.a, c.b, c.ended FROM couples c JOIN persons p ON p.id=c.a WHERE p.group_id=?', g.id),
    others: all(`SELECT p.id, first, last, ${PHOTO} FROM persons p WHERE group_id=? AND in_tree=0 ORDER BY first`, g.id),
  };
});
const fields = b => {
  const birth = date(b.birth, 'Naissance'), dead = b.dead ? 1 : 0, death = dead ? date(b.death, 'Décès') : [null, null, null];
  need(!(birth[2] && death[2]) || death[2] >= birth[2], 400, 'Le décès précède la naissance.');
  return [str(b.first, 60, 'Prénom', true), str(b.last, 60, 'Nom'), str(b.maiden, 60, 'Nom de naissance'), ['F', 'M'].includes(b.sex) ? b.sex : '', ...birth, str(b.place, 100, 'Lieu de naissance'), str(b.job, 100, 'Métier'), dead, ...death];
};
const parentsOf = c => all('SELECT parent FROM parents WHERE child=?', c).map(r => r.parent);
function addParent(child, parent) {
  need(child !== parent, 400, 'Une personne ne peut pas être son propre parent.');
  const ps = parentsOf(child); if (ps.includes(parent)) return; need(ps.length < 2, 409, 'Cette personne a déjà deux parents.');
  const seen = new Set(), todo = [parent];
  while (todo.length) { const x = todo.pop(); need(x !== child, 409, 'Lien impossible : cette personne est déjà un descendant.'); if (!seen.has(x)) { seen.add(x); todo.push(...parentsOf(x)); } }
  run('INSERT INTO parents VALUES(?,?)', child, parent);
}
const addCouple = (a, b) => { need(a !== b, 400, 'Lien impossible.'); run('INSERT OR IGNORE INTO couples(a,b) VALUES(?,?)', Math.min(a, b), Math.max(a, b)); };
function relate(type, to, x, co, u, gid) {
  if (type === 'parent') { const before = parentsOf(to); addParent(to, x); if (before.length === 1 && before[0] !== x) addCouple(before[0], x); }
  else if (type === 'child') { addParent(x, to); if (co) addParent(x, co); }
  else if (type === 'partner') addCouple(to, x);
  else if (type === 'sibling') { // Aucun parent connu : une fiche provisoire relie la fratrie, à compléter plus tard.
    need(to !== x, 400, 'Lien impossible.'); let a = to, b = x; if (!parentsOf(a).length && parentsOf(b).length) [a, b] = [b, a];
    let ps = parentsOf(a);
    if (!ps.length) { ps = [Number(run("INSERT INTO persons(group_id,first,in_tree,created_by) VALUES(?,'Parent inconnu',1,?)", gid, u.id).lastInsertRowid)]; addParent(a, ps[0]); }
    ps.forEach(q => addParent(b, q));
   }
  else need(false, 400, 'Lien inconnu.');
}
const cols = 'first,last,maiden,sex,bd,bm,by,place,job,dead,dd,dm,dy';
T('POST', '/api/tree/:group/persons', ({ user, p, body }) => {
  const g = inGroup(user, id(p.group)), same = v => { const x = person(user, v); need(x.group_id === g.id, 400, 'Cette personne appartient à un autre groupe.'); return x.id; };
  const nid = tx(() => {
    let nid;
    if (body.existing) { nid = same(body.existing); run('UPDATE persons SET in_tree=1 WHERE id=?', nid); }
    else nid = Number(run(`INSERT INTO persons(${cols},group_id,in_tree,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?)`, ...fields(body), g.id, user.id).lastInsertRowid);
    if (body.relation) relate(body.relation.type, same(body.relation.to), nid, body.relation.co ? same(body.relation.co) : null, user, g.id);
    return nid;
  });
  changed(g.id, user); return { id: nid };
});
T('PUT', '/api/tree/persons/:id', ({ user, p, body }) => { const x = editable(person(user, p.id)); run(`UPDATE persons SET ${cols.split(',').map(c => c + '=?').join(',')} WHERE id=?`, ...fields(body), x.id); changed(x.group_id, user); return { ok: true }; });
T('DELETE', '/api/tree/persons/:id', ({ user, p }) => { const x = editable(person(user, p.id)); run('DELETE FROM persons WHERE id=?', x.id); changed(x.group_id, user); return { ok: true }; });
const pair = (u, body) => { const a = person(u, body.a), b = person(u, body.b); need(a.group_id === b.group_id, 400, 'Groupes différents.'); need(a.edit || b.edit, 403, 'Tu ne peux modifier que les liens des fiches que tu as créées.'); return [a, b]; };
T('POST', '/api/tree/unlink', ({ user, body }) => {
  const [a, b] = pair(user, body);
  if (body.type === 'couple') run('DELETE FROM couples WHERE a=? AND b=?', Math.min(a.id, b.id), Math.max(a.id, b.id)); else run('DELETE FROM parents WHERE (child=? AND parent=?) OR (child=? AND parent=?)', a.id, b.id, b.id, a.id);
  changed(a.group_id, user); return { ok: true };
});
T('POST', '/api/tree/couple', ({ user, body }) => { const [a, b] = pair(user, body); run('UPDATE couples SET ended=? WHERE a=? AND b=?', body.ended ? 1 : 0, Math.min(a.id, b.id), Math.max(a.id, b.id)); changed(a.group_id, user); return { ok: true }; });

T('GET', '/api/tree/persons/:id/notes', ({ user, p }) => { const x = person(user, p.id); return all('SELECT n.id,n.text,n.created,n.author,u.name FROM notes n LEFT JOIN users u ON u.id=n.author WHERE person_id=? ORDER BY n.id DESC', x.id).map(n => ({ ...n, mine: n.author === user.id, edit: n.author === user.id || !!x.group.can_edit })); });
T('POST', '/api/tree/persons/:id/notes', ({ user, p, body }) => { const x = person(user, p.id); run('INSERT INTO notes(person_id,author,text,created) VALUES(?,?,?,?)', x.id, user.id, str(body.text, 5000, 'Note', true), Date.now()); changed(x.group_id, user); return { ok: true }; });
const note = (u, nid) => { const n = get('SELECT * FROM notes WHERE id=?', id(nid)); need(n, 404, 'Note introuvable.'); n.person = person(u, n.person_id); return n; };
T('PUT', '/api/tree/notes/:id', ({ user, p, body }) => { const n = note(user, p.id); need(n.author === user.id, 403, 'Seul l’auteur peut modifier une note.'); run('UPDATE notes SET text=? WHERE id=?', str(body.text, 5000, 'Note', true), n.id); return { ok: true }; });
T('DELETE', '/api/tree/notes/:id', ({ user, p }) => { const n = note(user, p.id); need(n.author === user.id || n.person.group.can_edit, 403, 'Seul l’auteur ou un gestionnaire peut supprimer une note.'); run('DELETE FROM notes WHERE id=?', n.id); changed(n.person.group_id, user); return { ok: true }; });
