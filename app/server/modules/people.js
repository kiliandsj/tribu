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
const view = (u, g) => p => ({ id: p.id, first: p.first, last: p.last, maiden: p.maiden, sex: p.sex, birth: { d: p.bd, m: p.bm, y: p.by }, photo: p.photo, place: p.place, job: p.job, quiet: !!p.dead, notes: p.notes, edit: !!(g.can_edit || p.created_by === u.id) });
T('GET', '/api/tree/:group', ({ user, p }) => {
  const g = inGroup(user, id(p.group));
  return {
    persons: all(`SELECT p.*, ${PHOTO}, (SELECT count(*) FROM notes n WHERE n.person_id=p.id) AS notes FROM persons p WHERE group_id=? AND in_tree=1 ORDER BY id`, g.id).map(view(user, g)),
    parents: all('SELECT l.child, l.parent FROM parents l JOIN persons p ON p.id=l.child WHERE p.group_id=?', g.id),
    couples: all('SELECT c.a, c.b, c.ended FROM couples c JOIN persons p ON p.id=c.a WHERE p.group_id=?', g.id),
    siblings: all('SELECT s.a, s.b FROM siblings s JOIN persons p ON p.id=s.a WHERE p.group_id=?', g.id),
    others: all(`SELECT p.id, first, last, ${PHOTO} FROM persons p WHERE group_id=? AND in_tree=0 ORDER BY first`, g.id),
  };
});
// La colonne « dead » ne sert plus qu'à une chose : ne pas montrer l'anniversaire.
const fields = b => {
  const birth = date(b.birth, 'Naissance');
  return [str(b.first, 60, 'Prénom', true), str(b.last, 60, 'Nom'), str(b.maiden, 60, 'Nom de naissance'), ['F', 'M'].includes(b.sex) ? b.sex : '', ...birth, str(b.place, 100, 'Lieu de naissance'), str(b.job, 100, 'Métier'), b.quiet ? 1 : 0];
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
// Fratrie : un parent en commun ou, quand aucun n'est connu, un lien direct (table siblings). Jamais de fiche inventée.
const bonded = x => all('SELECT b AS o FROM siblings WHERE a=? UNION SELECT a FROM siblings WHERE b=?', x, x).map(r => r.o);
const siblingsOf = x => [...new Set([...all('SELECT DISTINCT o.child FROM parents m JOIN parents o ON o.parent=m.parent WHERE m.child=? AND o.child<>?', x, x).map(r => r.child), ...bonded(x)])];
const bind = l => l.forEach((a, i) => l.slice(i + 1).forEach(b => a !== b && run('INSERT OR IGNORE INTO siblings VALUES(?,?)', Math.min(a, b), Math.max(a, b))));
const childrenOf = x => all('SELECT child FROM parents WHERE parent=?', x).map(r => r.child);
// Retirer une fiche ne sépare pas ses enfants : ceux qui n'avaient qu'elle en commun restent frères et sœurs.
function removePerson(x) {
  const kids = childrenOf(x);
  kids.forEach((a, i) => kids.slice(i + 1).forEach(b => { const q = parentsOf(b); if (!parentsOf(a).some(y => y !== x && q.includes(y))) bind([a, b]); }));
  run('DELETE FROM persons WHERE id=?', x);
}
// r : co (l'autre parent), also (proches concernés par le même lien), couple (les deux parents forment un couple), share (parents communs de la fratrie).
function relate({ type, to, co, also, couple, share }, x) {
  need(to !== x, 400, 'Lien impossible.');
  if (type === 'parent' || type === 'child') {
    const [child, parent] = type === 'parent' ? [to, x] : [x, to], before = parentsOf(child), sibs = siblingsOf(child);
    need(also.every(s => sibs.includes(s)), 400, 'Cette personne n’est pas de la même fratrie.');
    for (const c of [child, ...also]) { addParent(c, parent); if (co && co !== parent && (c === child || parentsOf(c).length < 2)) addParent(c, co); }
    if (type === 'parent' && !co && couple && before.length === 1 && before[0] !== parent) addCouple(before[0], parent);
  } else if (type === 'partner') {
    addCouple(to, x);
    for (const c of also) { const ps = parentsOf(c); need(ps.length === 1 && (ps[0] === to || ps[0] === x), 400, 'Cet enfant a déjà deux parents.'); addParent(c, ps[0] === to ? x : to); }
  } else if (type === 'sibling') {
    let a = to, b = x; if (!parentsOf(a).length && parentsOf(b).length) [a, b] = [b, a];
    const ps = parentsOf(a), common = share ? ps.filter(q => share.includes(q)) : ps, others = [b, ...bonded(b).filter(s => !parentsOf(s).length)], own = parentsOf(b);
    if (!common.length) bind([...new Set([a, b, ...(ps.length || own.length ? [] : [...bonded(a), ...bonded(b)])])]);
    else if (!(own.length === 2 && own.some(q => ps.includes(q)))) for (const s of others) common.forEach(q => addParent(s, q));
  } else need(false, 400, 'Lien inconnu.');
}
// Les anciennes fiches « Parent inconnu » créées automatiquement, et restées vides, deviennent de simples liens de fratrie.
tx(() => all(`SELECT id FROM persons p WHERE first='Parent inconnu' AND in_tree=1 AND last='' AND maiden='' AND place='' AND job='' AND dead=0 AND bd IS NULL AND bm IS NULL AND by IS NULL
  AND NOT EXISTS(SELECT 1 FROM parents WHERE child=p.id) AND NOT EXISTS(SELECT 1 FROM notes WHERE person_id=p.id) AND NOT EXISTS(SELECT 1 FROM photos WHERE person_id=p.id)`).forEach(p => removePerson(p.id)));
const cols = 'first,last,maiden,sex,bd,bm,by,place,job,dead';
T('POST', '/api/tree/:group/persons', ({ user, p, body }) => {
  const g = inGroup(user, id(p.group)), same = v => { const x = person(user, v); need(x.group_id === g.id, 400, 'Cette personne appartient à un autre groupe.'); return x.id; };
  const nid = tx(() => {
    let nid;
    if (body.existing) { nid = same(body.existing); run('UPDATE persons SET in_tree=1 WHERE id=?', nid); }
    else nid = Number(run(`INSERT INTO persons(${cols},group_id,in_tree,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,1,?)`, ...fields(body), g.id, user.id).lastInsertRowid);
    if (body.relation) {
      const r = body.relation, ids = v => { need(Array.isArray(v) && v.length <= 60, 400, 'Liste invalide.'); return [...new Set(v.map(same))]; };
      relate({ type: r.type, to: same(r.to), co: r.co ? same(r.co) : null, also: ids(r.also ?? []), couple: r.couple !== false, share: r.share ? ids(r.share) : null }, nid);
    }
    return nid;
  });
  changed(g.id, user); return { id: nid };
});
T('PUT', '/api/tree/persons/:id', ({ user, p, body }) => { const x = editable(person(user, p.id)); run(`UPDATE persons SET ${cols.split(',').map(c => c + '=?').join(',')} WHERE id=?`, ...fields(body), x.id); changed(x.group_id, user); return { ok: true }; });
T('DELETE', '/api/tree/persons/:id', ({ user, p }) => { const x = editable(person(user, p.id)); tx(() => removePerson(x.id)); changed(x.group_id, user); return { ok: true }; });
const pair = (u, body) => { const a = person(u, body.a), b = person(u, body.b); need(a.group_id === b.group_id, 400, 'Groupes différents.'); need(a.edit || b.edit, 403, 'Tu ne peux modifier que les liens des fiches que tu as créées.'); return [a, b]; };
T('POST', '/api/tree/unlink', ({ user, body }) => {
  const [a, b] = pair(user, body);
  if (body.type === 'sibling') for (const o of [a.id, ...bonded(a.id)]) run('DELETE FROM siblings WHERE a=? AND b=?', Math.min(o, b.id), Math.max(o, b.id)); // b quitte la fratrie de a
  else if (body.type === 'couple') run('DELETE FROM couples WHERE a=? AND b=?', Math.min(a.id, b.id), Math.max(a.id, b.id)); else run('DELETE FROM parents WHERE (child=? AND parent=?) OR (child=? AND parent=?)', a.id, b.id, b.id, a.id);
  changed(a.group_id, user); return { ok: true };
});
T('POST', '/api/tree/couple', ({ user, body }) => { const [a, b] = pair(user, body); run('UPDATE couples SET ended=? WHERE a=? AND b=?', body.ended ? 1 : 0, Math.min(a.id, b.id), Math.max(a.id, b.id)); changed(a.group_id, user); return { ok: true }; });

T('GET', '/api/tree/persons/:id/notes', ({ user, p }) => { const x = person(user, p.id); return all('SELECT n.id,n.text,n.created,n.author,u.name FROM notes n LEFT JOIN users u ON u.id=n.author WHERE person_id=? ORDER BY n.id DESC', x.id).map(n => ({ ...n, mine: n.author === user.id, edit: n.author === user.id || !!x.group.can_edit })); });
T('POST', '/api/tree/persons/:id/notes', ({ user, p, body }) => { const x = person(user, p.id); run('INSERT INTO notes(person_id,author,text,created) VALUES(?,?,?,?)', x.id, user.id, str(body.text, 5000, 'Note', true), Date.now()); changed(x.group_id, user); return { ok: true }; });
const note = (u, nid) => { const n = get('SELECT * FROM notes WHERE id=?', id(nid)); need(n, 404, 'Note introuvable.'); n.person = person(u, n.person_id); return n; };
T('PUT', '/api/tree/notes/:id', ({ user, p, body }) => { const n = note(user, p.id); need(n.author === user.id, 403, 'Seul l’auteur peut modifier une note.'); run('UPDATE notes SET text=? WHERE id=?', str(body.text, 5000, 'Note', true), n.id); return { ok: true }; });
T('DELETE', '/api/tree/notes/:id', ({ user, p }) => { const n = note(user, p.id); need(n.author === user.id || n.person.group.can_edit, 403, 'Seul l’auteur ou un gestionnaire peut supprimer une note.'); run('DELETE FROM notes WHERE id=?', n.id); changed(n.person.group_id, user); return { ok: true }; });
