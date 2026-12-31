import test from 'node:test'; import assert from 'node:assert/strict';
import { spawn } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { Chess } from '../public/vendor/chess.js';
import { need, levelOf, progress } from '../public/shared/levels.js';
import { marks, plain } from '../public/shared/word.js';
import { generate, rate, countSolutions, LEVELS } from '../public/shared/sudoku.js';
const PORT = 8123, U = `http://127.0.0.1:${PORT}`; let srv;
class C { constructor(ip) { this.ip = ip; } async r(m, p, b, h = {}) { const r = await fetch(U + '/api' + p, { method: m, headers: { 'X-Tribu': '1', 'X-Forwarded-For': this.ip, Cookie: this.c || '', ...h }, body: b && JSON.stringify(b) }); const c = r.headers.get('set-cookie'); if (c) this.c = c.split(';')[0]; return { s: r.status, d: await r.json() }; }
  async ok(...a) { const r = await this.r(...a); assert.equal(r.s, 200, JSON.stringify([a, r.d])); return r.d; } async no(s, ...a) { const r = await this.r(...a); assert.equal(r.s, s, JSON.stringify([a, r.d])); return r.d; } }
test.before(async () => { srv = spawn('node', ['server/index.js'], { env: { ...process.env, DATA_DIR: mkdtempSync(join(tmpdir(), 'tribu-')), PORT, SETUP_CODE: 'install' }, stdio: ['ignore', 'pipe', 'inherit'] }); for await (const l of srv.stdout) if (String(l).includes('écoute')) break; });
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
  const seul = await add(A, { first: 'Seul' }), frere = await add(A, { first: 'Frere', relation: { type: 'sibling', to: seul } }), t2 = await A.ok('GET', `/tree/${fam}`); assert.ok(t2.persons.some(x => x.first === 'Parent inconnu')); assert.equal(t2.parents.filter(x => [seul, frere].includes(x.child)).length, 2); assert.equal(t.parents.filter(x => x.child === s).length, 2); assert.equal(t.couples.length, 1); assert.equal((await A.ok('GET', '/birthdays')).length, 2);
  await B.ok('POST', `/tree/persons/${m}/notes`, { text: 'Né à Nantes' }); const n = (await A.ok('GET', `/tree/persons/${m}/notes`))[0]; assert.equal(n.name, 'Bob'); await A.no(403, 'PUT', '/tree/notes/' + n.id, { text: 'x' });
  await A.no(409, 'DELETE', '/birthdays/' + m); await A.ok('POST', '/tree/unlink', { type: 'parent', a: m, b: pa }); await A.ok('DELETE', '/tree/persons/' + pa); assert.equal((await A.ok('GET', `/tree/${fam}`)).couples.length, 0);
});
test('battle : même grille, pénalité, premier gagnant', async () => {
  await B.no(404, 'POST', '/sudoku/battles', { opponent: dan.id, level: 'facile' });
  const b = await A.ok('POST', '/sudoku/battles', { opponent: bob.id, level: 'facile' }), P = `/sudoku/battles/${b.id}`;
  await A.no(409, 'POST', P + '/accept'); await D.no(404, 'GET', P); const s = await B.ok('POST', P + '/accept'); assert.equal(s.puzzle, null); await A.no(409, 'POST', P + '/move', { cell: 0, value: 1 });
  await new Promise(r => setTimeout(r, 5100)); const a = await A.ok('GET', P), c = await B.ok('GET', P); assert.equal(a.puzzle, c.puzzle); assert.equal(a.solution, null);
  const { solve } = await import('../public/shared/sudoku.js'), sol = solve(a.puzzle), holes = [...a.puzzle].flatMap((x, i) => x === '0' ? [i] : []);
  const w = await B.ok('POST', P + '/move', { cell: holes[0], value: sol[holes[0]] % 9 + 1 }); assert.equal(w.result, 'wrong'); assert.ok(w.blockedUntil - w.now > 9000); assert.equal((await B.ok('POST', P + '/move', { cell: holes[0], value: sol[holes[0]] })).result, 'ignored');
  let r; for (const i of holes) r = await A.ok('POST', P + '/move', { cell: i, value: sol[i] }); assert.equal(r.won, true); assert.equal((await B.ok('GET', P)).won, false);
  assert.deepEqual(r.gain.lines, [['Battle facile, 100 % remplie', 50], ['Victoire', 15], ['Première partie du jour', 20]]); assert.deepEqual(r.gain.badges.map(x => x.id), ['b1', 'bpur']); assert.equal(r.gain.xp, 85 + 75); assert.equal((await A.ok('GET', P)).gain.id, r.gain.id); assert.equal((await B.ok('GET', P)).gain, null); assert.equal((await A.ok('GET', '/home')).xp.xp, 160); assert.deepEqual((await A.ok('GET', '/home')).sudoku.score, { won: 1, lost: 0 });
});
test('tous les jeux : accès sans les services de la famille', async () => {
  const E = new C('8.8.8.8'), e = await join2(E, 'Eve', { modules: ['*games'], groups: [fam] }); assert.deepEqual(e.modules, ['sudoku', 'chess', 'word', 'geo', 'long']); await E.no(403, 'GET', '/birthdays'); await E.no(403, 'GET', `/tree/${fam}`); assert.deepEqual(Object.keys(await E.ok('GET', '/home')), ['sudoku', 'chess', 'word', 'geo', 'long', 'xp']); assert.ok((await E.ok('GET', '/sudoku')).opponents.some(o => o.name === 'Bob'));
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
  await A.no(409, 'POST', '/geo/finish', { key: s.key, misses: {} }); assert.equal((await A.ok('POST', '/geo/start', { quiz: 'dep', mode: 'facile' })).ids.length, 101);
});
test('mot le plus long : tirage, série, battle, dictionnaire', async () => {
  const E = new C('8.8.4.4'); await E.ok('POST', '/login', { name: 'Eve', code: '482913' }); await B.no(403, 'GET', '/long');
  const a = await A.ok('POST', '/long/jour'), e = await E.ok('POST', '/long/jour'); assert.equal(a.letters, e.letters); assert.equal(a.letters.length, 9); assert.equal(a.results.length, 0); assert.equal(a.phase, 'play');
  assert.equal((await A.ok('POST', `/long/solo/${a.id}/word`, { round: 0, word: 'zzz' })).refused, 'Lettres non disponibles'); const [x, y, z] = a.letters; assert.ok((await A.ok('POST', `/long/solo/${a.id}/word`, { round: 0, word: x + y })).refused);
  await E.no(404, 'POST', `/long/solo/${a.id}/word`, { round: 0, word: 'abc' }); const st = await E.ok('POST', `/long/solo/${e.id}/stop`, { round: 0 }); assert.equal(st.phase, 'over'); assert.equal(st.points, 0); assert.equal(st.gain, null);
  const best = plain(st.results[0].best[0]), w = await A.ok('POST', `/long/solo/${a.id}/word`, { round: 0, word: best }); assert.equal(w.ok, best.length); assert.equal((await A.ok('POST', `/long/solo/${a.id}/word`, { round: 0, word: best })).refused, 'Mot déjà proposé'); const f = await A.ok('POST', `/long/solo/${a.id}/stop`, { round: 0 }); assert.equal(f.points, f.max); assert.deepEqual(f.gain.lines.slice(0, 2), [['Tirage', 10], ['Tirage du jour', 30]]); assert.equal(f.board[0].name, 'Kil'); assert.equal((await A.ok('POST', '/long/jour')).phase, 'over');
  let s = await A.ok('POST', '/long/serie', { fresh: true }); for (let i = 0; i < 5; i++) { assert.equal(s.round, i); s = await A.ok('POST', `/long/solo/${s.id}/stop`, { round: i }); if (i < 4) { assert.equal(s.phase, 'recap'); s = await A.ok('POST', `/long/solo/${s.id}/next`, { round: i }); } } assert.equal(s.phase, 'over'); assert.equal(s.results.length, 5);
  const nb = (await A.ok('GET', '/long')).series, s2 = await A.ok('POST', '/long/serie'); assert.equal((await A.ok('GET', '/long')).serie.id, s2.id); await A.ok('DELETE', '/long/serie'); const after = await A.ok('GET', '/long'); assert.equal(after.serie, null); assert.equal(after.series, nb); await A.no(404, 'POST', `/long/solo/${s2.id}/word`, { round: 0, word: 'abc' });
  const eve = (await A.ok('GET', '/long')).opponents.find(o => o.name === 'Eve'), d = await A.ok('POST', '/long/duels', { opponent: eve.id }), P = '/long/duels/' + d.id; await A.no(409, 'POST', P + '/accept'); await B.no(403, 'GET', P); const c = await E.ok('POST', P + '/accept'); assert.equal(c.phase, 'count'); assert.equal(c.letters, undefined);
  await new Promise(r => setTimeout(r, 5100)); const v1 = await A.ok('GET', P), v2 = await E.ok('GET', P); assert.equal(v1.letters, v2.letters); assert.equal(v1.results.length, 0); assert.ok((await A.ok('POST', P + '/word', { round: 2, word: 'abc' })).refused); const o = await E.ok('POST', P + '/forfeit'); assert.equal(o.phase, 'over'); assert.equal((await A.ok('GET', P)).won, true); await D.no(403, 'GET', P);
});
test('historique : tous les jeux, filtre, XP', async () => {
  const all = (await A.ok('GET', '/history/tous/0')).list, games = new Set(all.map(e => e.game)); for (const g of ['sudoku', 'chess', 'word', 'geo', 'long']) assert.ok(games.has(g), g); assert.ok(all.every((e, i) => !i || all[i - 1].at >= e.at)); assert.ok(all.filter(e => e.xp).length >= 6);
  const c = (await A.ok('GET', '/history/chess/0')).list; assert.ok(c.every(e => e.game === 'chess') && c.length >= 3); const w = (await A.ok('GET', '/history/word/0')).list; assert.ok(w[0].more.rows.length); await A.no(404, 'GET', '/history/arbre/0'); await A.no(400, 'GET', '/history/tous/x'); await B.no(404, 'GET', '/history/chess/0');
  assert.equal((await A.ok('GET', `/history/tous/${all.at(-1).at}`)).list.length, 0);
});
test('solo et suppression de compte', async () => {
  await B.ok('POST', '/sudoku/solo', { level: 'facile' }); await B.ok('DELETE', '/sudoku/solo'); assert.equal((await B.ok('GET', '/sudoku')).solo, null);
  const s = await B.ok('POST', '/sudoku/solo', { level: 'moyen' }); await B.no(400, 'PUT', '/sudoku/solo', { ...s, grid: '1'.repeat(81) }); assert.equal((await B.ok('PUT', '/sudoku/solo', { ...s, grid: s.solution, seconds: 90 })).record, true);
  const go = async (o, level = 'expert') => { const s = await B.ok('POST', '/sudoku/solo', { level }); return (await B.ok('PUT', '/sudoku/solo', { ...s, grid: s.solution, seconds: 90, ...o })).gain; };
  assert.deepEqual((await go({ errors: 3 })).lines, [['Grille expert', 300], ['3 erreurs', -36]]); assert.equal(await go({ hints: 60 }), null); assert.ok((await go({}, 'difficile')).badges.some(b => b.id === 'spur'));
  const bd = (await A.ok('GET', '/progress')).board; assert.deepEqual(bd.map(o => o.name).sort(), ['Bob', 'Kil']); assert.ok(bd[0].week >= bd[1].week, JSON.stringify(bd)); assert.ok(bd.find(o => o.name === 'Kil').me); assert.ok(!(await D.ok('GET', '/progress')).board.some(o => o.name === 'Bob'));
  await A.no(400, 'DELETE', `/admin/users/${(await A.ok('GET', '/state')).me.id}`); await A.ok('DELETE', `/admin/users/${bob.id}`); await B.no(401, 'GET', '/home');
});
test('niveaux : courbe', () => { assert.equal(need(1), 0); assert.equal(need(2), 100); for (let n = 1; n < 120; n++) { assert.equal(levelOf(need(n)), n); assert.equal(levelOf(need(n + 1) - 1), n); assert.equal(progress(need(n)).part, 0); } });
