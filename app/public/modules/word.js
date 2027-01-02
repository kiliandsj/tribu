import { h, api, icon, ibtn, act, clock, toast, plural, fold, confirmSheet } from '../ui.js';
import { fullscreen } from '../play.js';
import { gainCard, gameLevel } from './progress.js';
import { recent } from './history.js';
import { shopArt } from '../scene.js';
import { LENGTHS, TRIES, HINTS, plain } from '../shared/word.js';

const SELF = { name: 'Motus', titles: ['Lettre', 'Syllabe', 'Mot', 'Phrase', 'Page', 'Roman'] };
const SAYS = { 2: 'bien placée', 1: 'mal placée', 0: 'absente' }, ROWS = ['azertyuiop', 'qsdfghjklm', 'wxcvbn'];
const pattern = rows => h('span.pat', { 'aria-hidden': 'true' }, rows.map(r => h('span', [...r].map(m => h('i', { class: 'p' + m })))));
const ranks = list => h('ol.ranks', list.map((r, i) => h('li', { class: r.me ? 'me' : '' }, h('b', r.solved ? i + 1 : '–'), h('span.grow', r.me ? 'Toi' : r.name, h('small', r.solved ? [plural(r.tries, 'essai'), r.hints && plural(r.hints, 'indice'), clock(r.seconds)].filter(Boolean).join(', ') : 'Pas trouvé')), r.rows?.length > 0 && pattern(r.rows))));

// Grille et clavier, communs au jeu seul et à l'Arène. onEnter renvoie un refus en clair, ou rien.
function wordBoard(onEnter, extra) {
  let g, cur = [], at = 0, busy = false; /* cur : une lettre ou un vide par case ; at : case où s'écrit la prochaine lettre */ const keys = {}, help = h('p.help', { role: 'status' }), grid = h('div.wgrid', { role: 'group', 'aria-label': 'Tes essais' }), key = c => keys[c] = h('button.wk', { onclick: () => type(c), 'aria-label': c.toUpperCase() }, c.toUpperCase());
  const pad = h('div.wpad', extra, h('div.wkeys', h('div', [...ROWS[0]].map(key)), h('div', [...ROWS[1]].map(key)), h('div', h('button.wk.big', { onclick: () => back(), 'aria-label': 'Effacer' }, icon('erase')), [...ROWS[2]].map(key), h('button.wk.big.ok', { onclick: () => enter(), 'aria-label': 'Valider' }, icon('check')))));
  const say = t => { help.textContent = t; const r = grid.children[g.rows.length]; r?.classList.remove('shake'); void r?.offsetWidth; r?.classList.add('shake'); };
  function draw(flip = -1) {
    grid.style.setProperty('--n', g.len); grid.replaceChildren(...Array.from({ length: g.tries || TRIES }, (_, r) => { const row = g.rows[r], now = !g.done && r === g.rows.length; return h('div.wrow', { class: (now ? 'now' : '') + (r === flip ? ' flip' : '') }, Array.from({ length: g.len }, (_, i) => { const c = row ? row.w[i] : now ? cur[i] || '' : '', ghost = now && !c && g.hints[i]; return h(now ? 'button.wc' : 'div.wc', { class: row ? 'm' + row.m[i] : [ghost ? 'ghost' : c && 'on', now && i === at && 'at'].filter(Boolean).join(' '), css: { '--d': i * 130 + 'ms' }, onclick: now ? () => touch(i) : null, 'aria-label': row ? `${c.toUpperCase()}, ${SAYS[row.m[i]]}` : now ? c ? `Case ${i + 1}, ${c.toUpperCase()}, toucher pour effacer` : `Case ${i + 1}, vide` : null }, h('span', (c || ghost || '').toUpperCase())); })); }));
    const best = {}; for (const { w, m } of g.rows) [...w].forEach((c, i) => { best[c] = Math.max(best[c] ?? 0, +m[i]); }); const paint = () => { for (const c in keys) keys[c].className = 'wk' + (c in best ? ' m' + best[c] : ''); }; if (flip >= 0) setTimeout(paint, g.len * 130 + 200); else paint();
  }
  // Toucher une case la vide et y place le curseur ; la lettre suivante s'y écrit, puis le curseur va à la prochaine case vide.
  const free = from => { for (let k = 0; k < g.len; k++) { const i = (from + k) % g.len; if (!cur[i]) return i; } return g.len; }, edit = f => { if (busy || g.done) return; f(); help.textContent = ''; draw(); };
  const touch = i => edit(() => { cur[i] = ''; at = i; }), type = c => edit(() => { if (at < g.len) { cur[at] = c; at = free(at); } }), back = () => edit(() => { let i = Math.min(at, g.len) - 1; while (i >= 0 && !cur[i]) i--; if (i < 0) i = cur.findLastIndex(Boolean); if (i >= 0) { cur[i] = ''; at = i; } });
  async function enter() { if (busy || g.done) return; const word = cur.join(''); if (word.length < g.len) { say(`Il faut ${g.len} lettres.`); return; } busy = true; try { const no = await onEnter(word); if (no) say(no + ', cet essai ne compte pas.'); } catch (e) { toast(e.message, { bad: true }); } finally { busy = false; } }
  return { help, pad, grid, clear: () => { cur = []; at = 0; }, set(n, flip) { g = n; draw(flip ? g.rows.length - 1 : -1); },
    key(e) { if (!g || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog')) return; if (e.key === 'Enter') { if (e.target.closest?.('button,a') && !e.target.classList.contains('wk')) return; e.preventDefault(); enter(); } else if (e.key === 'Backspace') back(); else if (/^Arrow(Left|Right)$/.test(e.key) && !g.done) { e.preventDefault(); at = Math.max(0, Math.min(g.len - 1, at + (e.key === 'ArrowLeft' ? -1 : 1))); draw(); } else { const c = plain(e.key); if (/^[a-z]$/.test(c)) type(c); } } };
}
const answer = (w, b, ok) => h('div.say', { class: ok ? 'ok' : '', role: 'status' }, h('b', b), h('span.answer', w), h('a.src', { href: 'https://fr.wiktionary.org/wiki/' + encodeURIComponent(w), target: '_blank', rel: 'noopener' }, 'Voir la définition'));

async function play(host, ctx, slot) {
  const fs = fullscreen(ctx), time = h('span.time', '00:00'), side = h('div.side'), post = (a, d = {}) => api('POST', `/word/${slot}/${a}`, { key: g?.key, ...d });
  let g, dead = false, t0 = 0; const quit = () => ctx.go('mots'), title = h('b', slot === 'jour' ? 'Mot du jour' : 'Motus');
  const hintB = h('button.btn', { onclick: act(async () => { apply(await post('hint')); wb.help.textContent = 'Une lettre est placée en gris dans ta ligne. Tape le mot entier.'; }) }), give = h('button.btn', { onclick: () => confirmSheet('Voir la réponse ?', slot === 'jour' ? 'La partie sera perdue, et tu devras attendre demain pour un nouveau mot du jour.' : 'La partie sera perdue.', 'Voir la réponse', async () => apply(await post('giveup'), 1)) }, 'Voir la réponse');
  const wb = wordBoard(async word => { const r = await post('guess', { word }); if (dead) return; if (r.refused) return r.refused; wb.clear(); apply(r, 0, true); }, h('div.row', hintB, give));
  function apply(n, quick, flip) { g = n; wb.set(n, flip); const left = HINTS - Object.keys(g.hints).length; hintB.replaceChildren(icon('bulb'), left ? `Indice (${left})` : 'Plus d’indice'); hintB.disabled = !left; if (g.done) setTimeout(() => !dead && over(), quick || !flip ? 0 : g.len * 130 + 500); }
  function over() {
    const d = g.done; time.textContent = clock(d.seconds);
    side.replaceChildren(answer(g.word, d.solved ? d.tries === 1 ? 'Du premier coup !' : `Trouvé en ${d.tries} essais` : 'Le mot était', d.solved),
      h('div.cbtns', gainCard(SELF, g.gain) || '', h('div.row', h('button.btn', { onclick: quit }, 'Retour'), h('button.btn.main', { onclick: act(async () => { if (slot === 'jour') { await api('POST', '/word/new', { len: ctx.store.get('word') || 0 }); ctx.go('mots/libre'); } else start(await api('POST', '/word/new', { len: ctx.store.get('word') || 0 })); }) }, slot === 'jour' ? 'Continuer à jouer' : 'Mot suivant')), g.board?.length > 1 && [h('h3', 'Classement du jour'), fold(ranks(g.board))]));
  }
  function start(n) { wb.clear(); wb.help.textContent = ''; t0 = Date.now() - n.elapsed; side.replaceChildren(wb.help, wb.pad); apply(n); }
  const tick = setInterval(() => { if (g && !g.done) time.textContent = clock((Date.now() - t0) / 1000); }, 500), stop = () => { dead = true; clearInterval(tick); document.removeEventListener('keydown', wb.key); fs.off(); };
  try { const n = await post('open'); host.append(h('main.game.wordgame', h('header.gamebar', ibtn('back', 'Retour à Motus', quit), h('div.gt', title), time, ...fs.button), h('div.stage', wb.grid), side)); start(n); document.addEventListener('keydown', wb.key); } catch (e) { stop(); document.body.classList.remove('immersive', 'day', 'dark'); if (e.status === 404) { ctx.go('mots'); return; } throw e; }
  return stop;
}
// ---- Dans l'Arène ----
const arena = {
  say: 'Même mot pour tous, le moins d’essais gagne', recapName: 'Les essais de chacun', recap: (m, v) => h('div.card.stack', answer(m.word, 'Le mot était'), v.sheet && h('div.tries', v.sheet.map(p => h('div', h('b', p.me ? 'Toi' : p.name), h('div.wg', p.cells.map(({ w, m }) => h('span', [...w].map((c, i) => h('i', { class: 'm' + m[i] }, c))))), !p.cells.length && h('small', 'Aucun essai'))))),
  open({ send }) {
    let rows = -1; const wb = wordBoard(async word => { const r = await send({ word }); return r.refused; }), side = h('div.side', wb.help, wb.pad);
    return { cls: 'wordgame', nodes: [h('div.stage', wb.grid), side], side, pause: 1500, key: wb.key, update(n) { if (n.rows.length === rows && !n.done) return; const flip = rows >= 0 && n.rows.length > rows; if (n.rows.length !== rows) wb.clear(); if (n.rows.length === rows && n.done) { return; } rows = n.rows.length; wb.set(n, flip); } };
  },
};

async function lobby(host, ctx) {
  const d = await api('GET', '/word'), t = d.daily, top = Math.max(1, ...d.spread), box = h('div.chips.wrap'); let len = ctx.store.get('word') || 0;
  const chips = () => box.replaceChildren(...[0, ...LENGTHS].map(n => h('button.chip', { 'aria-pressed': String(n === len), onclick: () => { len = n; ctx.store.set('word', n); chips(); } }, n ? `${n} lettres` : 'Au hasard'))); chips();
  const fresh = async () => { await api('POST', '/word/new', { len }); ctx.go('mots/libre'); };
  host.append(ctx.page('Motus', { back: ctx.gamesOnly() ? '' : 'jeux', aside: [gameLevel(SELF, d.xp, true), d.board?.length > 1 && [h('h2.sec', 'Classement du jour'), fold(ranks(d.board))],
    d.played > 0 && [h('h2.sec', 'Tes résultats'), h('div.figures.three', [[d.found, d.found > 1 ? 'mots trouvés' : 'mot trouvé'], [Math.round(d.found / d.played * 100) + ' %', 'de réussite'], [d.days, d.days > 1 ? 'jours de suite' : 'jour de suite']].map(([n, l]) => h('div', h('b', n), h('small', l)))),
      h('details.quiet', h('summary', 'En combien d’essais', icon('down')), h('section.card.spread', { 'aria-label': 'Nombre de mots trouvés par nombre d’essais' }, d.spread.map((n, i) => h('div', h('span', plural(i + 1, 'essai')), h('i', { css: { width: n / top * 100 + '%' } }), h('b', n)))))],
    recent('word'), h('p.muted', 'Mots tirés de Lexique 3, base ouverte du français.')] },
    h('a.today2', { href: '#/mots/jour' }, h('span.qtile', t?.solved ? icon('check') : '?'), h('span.grow', h('small', new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })), h('b', 'Mot du jour'), h('span', t ? t.solved ? `Trouvé en ${plural(t.tries, 'essai')}` : 'Pas trouvé, à demain' : `${d.len} lettres, le même pour tous`)), h('span.btn.inv', t ? 'Revoir' : d.started ? 'Continuer' : 'Jouer')),
    h('h2.sec', 'À volonté'), h('section.card', d.free && h('button.btn.wide', { onclick: () => ctx.go('mots/libre') }, `Reprendre le mot de ${d.free.len} lettres, ${plural(d.free.tries, 'essai')}`), box, h('button.btn.main.wide', { onclick: act(async () => d.free ? confirmSheet('Commencer un nouveau mot ?', 'Ton mot en cours sera abandonné.', 'Nouveau mot', fresh) : fresh()) }, icon('play'), d.free ? 'Nouveau mot' : 'Jouer')),
    h('details.quiet.how', { open: !d.played }, h('summary', 'Comment jouer', icon('down')), h('section.card.legend', h('p', `Trouve le mot en ${TRIES} essais. Les accents ne comptent pas. Touche une lettre de ta ligne pour la remplacer.`), [['m2', 'E', 'Bien placée'], ['m1', 'T', 'Dans le mot, mais ailleurs'], ['m0', 'S', 'Absente du mot']].map(([c, l, x]) => h('div.row', h('div.wc', { class: c }, h('span', l)), x))))));
}
export default {
  ...SELF, id: 'word', path: 'mots', icon: 'note', color: 'teal',
  arena,
  render: (host, [a], ctx) => a === 'jour' || a === 'libre' ? play(host, ctx, a) : lobby(host, ctx),
  place(d) { const t = d?.daily; return { art: shopArt(!!t?.solved), state: t ? null : 'daily', text: t ? t.solved ? `Mot du jour trouvé en ${plural(t.tries, 'essai')}` : 'Mots à volonté' : `le mot du jour a ${d?.len || 5} lettres`, more: d?.days > 1 ? `${d.days} jours de suite` : null, action: t ? d.free ? ['Reprendre', 'mots/libre'] : ['Jouer', 'mots'] : [d?.started ? 'Continuer' : 'Trouver', 'mots/jour'] }; },
};
