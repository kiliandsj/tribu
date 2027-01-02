import { readFileSync } from 'node:fs'; import { DatabaseSync } from 'node:sqlite'; import { readdirSync } from 'node:fs';
import test from 'node:test'; import assert from 'node:assert/strict';
import { spawn } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { Chess } from '../public/vendor/chess.js';
import { need, levelOf, progress } from '../public/shared/levels.js';
import { marks, plain } from '../public/shared/word.js';
import { FORMS, PROPER, unknown } from '../server/dico.js';
import { generate, rate, countSolutions, LEVELS } from '../public/shared/sudoku.js';
const PORT = 8123, U = `http://127.0.0.1:${PORT}`; const DIR = mkdtempSync(join(tmpdir(), 'tribu-')), G = 'http://127.0.0.1:8124'; let srv;
class C { constructor(ip, base = U) { this.ip = ip; this.base = base; } async r(m, p, b, h = {}) { const r = await fetch(this.base + '/api' + p, { method: m, headers: { 'X-Tribu': '1', 'X-Forwarded-For': this.ip, Cookie: this.c || '', ...h }, body: b && JSON.stringify(b) }); const c = r.headers.get('set-cookie'); if (c) this.c = c.split(';')[0]; return { s: r.status, d: await r.json() }; }
  async ok(...a) { const r = await this.r(...a); assert.equal(r.s, 200, JSON.stringify([a, r.d])); return r.d; } async no(s, ...a) { const r = await this.r(...a); assert.equal(r.s, s, JSON.stringify([a, r.d])); return r.d; } }
test.before(async () => { srv = spawn('node', ['server/index.js'], { env: { ...process.env, DATA_DIR: DIR, PORT, SETUP_CODE: 'install', GUEST_PORT: 8124, GUEST_URL: 'http://192.168.1.41:8100' }, stdio: ['ignore', 'pipe', 'inherit'] }); for await (const l of srv.stdout) if (String(l).includes('invités')) break; });
test.after(() => srv.kill());
const A = new C('1.1.1.1'), B = new C('2.2.2.2'), D = new C('3.3.3.3'); let fam, amis, bob, dan;
const join2 = async (c, name, o) => { const l = await A.ok('POST', '/admin/invites', { label: name, ...o }); await c.ok('POST', '/link/use', { token: l.token, name, code: '482913' }); await c.no(404, 'POST', '/link/use', { token: l.token, name: 'x', code: '482913' }); return (await c.ok('GET', '/state')).me; };

test('niveaux : unicité et palier', () => { for (const [i, l] of LEVELS.entries()) for (let k = 0; k < 3; k++) { const p = generate(l.id); assert.equal(countSolutions(p.puzzle), 1); assert.equal(rate(p.puzzle), i + 1); } });
test('installation et invitations', async () => {
  await A.no(403, 'POST', '/setup', { setup: 'faux', name: 'Kil', code: 'motdepasse-long', group: 'Famille' });
  await A.ok('POST', '/setup', { setup: 'install', name: 'Kil', code: 'motdepasse-long', group: 'Famille' });
  await B.no(403, 'POST', '/setup', { setup: 'install', name: 'X', code: 'motdepasse-long', group: 'F' });
  fam = (await A.ok('GET', '/state')).me.groups[0].id; amis = (await A.ok('POST', '/admin/groups', { name: 'Amis' })).id;
  bob = await join2(B, 'Bob', { modules: ['sudoku', 'birthdays', 'tree'], groups: [fam] }); dan = await join2(D, 'Dan', { modules: ['sudoku', 'birthdays'], groups: [amis] });
  const l = await A.ok('POST', '/admin/invites', { label: 'z' }); for (const code of ['123456', '000000', '121212', '12345']) await new C('9.9.9.9').no(400, 'POST', '/link/use', { token: l.token, name: 'Z', code });
  await new C('9.9.9.9').no(409, 'POST', '/link/use', { token: l.token, name: 'BOB', code: '482913' });
});
test('droits et protections', async () => {
  await new C('4').no(401, 'GET', '/home'); await B.no(403, 'GET', '/admin'); await D.no(403, 'GET', `/tree/${amis}`); await B.no(403, 'GET', `/tree/${amis}`);
  await B.no(403, 'POST', '/logout', {}, { 'X-Tribu': '0' });
  const X = new C('5.5.5.5'); for (let i = 0; i < 6; i++) await X.no(401, 'POST', '/login', { name: 'Bob', code: 'mauvais' + i }); await X.no(429, 'POST', '/login', { name: 'Bob', code: '482913' });
  const Y = new C('6.6.6.6'); await Y.ok('POST', '/login', { name: 'bob', code: '482913' });
  const r = await A.ok('POST', `/admin/users/${bob.id}/reset`); await Y.ok('POST', '/link/use', { token: r.token, code: '739184' }); await B.no(401, 'GET', '/home'); await B.ok('POST', '/login', { name: 'Bob', code: '739184' });
});
test('anniversaires par groupe', async () => {
  const p = await A.ok('POST', '/birthdays', { first: 'Jeanne', last: 'Test', birth: { d: 29, m: 2, y: 1960 }, group: fam });
  await A.no(400, 'POST', '/birthdays', { first: 'J', birth: { d: 31, m: 4 }, group: fam }); await A.no(400, 'POST', '/birthdays', { first: 'J', birth: { d: 29, m: 2, y: 2023 }, group: fam });
  await D.no(403, 'POST', '/birthdays', { first: 'J', birth: { d: 1, m: 4 }, group: fam }); assert.equal((await D.ok('GET', '/birthdays')).length, 0); assert.equal((await B.ok('GET', '/birthdays'))[0].edit, false);
  await B.no(403, 'DELETE', '/birthdays/' + p.id); await A.ok('PUT', `/admin/users/${bob.id}`, { groups: [{ id: fam, can_edit: 1 }] }); await B.ok('PUT', '/birthdays/' + p.id, { first: 'Jeanne', birth: { d: 28, m: 2 } });
});
test('arbre : liens, cycles, notes, date partagée', async () => {
  const add = (c, b) => c.ok('POST', `/tree/${fam}/persons`, b).then(r => r.id), j = (await A.ok('GET', '/birthdays'))[0].id;
  const m = await add(A, { first: 'Moi', birth: { y: 1998, m: 5, d: 4 } }); 
  await add(A, { existing: j, relation: { type: 'parent', to: m } }); const pa = await add(B, { first: 'Papa', relation: { type: 'parent', to: m } }); await A.no(409, 'POST', `/tree/${fam}/persons`, { first: 'Trois', relation: { type: 'parent', to: m } });
  const s = await add(A, { first: 'Soeur', relation: { type: 'sibling', to: m } }); await A.no(409, 'POST', `/tree/${fam}/persons`, { existing: m, relation: { type: 'parent', to: pa } });
  const t = await A.ok('GET', `/tree/${fam}`); assert.equal(t.persons.length, 4);
  const jpg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 1, 2]).toString('base64'); await A.no(400, 'PUT', `/people/${m}/photo`, { image: 'data:image/svg+xml;base64,AAAA' }); const v = (await A.ok('PUT', `/people/${m}/photo`, { image: jpg })).photo;
  assert.equal((await fetch(`${U}/api/people/${m}/photo/${v}`, { headers: { Cookie: B.c } })).headers.get('content-type'), 'image/jpeg'); assert.equal((await fetch(`${U}/api/people/${m}/photo/${v}`, { headers: { Cookie: D.c } })).status, 403);
  const seul = await add(A, { first: 'Seul' }), frere = await add(A, { first: 'Frere', relation: { type: 'sibling', to: seul } }), t2 = await A.ok('GET', `/tree/${fam}`); assert.equal(t2.persons.length, 6); assert.deepEqual(t2.siblings, [{ a: seul, b: frere }]); assert.equal(t.parents.filter(x => x.child === s).length, 2); assert.equal(t.couples.length, 1); assert.equal((await A.ok('GET', '/birthdays')).length, 2);
  await B.ok('POST', `/tree/persons/${m}/notes`, { text: 'Né à Nantes' }); const n = (await A.ok('GET', `/tree/persons/${m}/notes`))[0]; assert.equal(n.name, 'Bob'); await A.no(403, 'PUT', '/tree/notes/' + n.id, { text: 'x' });
  const moi = { first: 'Moi', birth: { y: 1998, m: 5, d: 4 } }; await A.ok('PUT', '/tree/persons/' + m, { ...moi, quiet: true }); assert.ok(!(await A.ok('GET', '/birthdays')).some(x => x.id === m)); await A.ok('PUT', '/tree/persons/' + m, moi); assert.ok((await A.ok('GET', '/birthdays')).some(x => x.id === m));
  await A.no(409, 'DELETE', '/birthdays/' + m); await A.ok('POST', '/tree/unlink', { type: 'parent', a: m, b: pa }); await A.ok('DELETE', '/tree/persons/' + pa); assert.equal((await A.ok('GET', `/tree/${fam}`)).couples.length, 0);
});
test('arbre : la fratrie suit les parents, sans fiche inventée', async () => {
  const gid = (await A.ok('POST', '/admin/groups', { name: 'Fratrie' })).id, P = `/tree/${gid}/persons`;
  const add = (first, type, to, more) => A.ok('POST', P, { first, relation: type && { type, to, ...more } }).then(r => r.id), tree = () => A.ok('GET', `/tree/${gid}`), par = async c => (await tree()).parents.filter(x => x.child === c).map(x => x.parent).sort((a, b) => a - b);
  const a = await add('A'), b = await add('B', 'sibling', a), c = await add('C', 'sibling', b); assert.equal((await tree()).siblings.length, 3); assert.equal((await tree()).persons.length, 3);
  const ma = await add('Ma', 'parent', a, { also: [b, c] }), pa = await add('Pa', 'parent', b, { also: [a] }); // C : demi-frère, l'autre parent est décoché
  assert.deepEqual(await par(a), [ma, pa]); assert.deepEqual(await par(b), [ma, pa]); assert.deepEqual(await par(c), [ma]); assert.equal((await tree()).couples.length, 1);
  const d = await add('D', 'sibling', a, { share: [pa] }); assert.deepEqual(await par(d), [pa]); const e = await add('E', 'sibling', a); assert.deepEqual(await par(e), [ma, pa]);
  await A.no(400, 'POST', P, { first: 'X', relation: { type: 'parent', to: c, also: [pa] } });
  const solo = await add('Solo'), k1 = await add('K1', 'child', solo), k2 = await add('K2', 'child', solo), mate = await add('Mate', 'partner', solo, { also: [k1, k2] }); assert.deepEqual(await par(k2), [solo, mate]);
  const k3 = await add('K3', 'child', solo); await A.ok('DELETE', `/tree/persons/${solo}`); let t = await tree(); assert.ok(t.siblings.some(s => s.a === k1 && s.b === k3)); assert.ok(!t.siblings.some(s => s.a === k1 && s.b === k2));
  const u = await add('U'), v = await add('V', 'sibling', u), w = await add('W'); await A.ok('POST', P, { existing: w, relation: { type: 'child', to: ma } }); await A.ok('POST', P, { existing: w, relation: { type: 'sibling', to: u } }); assert.deepEqual(await par(v), [ma]); // rejoindre une fratrie dont les parents sont connus
  const x = await add('X'), y = await add('Y', 'sibling', x), z = await add('Z', 'sibling', x); await A.ok('POST', '/tree/unlink', { type: 'sibling', a: x, b: y }); t = await tree(); assert.deepEqual(t.siblings.filter(s => [x, y, z].includes(s.a)), [{ a: x, b: z }]);
  await A.ok('DELETE', `/admin/groups/${gid}`);
});
test('géographie : préfectures et massifs', async () => {
  for (const [quiz, n] of [['pre20', 20], ['prq', 101], ['alpesm12', 12], ['mondem30', 30], ['mcentralm16', 16]]) { const r = await A.ok('POST', '/geo/start', { quiz, mode: 'normal' }); assert.equal(new Set(r.ids).size, n); }
  await A.no(400, 'POST', '/geo/start', { quiz: 'alpesm22', mode: 'expert' }); await A.ok('POST', '/geo/start', { quiz: 'prq20', mode: 'expert' });
});
test('géographie : lieux, épingles du monde, duels', async () => {
  const { QUIZZES, familyOf, zoneOf, modesOf, kmTo, duelOf, withCapitals } = await import('../public/shared/geo.js'), { readFileSync } = await import('node:fs'), map = f => withCapitals(JSON.parse(readFileSync(new URL(`../public/maps/${f}.json`, import.meta.url), 'utf8')));
  assert.equal(new Set(QUIZZES.map(q => q.id)).size, QUIZZES.length); for (const q of QUIZZES) { assert.ok(familyOf(q), q.id); assert.ok(zoneOf(q), q.id); assert.ok(q.count && q.xp && q.name); }
  const W = map('pays'), q = QUIZZES.find(q => q.id === 'sowb'); for (const id in W.som) assert.ok(kmTo(W, q, id, [W.som[id].x, W.som[id].y]) < 12, W.som[id].n); const at = n => Object.values(W.som).find(x => x.n === n), id = Object.keys(W.som).find(k => W.som[k].n === 'Mont Fuji'); assert.ok(Math.abs(kmTo(W, q, id, [at('Everest').x, at('Everest').y]) - 4900) < 200);
  const D = map('duel'); for (const q of QUIZZES.filter(q => q.duel)) for (const m of modesOf(q)) { const r = await A.ok('POST', '/geo/start', { quiz: q.id, mode: m.id }); assert.equal(new Set(r.ids).size, q.count, q.id + m.id); for (const k of r.ids) { const d = duelOf(D, k); assert.ok(d.u === 'lon' ? d.a[1] < d.b[1] : d.a[1] > d.b[1], k); assert.ok(!q.z || D[k.split(':')[0]].z === q.z); } }
});
// Une personne n'est « présente » dans l'Arène que si son application est ouverte (flux d'évènements).
const open = async c => { const ac = new AbortController(), r = await fetch(c.base + '/api/events', { headers: { Cookie: c.c }, signal: ac.signal }); (async () => { try { for await (const _ of r.body); } catch { /* fermé */ } })(); return () => ac.abort(); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const play = (c, m, b) => c.ok('POST', `/arena/match/${m}/play`, b);
test('arène : présence visible ou masquée', async () => {
  const see = async () => (await A.ok('GET', '/arena')).people.find(p => p.id === bob.id).online; assert.equal(await see(), false); const shut = await open(B); assert.equal(await see(), true); assert.equal((await A.ok('GET', '/home')).arena.here, 1);
  await B.ok('PUT', '/me/presence', { hidden: true }); assert.equal(await see(), false); assert.equal((await A.ok('GET', '/home')).arena.here, 0); assert.equal((await B.ok('GET', '/state')).me.hidden, true); await B.ok('PUT', '/me/presence', { hidden: false }); assert.equal(await see(), true); shut(); await wait(200);
});
test('arène : salon, sudoku à deux, pénalité, victoire, départ', async () => {
  const shut = [await open(A)]; await B.no(404, 'POST', '/arena/rooms', { people: [dan.id] }); const r = await A.ok('POST', '/arena/rooms', { people: [bob.id] }), R = `/arena/rooms/${r.id}/`; await D.no(404, 'POST', R + 'join'); assert.equal((await B.ok('GET', '/arena')).invites[0].host, 'Kil'); assert.equal((await B.ok('GET', '/home')).arena.invites.length, 1);
  await A.no(400, 'POST', R + 'choose', { game: 'chess', choice: 'x' }); await A.ok('POST', R + 'choose', { game: 'sudoku', choice: 'facile' }); await A.no(409, 'POST', R + 'start'); await B.no(403, 'POST', R + 'choose', { game: 'sudoku', choice: 'expert' }); await B.ok('POST', R + 'join'); await A.no(409, 'POST', R + 'start'); shut.push(await open(B)); await B.no(403, 'POST', R + 'start');
  await A.ok('POST', R + 'choose', { game: 'geo', choice: 'reg' }); assert.match((await A.no(409, 'POST', R + 'start')).error, /Bob/); await A.ok('POST', R + 'choose', { game: 'sudoku', choice: 'facile' }); const s = await A.ok('POST', R + 'start'), m = s.match.id, M = `/arena/match/${m}`; await A.no(409, 'POST', R + 'start'); assert.equal((await A.ok('GET', M)).state, 'count'); assert.equal((await A.ok('GET', M)).mine, undefined); await D.no(404, 'GET', M);
  await wait(5100); const a = await A.ok('GET', M), c = await B.ok('GET', M); assert.equal(a.mine.puzzle, c.mine.puzzle); assert.ok(!JSON.stringify(a).includes('solution')); const { solve } = await import('../public/shared/sudoku.js'), sol = solve(a.mine.puzzle), holes = [...a.mine.puzzle].flatMap((x, i) => x === '0' ? [i] : []);
  const w = await play(B, m, { cell: holes[0], value: sol[holes[0]] % 9 + 1 }); assert.equal(w.reply.wrong, true); assert.ok(w.match.mine.blockedUntil - w.match.now > 9000); assert.equal((await play(B, m, { cell: holes[0], value: sol[holes[0]] })).reply.idle, true);
  let x; for (const i of holes) x = await play(A, m, { cell: i, value: sol[i] }); assert.equal(x.match.state, 'play'); assert.equal(x.match.done, true); await B.no(403, 'POST', M + '/stop'); x = (await A.ok('POST', M + '/stop')).match; assert.equal(x.state, 'over'); assert.deepEqual(x.board.map(p => [p.name, p.place, p.beaten]), [['Kil', 1, 1], ['Bob', 2, 0]]);
  assert.deepEqual(x.gain.lines, [['Grille facile', 50], ['Adversaires battus', 15], ['Première partie du jour', 20]]); assert.deepEqual(x.gain.badges.map(x => x.id), ['b1', 'bpur']); assert.equal(x.gain.xp, 85 + 75); assert.equal((await A.ok('GET', M)).gain.id, x.gain.id); assert.equal((await B.ok('GET', M)).gain, null); assert.equal((await A.ok('GET', '/home')).xp.xp, 160);
  const g = (await A.ok('GET', '/arena')); assert.equal(g.room.seats.find(s => s.me).points, 1); assert.deepEqual(g.stats, { played: 1, won: 1, beaten: 1 }); assert.equal((await A.ok('GET', '/history/sudoku/0')).list[0].title, 'Arène, contre Bob'); await A.ok('POST', R + 'leave'); assert.equal((await B.ok('GET', '/arena')).room.mine, true); await B.ok('POST', R + 'leave'); assert.equal((await B.ok('GET', '/arena')).room, null); await A.no(409, 'POST', R + 'join'); shut.forEach(f => f());
});
test('tous les jeux : accès sans les services de la famille', async () => {
  const E = new C('8.8.8.8'), e = await join2(E, 'Eve', { modules: ['*games'], groups: [fam] }); assert.deepEqual(e.modules, ['sudoku', 'chess', 'word', 'geo', 'long', 'count']); await E.no(403, 'GET', '/birthdays'); await E.no(403, 'GET', `/tree/${fam}`); assert.deepEqual(Object.keys(await E.ok('GET', '/home')), ['sudoku', 'chess', 'word', 'geo', 'long', 'count', 'xp', 'arena']); assert.ok((await E.ok('GET', '/arena')).people.some(o => o.name === 'Bob'));
});
test('échecs : problème du jour jugé par le serveur, jeu libre et niveau', async () => {
  const E = new C('8.8.4.4'); await E.ok('POST', '/login', { name: 'Eve', code: '482913' }); await B.no(403, 'GET', '/chess');
  const a = await A.ok('POST', '/chess/daily'), e = await E.ok('POST', '/chess/daily'); assert.equal(a.id, e.id); assert.equal(a.solution, null); assert.equal(a.past.length, 1);
  await A.no(409, 'POST', '/chess/daily/move', { day: '2020-01-01', move: 'e2e4' }); const sol = (await E.ok('POST', '/chess/daily/solution', { day: a.day })).solution; assert.ok(sol.length >= 4);
  const g = new Chess(a.fen); g.move(sol[0]); const bad = g.moves({ verbose: true }).map(m => m.lan).find(m => m !== sol[1] && !new Chess(g.fen()).move(m).san.includes('#')); assert.equal((await A.ok('POST', '/chess/daily/move', { day: a.day, move: bad })).ok, false); await A.no(400, 'POST', '/chess/daily/move', { day: a.day, move: 'a1a1' });
  let r; for (let i = 1; i < sol.length; i += 2) { r = await A.ok('POST', '/chess/daily/move', { day: a.day, move: sol[i] }); assert.equal(r.ok, true); } assert.equal(r.done.solved, true); assert.equal(r.done.errors, 1); assert.equal(r.board.length, 1); assert.ok(r.gain.lines.some(x => x[0] === 'Deuxième jeu du jour')); assert.ok(r.gain.lines.some(x => x[0] === 'Avec aide ou erreur' && x[1] < 0)); assert.deepEqual(r.gain.badges.map(x => x.id).sort(), ['cd1', 'duo']);
  for (const level of ['debutant', 'facile', 'moyen', 'difficile', 'expert', 'adapte']) { const n = await A.ok('POST', '/chess/next', { level, theme: 'fork' }); assert.ok(n.tags.includes('fork')); }
  const n = await A.ok('POST', '/chess/next', { level: 'moyen', theme: 'tous' }), x = await A.ok('POST', '/chess/result', { id: n.id, clean: true }); assert.ok(x.change > 0); assert.equal(x.gain.lines[0][1], 15); assert.equal((await A.ok('POST', '/chess/result', { id: n.id, clean: true })).change, 0);
  const s = await A.ok('POST', '/chess/next', { level: 'moyen', theme: 'tous' }), before = (await A.ok('GET', '/progress')).xp; assert.equal((await A.ok('POST', '/chess/result', { id: s.id, clean: false, shown: true })).gain, null); const g2 = await A.ok('GET', '/progress'); assert.equal(g2.xp, before); assert.equal(g2.xp, g2.games.sudoku + g2.games.chess + 25); assert.equal(g2.days, 1);
});
test('mot caché : marques, dictionnaire, secret, indices, fin de partie', async () => {
  assert.equal(marks('allee', 'ballon'.slice(0, 5)), '11200'); assert.equal(marks('ecole', 'melee'), '10012'); assert.equal(marks('arbre', 'arbre'), '22222');
  await B.no(403, 'GET', '/word'); const E = new C('8.8.4.4'); await E.ok('POST', '/login', { name: 'Eve', code: '482913' });
  const a = await A.ok('POST', '/word/jour/open'), e = await E.ok('POST', '/word/jour/open'), P = '/word/jour/'; assert.equal(a.len, e.len); assert.equal(a.word, null); assert.equal(a.board, null);
  await A.no(409, 'POST', P + 'guess', { key: 1, word: 'x' }); await A.no(400, 'POST', P + 'guess', { key: a.key, word: 'ab' }); const z = await A.ok('POST', P + 'guess', { key: a.key, word: 'z'.repeat(a.len) }); assert.ok(z.refused); assert.equal(z.rows.length, 0);
  const gu = await E.ok('POST', P + 'giveup', { key: e.key }), word = plain(gu.word); assert.equal(gu.gain, null); assert.equal(gu.done.solved, false); assert.equal((await A.ok('GET', '/word')).board[0].rows, null);
  const h1 = await A.ok('POST', P + 'hint', { key: a.key }); const [[i, c]] = Object.entries(h1.hints); assert.equal(word[i], c);
  const w = await A.ok('POST', P + 'guess', { key: a.key, word: gu.word.toUpperCase() }); assert.equal(w.done.solved, true); assert.deepEqual(w.gain.lines.map(x => x[0]).slice(0, 3), [`Mot de ${a.len} lettres`, '1 indice', 'Mot du jour']); assert.equal(w.board[0].name, 'Kil'); assert.equal(w.board[1].solved, false);
  assert.equal((await A.ok('POST', P + 'guess', { key: a.key, word })).gain, undefined);
  for (const len of [5, 6, 7, 8]) { const n = await A.ok('POST', '/word/new', { len }); assert.equal(n.len, len); assert.equal(n.word, null); }
  const n = await A.ok('POST', '/word/new', { len: 5 }); let l; for (const word of ['arbre', 'balle', 'chien', 'corde', 'danse', 'ecole', 'fleur', 'genou']) if (!l?.done) l = await A.ok('POST', '/word/libre/guess', { key: n.key, word }); assert.ok(l.done); assert.ok(l.word); if (!l.done.solved) assert.deepEqual(l.gain.lines, [['Mot non trouvé', 5]]);
});
test('géographie : cartes complètes, points, records', async () => {
  const m = await (await fetch(U + '/maps/france.json')).json(); assert.equal(Object.keys(m.reg).length, 18); assert.equal(Object.keys(m.dep).length, 101); for (const d of Object.values(m.dep)) { assert.ok(m.reg[d.r]); assert.ok(d.d.every(x => /^M[\d l.z-]+/.test(x[1]))); }
  await B.no(403, 'GET', '/geo'); await A.no(400, 'POST', '/geo/start', { quiz: 'x', mode: 'normal' }); const s = await A.ok('POST', '/geo/start', { quiz: 'reg', mode: 'expert' }); assert.equal(new Set(s.ids).size, 18);
  await A.no(400, 'POST', '/geo/finish', { key: s.key, misses: {} }); await A.no(409, 'POST', '/geo/finish', { key: 1 }); await new Promise(r => setTimeout(r, 9050));
  const f = await A.ok('POST', '/geo/finish', { key: s.key, misses: { [s.ids[0]]: 1, [s.ids[1]]: 3 } }); assert.equal(f.points, 1650); assert.equal(f.errors, 4); assert.equal(f.record, true); assert.deepEqual(f.gain.lines.slice(0, 3), [['Les régions', 20], ['Sans frontières', 6], ['Erreurs', -2]]); assert.equal(f.board[0].me, true);
  await A.no(409, 'POST', '/geo/finish', { key: s.key, misses: {} });
  const riv = await A.ok('POST', '/geo/start', { quiz: 'riv', mode: 'normal' }); assert.equal(riv.ids.length, 12); assert.ok(riv.ids.includes('loire') && !riv.ids.includes('marne'));
  const map = JSON.parse(readFileSync(new URL('../public/maps/france.json', import.meta.url), 'utf8')), v = await A.ok('POST', '/geo/start', { quiz: 'city', mode: 'normal' }), pins = Object.fromEntries(v.ids.map(i => [i, [map.city[i].x, map.city[i].y]])); assert.equal(v.ids.length, 20);
  pins[v.ids[0]][0] += 100 / map.km; delete pins[v.ids[1]]; pins[v.ids[2]] = ['x', null]; await new Promise(r => setTimeout(r, 10050)); const w = await A.ok('POST', '/geo/finish', { key: v.key, pins }); assert.equal(w.points, 1737); assert.equal(w.errors, 205); assert.equal(w.gain.lines.find(l => l[0] === 'Distances')[1], -3); assert.equal((await A.ok('POST', '/geo/start', { quiz: 'dep', mode: 'facile' })).ids.length, 101);
});
test('géographie : villes de Bretagne et drapeaux', async () => {
  const { QUIZZES, poolOf, withCapitals } = await import('../public/shared/geo.js'), { options, read } = await import('../public/modules/flags.js').catch(() => ({})), load = f => JSON.parse(readFileSync(new URL(`../public/maps/${f}.json`, import.meta.url), 'utf8'));
  for (const q of QUIZZES.filter(q => !q.duel)) { const d = withCapitals(load(q.map || 'france')), pool = poolOf(d, q); assert.ok(pool.length >= q.count, q.id); if (/Les \d+$/.test(q.short)) assert.equal(pool.length, q.count, q.id); }
  for (const [f, n, l] of [['bzh', 30, 10], ['cda', 20], ['iev', 20], ['pdl', 30], ['monde', 30, 20], ['france', 31, 20]]) { const d = load(f), W = d.maps[0].w, H = d.maps[0].h; assert.equal(Object.keys(d.riv).length, n); assert.equal(Object.keys(d.lac || {}).length, l || 0); for (const x of [...Object.values(d.riv), ...Object.values(d.lac || {})]) { assert.ok(x.l.length && x.l.every(p => p.length > 3), x.n); assert.ok(x.t[0] > 0 && x.t[0] < W && x.t[1] > 0 && x.t[1] < H, x.n); } if (f !== 'monde') assert.ok(d.road.a.length > 300); }
  const fl = load('drapeaux'); for (const [l, dir] of [['flag', 'monde'], ['ffr', 'france']]) for (const [id, x] of Object.entries(fl[l])) { assert.ok(readFileSync(new URL(`../public/flags/${dir}/${id}.${x.e || 'svg'}`, import.meta.url)).length > 80, id); if (options) for (const m of ['facile', 'normal']) { const o = options(fl[l], id, m, 1); assert.equal(new Set(o).size, m === 'facile' ? 4 : 6, id); assert.ok(o.includes(id)); assert.ok(!(x.t || []).some(t => o.includes(t)), id); assert.deepEqual(o, options(fl[l], id, m, 1)); } }
  if (read) { const f = fl.flag; for (const [t, id] of [['etats unis', 'us'], ['USA', 'us'], ['Cote divoire', 'ci'], ['Les Pays-Bas', 'nl'], ['alemagne', 'de'], ['Iran', 'ir'], ['irak', 'iq'], ['Niger', 'ne'], ['nigeria', 'ng'], ['guinee', 'gn'], ['RDC', 'cd'], ['bzzzz', null]]) assert.equal(read(f, t), id, t); for (const id in f) assert.equal(read(f, f[id].n), id, f[id].n); for (const id in fl.ffr) assert.equal(read(fl.ffr, fl.ffr[id].n), id, id); }
  const caps = withCapitals(load('drapeaux')).cap; assert.equal(Object.keys(caps).length, 195); if (read) { for (const id in caps) assert.equal(read(caps, caps[id].n), id, caps[id].n); for (const [t, id] of [['washington dc', 'us'], ['Bruxelle', 'be'], ['kyiv', 'ua'], ['Kingston', 'jm'], ['canbera', 'au']]) assert.equal(read(caps, t), id, t); for (const id in caps) assert.equal(new Set(options(caps, id, 'normal', 2)).size, 6); }
  await A.no(400, 'POST', '/geo/start', { quiz: 'ievr', mode: 'expert' }); const e = await A.ok('POST', '/geo/start', { quiz: 'fe20', mode: 'expert' }); assert.ok(e.ids.length === 20 && e.ids.every(i => fl.flag[i].c === 'eu'));
  const v = await A.ok('POST', '/geo/start', { quiz: 'iev20', mode: 'normal' }), m = load('iev'), pins = Object.fromEntries(v.ids.map(i => [i, [m.city[i].x, m.city[i].y]])); pins[v.ids[0]][0] += 15 / m.km; await new Promise(r => setTimeout(r, 10050));
  const w = await A.ok('POST', '/geo/finish', { key: v.key, pins }); assert.equal(w.points, 1937); assert.equal(w.max, 2000);
});
test('dictionnaire : conjugaisons acceptées, noms propres refusés en clair', () => {
  for (const w of ['chantates', 'bouillez', 'nagerions']) assert.ok(FORMS.has(w), w);
  for (const w of ['lyon', 'berlin', 'nantes']) { assert.ok(PROPER.has(w) && !FORMS.has(w), w); assert.match(unknown(w), /noms propres/); } for (const w of ['paris', 'pierre', 'rose', 'tours']) assert.ok(!PROPER.has(w), w); assert.match(unknown('xqzt'), /absent/);
});
test('la revanche : courte, une fois par jour, rien qui s’accumule', async () => {
  const db = new DatabaseSync(join(DIR, readdirSync(DIR).find(f => /\.(db|sqlite)$/.test(f)))), uid = db.prepare("SELECT id FROM users WHERE name='Kil'").get().id, list = () => db.prepare('SELECT * FROM geo_revanche WHERE user_id=?').all(uid), back = () => db.exec("UPDATE geo_revanche SET due='2020-01-01'; UPDATE geo_revanche_day SET day='2020-01-01'");
  assert.ok(list().length > 0 && list().length <= 20); await B.no(403, 'POST', '/geo/revanche'); await A.no(409, 'POST', '/geo/revanche'); // tout est prévu pour demain
  const s = await A.ok('POST', '/geo/start', { quiz: 'ce20', mode: 'normal' }); await new Promise(r => setTimeout(r, 10050)); await A.ok('POST', '/geo/finish', { key: s.key, misses: Object.fromEntries(s.ids.map(i => [i, 3])) }); assert.equal(list().filter(x => x.item.startsWith('drapeaux:cap:')).length, 3);
  db.prepare("DELETE FROM geo_revanche WHERE user_id=?").run(uid); for (const k of ['fr', 'de', 'it', 'es', 'pt', 'be', 'ch']) db.prepare("INSERT INTO geo_revanche(user_id,item,due,at) VALUES(?,?,'2020-01-01',1)").run(uid, 'drapeaux:cap:' + k);
  assert.equal((await A.ok('GET', '/geo')).revanche, 5); const r = await A.ok('POST', '/geo/revanche'); assert.equal(r.items.length, 5); assert.deepEqual((await A.ok('POST', '/geo/revanche')).items, r.items);
  const f = await A.ok('POST', '/geo/revanche/fin', { right: [...r.items.slice(0, 4), 'drapeaux:cap:us'] }); assert.equal(f.right, 4); assert.deepEqual(f.gain.lines[0], ['Bonnes réponses', 8]); await A.no(409, 'POST', '/geo/revanche/fin', { right: [] }); await A.no(409, 'POST', '/geo/revanche'); assert.equal((await A.ok('GET', '/geo')).revanche, 0);
  const row = k => list().find(x => x.item === k); assert.equal(row(r.items[0]).step, 1); assert.equal(row(r.items[4]).fails, 1); assert.equal(row(r.items[4]).step, 0);
  for (let i = 0; i < 2; i++) { db.prepare('DELETE FROM geo_revanche WHERE user_id=? AND item NOT IN (?,?,?)').run(uid, r.items[4], r.items[0], r.items[1]); back(); await A.ok('POST', '/geo/revanche'); await A.ok('POST', '/geo/revanche/fin', { right: r.items.slice(0, 2) }); } assert.equal(row(r.items[4]), undefined); // trois échecs : on n'insiste pas
  db.exec("UPDATE geo_revanche SET step=3"); for (const k of ['fr', 'de', 'it', 'es']) db.prepare("INSERT OR IGNORE INTO geo_revanche(user_id,item,due,at) VALUES(?,?,'2020-01-01',1)").run(uid, 'drapeaux:flag:' + k); back(); const z = await A.ok('POST', '/geo/revanche'); await A.ok('POST', '/geo/revanche/fin', { right: z.items }); for (const k of z.items.filter(k => k.includes(':cap:'))) assert.equal(row(k), undefined); db.close();
});
test('mot le plus long : tirage, série, dictionnaire', async () => {
  const E = new C('8.8.4.4'); await E.ok('POST', '/login', { name: 'Eve', code: '482913' }); await B.no(403, 'GET', '/long');
  const a = await A.ok('POST', '/long/jour'), e = await E.ok('POST', '/long/jour'); assert.equal(a.letters, e.letters); assert.equal(a.letters.length, 9); assert.equal(a.results.length, 0); assert.equal(a.phase, 'play');
  assert.equal((await A.ok('POST', `/long/solo/${a.id}/word`, { round: 0, word: 'zzz' })).refused, 'Lettres non disponibles'); const [x, y, z] = a.letters; assert.ok((await A.ok('POST', `/long/solo/${a.id}/word`, { round: 0, word: x + y })).refused);
  await E.no(404, 'POST', `/long/solo/${a.id}/word`, { round: 0, word: 'abc' }); const st = await E.ok('POST', `/long/solo/${e.id}/stop`, { round: 0 }); assert.equal(st.phase, 'over'); assert.equal(st.points, 0); assert.equal(st.gain, null);
  const best = plain(st.results[0].best[0]), w = await A.ok('POST', `/long/solo/${a.id}/word`, { round: 0, word: best }); assert.equal(w.ok, best.length); assert.equal((await A.ok('POST', `/long/solo/${a.id}/word`, { round: 0, word: best })).refused, 'Mot déjà proposé'); const f = await A.ok('POST', `/long/solo/${a.id}/stop`, { round: 0 }); assert.equal(f.points, f.max); assert.deepEqual(f.gain.lines.slice(0, 2), [['Tirage', 10], ['Tirage du jour', 30]]); assert.equal(f.board[0].name, 'Kil'); assert.equal((await A.ok('POST', '/long/jour')).phase, 'over');
  let s = await A.ok('POST', '/long/serie', { fresh: true }); for (let i = 0; i < 5; i++) { assert.equal(s.round, i); s = await A.ok('POST', `/long/solo/${s.id}/stop`, { round: i }); if (i < 4) { assert.equal(s.phase, 'recap'); s = await A.ok('POST', `/long/solo/${s.id}/next`, { round: i }); } } assert.equal(s.phase, 'over'); assert.equal(s.results.length, 5);
  const nb = (await A.ok('GET', '/long')).series, s2 = await A.ok('POST', '/long/serie'); assert.equal((await A.ok('GET', '/long')).serie.id, s2.id); await A.ok('DELETE', '/long/serie'); const after = await A.ok('GET', '/long'); assert.equal(after.serie, null); assert.equal(after.series, nb); await A.no(404, 'POST', `/long/solo/${s2.id}/word`, { round: 0, word: 'abc' });
});
test('arène : quatre joueurs, mêmes données, classement, départ en cours', async () => {
  const E = new C('8.8.4.4'), F = new C('8.8.4.5'), G = new C('8.8.4.6'); await E.ok('POST', '/login', { name: 'Eve', code: '482913' }); await join2(F, 'Fay', { modules: ['*games'], groups: [fam] }); await join2(G, 'Gus', { modules: ['*games'], groups: [fam] });
  const all = [A, E, F, G], shut = await Promise.all(all.map(open)), people = (await A.ok('GET', '/arena')).people; assert.equal(people[0].online, true); assert.ok(!people.some(p => p.name === 'Kil')); const r = await A.ok('POST', '/arena/rooms', { people: people.filter(p => ['Eve', 'Fay', 'Gus'].includes(p.name)).map(p => p.id) }), R = `/arena/rooms/${r.id}/`; for (const c of [E, F, G]) await c.ok('POST', R + 'join');
  const go = async (game, choice) => { await A.ok('POST', R + 'choose', { game, choice }); return (await A.ok('POST', R + 'start')).match.id; };
  const w = await go('word', '5'), l0 = Date.now(); await wait(5100); const during = await A.ok('GET', `/arena/match/${w}`); assert.equal(during.mine.word, null); assert.deepEqual(during.board, []); assert.ok((await play(A, w, { word: 'zzzzz' })).reply.refused); for (const c of all) for (const word of ['arbre', 'balle', 'chien', 'corde', 'danse', 'fleur']) await play(c, w, { word }); let o = await A.ok('GET', `/arena/match/${w}`); assert.equal(o.state, 'over'); assert.ok(o.mine.word); assert.ok(o.board.every(p => p.place === 1 || o.mine.done.solved)); assert.ok(o.board.length === 4);
  const g = await go('geo', 'reg'); await wait(5100); const tour = async (c, miss) => { let v = (await c.ok('GET', `/arena/match/${g}`)).mine; for (let i = 0; i < 18; i++) { if (i < miss) { const x = await play(c, g, { i, id: v.target === '53' ? '52' : '53' }); assert.equal(x.reply.hit, false); assert.equal(x.reply.want, null); } const x = await play(c, g, { i, id: v.target }); assert.equal(x.reply.hit, true); v = x.match.mine; } };
  await G.ok('POST', `/arena/match/${g}/leave`); await tour(E, 1); await tour(A, 3); const rest = await A.ok('GET', `/arena/match/${g}`); assert.equal(rest.state, 'play'); assert.equal(rest.board.length, 4); assert.deepEqual((await F.ok('GET', `/arena/match/${g}`)).board, []); await tour(F, 2); o = await A.ok('GET', `/arena/match/${g}`); assert.equal(o.state, 'over'); assert.deepEqual(o.board.map(p => [p.name, p.place, p.beaten]), [['Eve', 1, 3], ['Fay', 2, 2], ['Kil', 3, 1], ['Gus', 4, 0]]); assert.deepEqual(o.gain.lines.slice(0, 2), [['Les régions', 18], ['Adversaires battus', 2]]);
  const n = await go('long', '5'); await wait(5100); const v = (await A.ok('GET', `/arena/match/${n}`)).mine, v2 = (await E.ok('GET', `/arena/match/${n}`)).mine; assert.equal(v.letters, v2.letters); assert.equal(v.results.length, 0); assert.equal((await play(A, n, { round: 0, word: 'zzz' })).reply.refused, 'Lettres non disponibles'); assert.ok((await play(A, n, { round: 2, word: 'abc' })).reply.refused); for (const c of [E, F, G]) await c.ok('POST', `/arena/match/${n}/leave`); o = await A.ok('GET', `/arena/match/${n}`); assert.equal(o.state, 'over'); assert.equal(o.gain, null);
  // Réglages de l'hôte : refusés s'ils n'existent pas, gardés d'un jeu à l'autre, appliqués à la partie.
  const tune = (game, choice, id, value) => A.ok('POST', R + 'choose', { game, choice, set: { id, value } }), begin = async () => (await A.ok('POST', R + 'start')).match.id, stop = m => A.ok('POST', `/arena/match/${m}/stop`);
  await A.no(400, 'POST', R + 'choose', { game: 'long', choice: '5', set: { id: 'n', value: 99 } }); await A.no(400, 'POST', R + 'choose', { game: 'geo', choice: 'ievr', set: { id: 'mode', value: 'expert' } }); await tune('word', '5', 'tries', 4); const wr = await tune('word', '5', 'help', 1); assert.match(wr.brief, /5 lettres, 4 essais, première lettre donnée/);
  const lr = await tune('long', '5', 'n', 3); assert.equal(lr.settings.find(o => o.id === 'n').value, 3); await tune('long', '5', 'time', 30); const gl = await begin(); await wait(5100); const lv = (await A.ok('GET', `/arena/match/${gl}`)).mine; assert.equal(lv.n, 3); assert.equal(lv.span, 30000); await stop(gl);
  assert.equal((await A.ok('POST', R + 'choose', { game: 'word', choice: '5' })).settings.find(o => o.id === 'tries').value, 4); const gw = await begin(); await wait(5100); const ww = (await A.ok('GET', `/arena/match/${gw}`)).mine; assert.equal(ww.tries, 4); assert.equal(Object.keys(ww.hints).join(), '0'); for (const x of ['livre', 'monde', 'table', 'porte']) await play(A, gw, { word: x }); assert.ok((await A.ok('GET', `/arena/match/${gw}`)).done); await stop(gw);
  await tune('geo', 'ce20', 'mode', 'expert'); const gc = await begin(); await wait(5100); assert.equal((await A.ok('GET', `/arena/match/${gc}`)).mine.mode, 'expert'); const sk = await play(A, gc, { i: 0, skip: true }); assert.ok(sk.reply.want && !sk.reply.hit); assert.equal(sk.match.mine.i, 1); await stop(gc);
  const room = (await A.ok('GET', '/arena')).room; assert.equal(room.played, 6); assert.equal(room.seats.length, 4); assert.ok((await A.ok('GET', '/history/geo/0')).list.some(x => x.xp)); for (const c of all) await c.ok('POST', R + 'leave'); shut.forEach(f => f());
});
test('historique : tous les jeux, filtre, XP', async () => {
  const all = (await A.ok('GET', '/history/tous/0')).list, games = new Set(all.map(e => e.game)); for (const g of ['sudoku', 'chess', 'word', 'geo', 'long']) assert.ok(games.has(g), g); assert.ok(all.every((e, i) => !i || all[i - 1].at >= e.at)); assert.ok(all.filter(e => e.xp).length >= 6);
  const c = (await A.ok('GET', '/history/chess/0')).list; assert.ok(c.every(e => e.game === 'chess') && c.length >= 3); const w = (await A.ok('GET', '/history/word/0')).list; assert.ok(w.some(e => e.more.rows?.length)); assert.ok(w[0].more.link.startsWith('arene/partie/')); await A.no(404, 'GET', '/history/arbre/0'); await A.no(400, 'GET', '/history/tous/x'); await B.no(404, 'GET', '/history/chess/0');
  assert.equal((await A.ok('GET', `/history/tous/${all.at(-1).at}`)).list.length, 0);
});
test('suspendre ou supprimer une personne connectée ne coupe pas le serveur', async () => {
  const H = new C('9.9.9.9'), u = await join2(H, 'Zed', { modules: ['*games'], groups: [fam] }), stop = await open(H); await A.ok('PUT', `/admin/users/${u.id}`, { disabled: true }); await wait(200); await H.no(401, 'GET', '/home'); await A.ok('PUT', `/admin/users/${u.id}`, { disabled: false });
  stop(); await A.ok('DELETE', `/admin/users/${u.id}`); await A.ok('GET', '/home');
});
test('solo et suppression de compte', async () => {
  await B.ok('POST', '/sudoku/solo', { level: 'facile' }); await B.ok('DELETE', '/sudoku/solo'); assert.equal((await B.ok('GET', '/sudoku')).solo, null);
  const s = await B.ok('POST', '/sudoku/solo', { level: 'moyen' }); await B.no(400, 'PUT', '/sudoku/solo', { ...s, grid: '1'.repeat(81) }); assert.equal((await B.ok('PUT', '/sudoku/solo', { ...s, grid: s.solution, seconds: 90 })).record, true);
  const go = async (o, level = 'expert') => { const s = await B.ok('POST', '/sudoku/solo', { level }); return (await B.ok('PUT', '/sudoku/solo', { ...s, grid: s.solution, seconds: 90, ...o })).gain; };
  assert.deepEqual((await go({ errors: 3 })).lines, [['Grille expert', 300], ['3 erreurs', -36]]); assert.equal(await go({ hints: 60 }), null); assert.ok((await go({}, 'difficile')).badges.some(b => b.id === 'spur'));
  const bd = (await A.ok('GET', '/progress')).board; assert.ok(['Bob', 'Kil'].every(n => bd.some(o => o.name === n))); assert.ok(bd.every((o, i) => !i || bd[i - 1].week >= o.week), JSON.stringify(bd)); assert.ok(bd.find(o => o.name === 'Kil').me); assert.ok(!(await D.ok('GET', '/progress')).board.some(o => o.name === 'Bob'));
  await A.no(400, 'DELETE', `/admin/users/${(await A.ok('GET', '/state')).me.id}`); await A.ok('DELETE', `/admin/users/${bob.id}`); await B.no(401, 'GET', '/home');
});
test('niveaux : courbe', () => { assert.equal(need(1), 0); assert.equal(need(2), 100); for (let n = 1; n < 120; n++) { assert.equal(levelOf(need(n)), n); assert.equal(levelOf(need(n + 1) - 1), n); assert.equal(progress(need(n)).part, 0); } });

test('le compte est bon : calculs vérifiés, compte du jour, série', async () => {
  const lines = readFileSync(new URL('../server/data/comptes.txt', import.meta.url), 'utf8').trim().split('\n'), sol = v => lines.find(l => l.startsWith(v.tiles.join(' ') + '|' + v.target + '|')).split('|')[2].split(' ');
  let v = await A.ok('POST', '/count/jour', {}); assert.equal(v.phase, 'play'); assert.equal(v.results.length, 0); const go = (s, r = v.round) => A.ok('POST', `/count/solo/${v.id}/try`, { steps: s, round: r }), [a, b] = [...v.tiles].sort((x, y) => x - y);
  for (const bad of [['999+1'], [`${a}-${b}`], [`${a}+${a}`, `${a}+${a}`, `${a}+${a}`], ['a+b'], 'x', Array(6).fill('1+1')]) assert.ok((await go(bad)).refused, JSON.stringify(bad));
  v = await go(sol(v)); assert.equal(v.phase, 'over'); assert.equal(v.points, 10); assert.ok(v.gain); const again = await A.ok('POST', '/count/jour', {}); assert.equal(again.phase, 'over'); assert.ok(!again.gain);
  v = await A.ok('POST', '/count/serie', {}); for (let i = 0; i < 5; i++) { v = await go(sol(v)); assert.equal(v.phase, 'recap'); v = await A.ok('POST', `/count/solo/${v.id}/next`, { round: v.round }); if (i < 4) assert.equal(v.round, i + 1); } assert.equal(v.phase, 'over'); assert.ok(v.gain); assert.equal(v.points, 50); assert.equal(v.max, 50);
  const h = await A.ok('GET', '/count'); assert.equal(h.exact, 6); assert.equal(h.daily.points, 10); await D.no(403, 'GET', '/count');
});
test('mode invité : porte à part, réservée aux jeux, tout s’efface', async () => {
  const P = new C('7.7.7.7', G), Q = new C('7.7.7.8', G), R = new C('7.7.7.9', G); await P.no(403, 'GET', '/state'); assert.equal((await fetch(G + '/')).status, 403); await D.no(403, 'POST', '/guest/mode', {}); await D.no(403, 'GET', '/guest/mode');
  const m = await A.ok('POST', '/guest/mode', {}), code = m.on.code; assert.match(code, /^\d{6}$/); await new C('8').no(404, 'POST', '/guest', { code, name: 'X' }); // jamais par la porte principale
  const page = await fetch(G + '/'); assert.equal(page.status, 200); assert.equal(page.headers.get('strict-transport-security'), null);
  await P.no(403, 'POST', '/guest', { code: code === '111111' ? '222222' : '111111', name: 'Paul' }); await P.ok('POST', '/guest', { code, name: 'Paul' }); await Q.ok('POST', '/guest', { code: code.slice(0, 3) + ' ' + code.slice(3), name: 'Paul' }); await R.ok('POST', '/guest', { code, name: 'Kil' });
  const me = (await P.ok('GET', '/state')).me, two = (await Q.ok('GET', '/state')).me; assert.ok(me.guest); assert.ok(!me.admin); assert.deepEqual(me.groups, []); assert.equal(two.name, 'Paul 2'); assert.equal((await R.ok('GET', '/state')).me.name, 'Kil 2'); assert.ok(!me.modules.includes('birthdays') && !me.modules.includes('tree') && me.modules.includes('count'));
  // Rien d'autre que les jeux
  for (const [k, p, b] of [['POST', '/login', { name: 'Kil', code: 'motdepasse-long' }], ['POST', '/setup', { setup: 'install' }], ['POST', '/link/check', { token: 'x' }], ['POST', '/link/use', { token: 'x' }], ['PUT', '/me', { name: 'z' }], ['GET', '/admin'], ['GET', '/guest/mode'], ['POST', '/guest/mode'], ['DELETE', '/guest/mode'], ['GET', '/birthdays'], ['GET', `/tree/${fam}`], ['GET', '/people/1/photo/1'], ['POST', '/logout'], ['POST', '/admin/invites', {}]]) await P.no(404, k, p, b);
  // Un compte n'existe pas par la porte locale, un invité n'existe pas par la principale
  const AG = new C('1.1.1.1', G); AG.c = A.c; assert.equal((await AG.ok('GET', '/state')).me, null); await AG.no(404, 'GET', '/admin'); await AG.no(401, 'GET', '/home'); const PM = new C('7.7.7.7'); PM.c = P.c; await PM.no(401, 'GET', '/home');
  for (const p of ['/home', '/progress', '/history/tous/0', '/arena', '/sudoku', '/chess', '/word', '/geo', '/long', '/count']) { const r = await P.r('GET', p); assert.ok([200, 404].includes(r.s), p + r.s); assert.ok(!/"(Bob|Dan|Eve)"/.test(JSON.stringify(r.d)), p); }
  // Invité dans un salon de la famille ; lui ne voit que les autres invités
  assert.deepEqual((await P.ok('GET', '/arena')).people.map(p => p.name).sort(), ['Kil 2', 'Paul 2']); const seen = (await A.ok('GET', '/arena')).people.find(p => p.name === 'Paul'); assert.ok(seen.guest);
  assert.ok(!(await A.ok('GET', '/admin')).users.some(u => /Paul/.test(u.name))); await A.no(404, 'PUT', `/admin/users/${me.id}`, { modules: ['tree'] }); await A.no(404, 'POST', `/admin/users/${me.id}/reset`);
  const old = (await A.ok('GET', '/arena')).room; if (old) await A.ok('POST', `/arena/rooms/${old.id}/leave`); await A.ok('POST', '/arena/rooms', { people: [me.id] }); const room = (await A.ok('GET', '/arena')).room.id; await P.ok('POST', `/arena/rooms/${room}/join`); await A.ok('POST', `/arena/rooms/${room}/choose`, { game: 'count', choice: '5' });
  const shut = [await open(A), await open(P)]; const s = await A.ok('POST', `/arena/rooms/${room}/start`), id = s.match?.id ?? s.match ?? s.id; await new Promise(r => setTimeout(r, 5200)); const pa = await A.ok('GET', `/arena/match/${id}`), pb = await P.ok('GET', `/arena/match/${id}`); assert.deepEqual(pa.mine.tiles, pb.mine.tiles); assert.equal(pa.mine.results.length, 0);
  const t = [...pb.mine.tiles].sort((x, y) => y - x); await P.ok('POST', `/arena/match/${id}/play`, { steps: [`${t[0]}+${t[1]}`], round: 0 }); assert.equal((await P.ok('GET', `/arena/match/${id}`)).mine.mine, t[0] + t[1]); assert.ok(!JSON.stringify(await A.ok('GET', `/arena/match/${id}`)).includes(`"value":"`));
  const db = new DatabaseSync(join(DIR, readdirSync(DIR).find(f => /\.(db|sqlite)$/.test(f)))); await Q.ok('DELETE', '/guest'); await Q.no(401, 'GET', '/home'); await A.ok('DELETE', `/guest/people/${(await A.ok('GET', '/guest/mode')).guests.find(g => g.name === 'Kil 2').id}`); await R.no(401, 'GET', '/home');
  await A.ok('DELETE', '/guest/mode'); await P.no(403, 'GET', '/home'); assert.equal(db.prepare('SELECT count(*) n FROM users WHERE guest>0').get().n, 0); assert.equal(db.prepare("SELECT count(*) n FROM users WHERE name LIKE 'Paul%'").get().n, 0);
  assert.equal(db.prepare('SELECT count(*) n FROM users u JOIN arena_players p ON p.user_id=u.id WHERE u.guest=-1 AND u.disabled=1 AND p.match=?').get(id).n, 1); // la partie de la famille garde une place « Invité »
  // Passé l'heure, la porte se ferme même si personne ne l'éteint
  const again = await A.ok('POST', '/guest/mode', {}); assert.equal(again.guests.length, 0); await P.ok('POST', '/guest', { code: again.on.code, name: 'Léa' }); db.prepare('UPDATE guest_mode SET until=1').run(); await P.no(403, 'GET', '/home'); await P.no(403, 'POST', '/guest', { code: again.on.code, name: 'Léa' }); await A.ok('DELETE', '/guest/mode'); db.close(); shut.forEach(f => f());
});
test('ciel : positions comparées à des éphémérides de référence, lieu par personne', async () => {
  const A2 = await import('../public/shared/astro.js'), M = { Sun: 'soleil', Moon: 'lune', Mercury: 'mercure', Venus: 'venus', Mars: 'mars', Jupiter: 'jupiter', Saturn: 'saturne', Uranus: 'uranus', Neptune: 'neptune', M31: { ra: 10.685, de: 41.269 } };
  for (const r of JSON.parse(readFileSync(new URL('./ciel-reference.json', import.meta.url)))) for (const k in r.r) { const s = A2.look(M[k], r.t, { lat: r.la, lon: r.lo }); assert.ok(A2.gap({ ra: s.az, de: s.alt }, { ra: r.r[k][1], de: r.r[k][0] }) < .1, k + r.t); }
  const g = A2.night(Date.UTC(2027, 0, 1, 11), { lat: 47.22, lon: -1.55 }); assert.ok(Math.abs(g.dark - Date.UTC(2027, 0, 1, 18, 18)) < 12e4); assert.ok(A2.events(Date.UTC(2027, 0, 1), { lat: 47.22, lon: -1.55 }).some(e => e.kind === 'soleil' && new Date(e.t).toISOString().startsWith('2027-08-02')));
  assert.equal((await A.ok('GET', '/sky')).place, null); assert.deepEqual((await A.ok('PUT', '/sky', { name: 'Ici', lat: 47.2184, lon: -1.5536 })).place, { name: 'Ici', lat: 47.22, lon: -1.55 }); await A.no(400, 'PUT', '/sky', { name: 'x', lat: 'a', lon: 0 }); await D.no(403, 'GET', '/sky');
  const c = JSON.parse(readFileSync(new URL('../public/sky/ciel.json', import.meta.url))); const has = f => { try { return readFileSync(new URL('../public/sky/' + f + '.webp', import.meta.url)).length > 300; } catch { return false; } }; for (const o of c.objets) { if (o.v) assert.ok(has('vues/' + o.v), o.id); if (o.p) assert.ok(o.p.length === 2 && has('photos/' + o.id.toLowerCase().replaceAll(' ', '-')), o.id); }
  assert.ok(c.objets.length > 140 && c.objets.every(o => o.x && [0, 1, 2].includes(o.f) && o.ra >= 0 && Math.abs(o.de) <= 90));
});
test('échecs : rien ne masque les coups possibles, et le style de chaque jeu reste chez lui', () => {
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  for (const c of ['lt', 'dk', 'to', 'take', 'hint', 'last', 'wrong']) assert.ok(!new RegExp(`(^|[},\\n])\\.${c}[{,:]`).test(css), c); // ces noms ne servent qu'aux cases de l'échiquier
});
