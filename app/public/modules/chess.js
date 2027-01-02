import { h, api, icon, ibtn, act, sheet, clock, toast, oops, select, field, plural, fold } from '../ui.js';
import { fullscreen } from '../play.js';
import { gainCard, gameLevel } from './progress.js';
import { recent } from './history.js';
import { rookArt } from '../scene.js';
import { Chess } from '../vendor/chess.js';

const LEVELS = [['adapte', 'À ma cote'], ['debutant', 'Débutant'], ['facile', 'Facile'], ['moyen', 'Moyen'], ['difficile', 'Difficile'], ['expert', 'Expert']];
const THEMES = { mateIn1: 'Mat en 1', mateIn2: 'Mat en 2', mateIn3: 'Mat en 3', mateIn4: 'Mat en 4', mateIn5: 'Mat en 5', fork: 'Fourchette', pin: 'Clouage', skewer: 'Enfilade', discoveredAttack: 'Attaque à la découverte', doubleCheck: 'Échec double', hangingPiece: 'Pièce non protégée', trappedPiece: 'Pièce enfermée', sacrifice: 'Sacrifice', deflection: 'Déviation', attraction: 'Attraction', defensiveMove: 'Coup défensif', quietMove: 'Coup tranquille', zugzwang: 'Zugzwang', promotion: 'Promotion', backRankMate: 'Mat du couloir', smotheredMate: 'Mat à l’étouffée', endgame: 'Finale', pawnEndgame: 'Finale de pions', rookEndgame: 'Finale de tours', opening: 'Ouverture', middlegame: 'Milieu de partie' };
const NAMES = { p: 'pion', n: 'cavalier', b: 'fou', r: 'tour', q: 'dame', k: 'roi' }, FILES = 'abcdefgh';
const level = r => r < 1000 ? 'débutant' : r < 1300 ? 'facile' : r < 1600 ? 'moyen' : r < 1800 ? 'difficile' : 'expert';
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---- Échiquier : toucher ou glisser, coups possibles affichés, pièces animées ----
function chessboard(onMove, onPick) {
  const s = { g: null, side: 'w', sel: null, last: [], hint: null, lock: true, bad: null, why: null }, els = new Map();
  const xy = q => { const f = FILES.indexOf(q[0]), r = +q[1] - 1; return s.side === 'w' ? [f, 7 - r] : [7 - f, r]; }, sqAt = (x, y) => s.side === 'w' ? FILES[x] + (8 - y) : FILES[7 - x] + (y + 1);
  const cells = Array.from({ length: 64 }, (_, i) => h('button.sq', { class: (i % 8 + (i >> 3)) % 2 ? 'dk' : 'lt', onclick: e => { if (e.detail === 0) tap(sqAt(i % 8, i >> 3)); } })), men = h('div.men'), el = h('div.chess', { role: 'group', 'aria-label': 'Échiquier' }, h('div.sqs', cells), men);
  const put = (e, q) => { const [x, y] = xy(q); e.style.transform = `translate(${x * 100}%,${y * 100}%)`; };
  // Une pièce sans coup possible : clouée, incapable de parer l'échec, ou simplement bloquée.
  function stuck(q) {
    if (!q || targets(q).length) return null; const p = s.g.get(q), n = NAMES[p.type], foe = p.color === 'w' ? 'b' : 'w', king = s.g.board().flat().find(c => c && c.type === 'k' && c.color === p.color)?.square, la = p.type === 'r' || p.type === 'q' ? 'Cette' : 'Ce', e = la === 'Cette' ? 'e' : '';
    if (s.g.inCheck()) return { from: s.g.attackers(king, foe), title: 'Ton roi est en échec', text: `${la} ${n} ne peut pas le protéger. Joue une pièce qui pare l’échec.` };
    if (p.type !== 'k') { const c = new Chess(s.g.fen()); c.remove(q); const by = c.attackers(king, foe); if (by.length) return { from: by, title: `${la} ${n} est cloué${e}`, text: `En bougeant, ${e ? 'elle' : 'il'} laisserait ton roi en prise.` }; }
    return { from: [], title: `${la} ${n} est bloqué${e}`, text: p.type === 'k' ? 'Toutes ses cases sont occupées ou attaquées.' : 'Aucune case n’est libre pour son déplacement.' };
  }
  const targets = q => s.g.moves({ square: q, verbose: true });
  function draw(jump) {
    const now = new Map(); for (const row of s.g.board()) for (const c of row) if (c) now.set(c.square, c.color + c.type);
    if (jump) { els.forEach(e => e.remove()); els.clear(); }
    // Une pièce qui a bougé garde son élément : c'est ce qui l'anime.
    const old = new Map(els), free = []; els.clear();
    for (const [q, e] of old) if (now.get(q) === e.dataset.k) els.set(q, e); else free.push(e);
    for (const [q, k] of now) if (!els.has(q)) { let i = free.findIndex(e => e.dataset.k === k); if (i < 0) i = free.findIndex(e => e.dataset.k[0] === k[0] && e.dataset.k[1] === 'p' && 'qrbn'.includes(k[1]) && /[18]/.test(q[1])); let e; if (i >= 0) { [e] = free.splice(i, 1); if (e.dataset.k !== k) { e.dataset.k = k; e.firstChild.src = `/pieces/${k}.svg`; } } else { e = h('div.man', { 'data-k': k }, h('img', { src: `/pieces/${k}.svg`, alt: '', draggable: 'false' })); men.append(e); } els.set(q, e); }
    free.forEach(e => e.remove()); els.forEach((e, q) => put(e, q)); paint();
  }
  function paint() {
    if (s.sel !== s.why?.q) { const w = stuck(s.sel); if (w || s.why?.w) onPick?.(w); s.why = { q: s.sel, w }; } const threat = new Set(s.why?.w?.from);
    const to = new Set(s.sel ? targets(s.sel).map(m => m.to) : []), king = s.g.inCheck() ? s.g.board().flat().find(c => c && c.type === 'k' && c.color === s.g.turn())?.square : null;
    cells.forEach((c, i) => { const q = sqAt(i % 8, i >> 3), p = s.g.get(q); c.className = 'sq ' + ((i % 8 + (i >> 3)) % 2 ? 'dk' : 'lt') + (s.last.includes(q) ? ' last' : '') + (q === s.sel ? s.why?.w ? ' stuck' : ' sel' : '') + (threat.has(q) ? ' threat' : '') + (to.has(q) ? p ? ' take' : ' to' : '') + (q === king ? ' check' : '') + (q === s.hint ? ' hint' : '') + (q === s.bad ? ' wrong' : ''); c.dataset.r = i % 8 === 0 ? q[1] : ''; c.dataset.f = i > 55 ? q[0] : ''; c.setAttribute('aria-label', `${q}${p ? `, ${NAMES[p.type]} ${p.color === 'w' ? 'blanc' : 'noir'}` : ''}`); });
  }
  async function go(from, to) {
    const m = targets(from).filter(x => x.to === to); s.sel = null; if (!m.length) { paint(); return; } let p = '';
    if (m[0].promotion) { p = await promote(s.g.turn()); if (!p) { draw(); return; } }
    if (!s.lock) onMove(from + to + p);
  }
  function tap(q) { if (s.lock) return; const p = s.g.get(q); if (s.sel && targets(s.sel).some(m => m.to === q)) go(s.sel, q); else { s.sel = p && p.color === s.g.turn() && q !== s.sel ? q : null; paint(); } }
  let grab = null; const at = e => { const r = el.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8); return x >= 0 && y >= 0 && x < 8 && y < 8 ? sqAt(x, y) : null; };
  el.addEventListener('pointerdown', e => { if (e.button || s.lock) return; const q = at(e); if (!q) return; el.setPointerCapture(e.pointerId); grab = { q, x: e.clientX, y: e.clientY, was: s.sel, el: null }; const p = s.g.get(q); if (p && p.color === s.g.turn()) { grab.el = els.get(q); if (s.sel !== q) { s.sel = q; paint(); } } });
  el.addEventListener('pointermove', e => { if (!grab?.el) return; if (!grab.on && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 7) return; grab.on = true; grab.el.classList.add('drag'); const r = el.getBoundingClientRect(), c = r.width / 8; grab.el.style.transform = `translate(${e.clientX - r.left - c / 2}px,${e.clientY - r.top - c * (e.pointerType === 'touch' ? .95 : .5)}px) scale(${e.pointerType === 'touch' ? 1.35 : 1.1})`; });
  const drop = e => { const d = grab; grab = null; if (!d) return; d.el?.classList.remove('drag'); if (s.lock) { draw(); return; } if (d.on) { const q = e.type === 'pointerup' ? at(e) : null; if (q && q !== d.q && targets(d.q).some(m => m.to === q)) go(d.q, q); else { put(d.el, d.q); paint(); } } else if (e.type === 'pointerup') { if (d.el) { if (d.was === d.q) { s.sel = null; paint(); } } else tap(d.q); } };
  el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop);
  return { s, el, draw, paint };
}
const promote = c => new Promise(done => { let v = ''; const d = sheet('Promotion du pion', h('div.promo', ['q', 'r', 'b', 'n'].map(t => h('button', { 'aria-label': NAMES[t], onclick: () => { v = t; d.close(); } }, h('img', { src: `/pieces/${c}${t}.svg`, alt: '' }), NAMES[t])))); d.addEventListener('close', () => done(v)); });

// ---- Résolution, commune au problème du jour et au jeu libre ----
async function play(host, ctx, kind) {
  const fs = fullscreen(ctx), time = h('span.time', '00:00'), title = h('b', kind.title), say = h('div.say', { role: 'status' }), foot = h('div.cbtns'), b = chessboard(m => tryMove(m), w => { if (!ended && p && !b.s.lock) w ? tell(w.title, w.text) : intro(); }); let p, step = 0, clean = true, t0 = 0, ended = false, dead = false, first = true;
  const turn = () => b.s.side === 'w' ? 'Blancs' : 'Noirs';
  const tell = (a, c, cls = '') => { say.className = 'say ' + cls; say.replaceChildren(h('b', a), h('span', c)); };
  const intro = () => tell(`Tu joues les ${turn()}`, step > 1 ? 'À toi de continuer.' : 'L’adversaire vient de jouer. Trouve le meilleur coup.');
  const slide = u => { const m = b.s.g.move(u); b.s.last = [m.from, m.to]; b.s.hint = b.s.bad = b.s.sel = null; b.draw(); };
  const quit = () => ctx.go('echecs');
  host.append(h('main.game.chessgame', h('header.gamebar', ibtn('back', 'Retour aux échecs', quit), h('div.gt', title), time, ...fs.button), h('div.stage', h('div.boardbox', b.el)), h('div.side', say, foot)));
  const tools = () => foot.replaceChildren(h('button.btn', { onclick: act(async () => { clean = false; b.s.hint = await kind.hint(p, step); b.s.sel = null; b.paint(); tell('Indice', 'La pièce à jouer est entourée.'); }) }, icon('bulb'), 'Indice'), h('button.btn', { onclick: act(() => reveal()) }, 'Voir la solution'));
  async function start() {
    p = await kind.load(); if (dead) return; ended = false; clean = !(p.errors || p.hints); const past = p.past || p.moves.slice(0, 1);
    b.s.g = new Chess(p.fen); b.s.side = b.s.g.turn() === 'w' ? 'b' : 'w'; b.s.last = []; b.s.lock = true; b.s.sel = b.s.hint = b.s.bad = null; step = past.length; t0 = Date.now() - (p.elapsed || 0); title.textContent = kind.title;
    if (p.done) { for (const u of p.solution) slide(u); ended = true; kind.over(p, api2); return; }
    for (const u of past.slice(0, -1)) b.s.g.move(u); b.draw(true); tools(); tell(`Tu joues les ${turn()}`, 'L’adversaire vient de jouer. Trouve le meilleur coup.');
    await wait(first ? 650 : 450); first = false; if (dead) return; slide(past.at(-1)); b.s.lock = false; b.paint();
  }
  async function tryMove(u) {
    if (ended) return; b.s.lock = true; const g = b.s.g, before = g.fen(), last = b.s.last; slide(u); const mate = g.isCheckmate(); let r;
    try { r = await kind.judge(p, step, u, mate); } catch (e) { oops(e); b.s.g = new Chess(before); b.s.last = last; b.draw(); b.s.lock = false; return; } if (dead) return;
    if (!r.ok) { clean = false; b.s.bad = u.slice(2, 4); b.paint(); tell('Ce n’est pas le bon coup', 'Cherche encore, ou demande un indice.', 'no'); await wait(550); if (dead) return; b.s.g = new Chess(before); b.s.last = last; b.s.bad = null; b.draw(); b.s.lock = false; return; }
    if (!r.reply) { ended = true; Object.assign(p, r); kind.over({ ...p, clean, mate }, api2); return; }
    tell('Bien joué', 'Continue.', 'ok'); step += 2; await wait(420); if (dead) return; slide(r.reply); b.s.lock = false; b.paint();
  }
  async function reveal() { clean = false; ended = true; b.s.lock = true; foot.replaceChildren(); const r = await kind.giveUp(p), rest = (r.solution || p.moves).slice(step); tell('La solution', 'Regarde l’enchaînement.'); for (const u of rest) { if (dead) return; slide(u); await wait(850); } if (!dead) kind.over({ ...p, ...r, clean: false, shown: true }, api2); }
  const api2 = { tell, foot, start: act(start), quit, seconds: () => (Date.now() - t0) / 1000 };
  const tick = setInterval(() => { if (!ended && t0) time.textContent = clock((Date.now() - t0) / 1000); }, 500);
  try { await start(); } catch (e) { clearInterval(tick); fs.off(); document.body.classList.remove('immersive', 'day', 'dark'); throw e; }
  return () => { dead = true; clearInterval(tick); fs.off(); };
}
const tagList = tags => tags?.length > 0 && h('div.tags', tags.filter(t => THEMES[t]).map(t => h('span', THEMES[t])));
const source = p => h('a.src', { href: `https://lichess.org/training/${p.id}`, target: '_blank', rel: 'noopener' }, `Problème ${p.id} sur Lichess, cote ${p.rating}`);
const ranks = list => h('ol.ranks', list.map((r, i) => h('li', { class: r.me ? 'me' : '' }, h('b', i + 1), h('span.grow', r.me ? 'Toi' : r.name), h('small', r.errors + r.hints ? [r.errors && plural(r.errors, 'erreur'), r.hints && plural(r.hints, 'indice')].filter(Boolean).join(', ') : 'Sans faute'), h('span', clock(r.seconds)))));

const dailyKind = ctx => { let day; const post = (a, d = {}) => api('POST', '/chess/daily' + (a ? '/' + a : ''), { day, ...d }); return {
  title: 'Problème du jour', load: async () => { const r = await post(''); day = r.day; return r; }, hint: async () => (await post('hint')).from, judge: (p, s, u) => post('move', { move: u }), giveUp: () => post('solution'),
  over(p, g) { const d = p.done; g.tell(d.solved ? (d.errors + d.hints ? 'Résolu' : 'Parfait, sans faute') : 'Ce sera pour demain', d.solved ? `En ${clock(d.seconds)}.` : 'Un nouveau problème t’attend chaque jour.', d.solved ? 'ok' : ''); g.foot.replaceChildren(gainCard(SELF, p.gain) || '', h('div.row', h('button.btn', { onclick: g.quit }, 'Retour'), h('button.btn.main', { onclick: () => ctx.go('echecs/libre') }, 'Continuer à jouer')), tagList(p.tags) || '', p.board?.length > 1 && h('h3', 'Classement du jour'), p.board?.length > 1 && fold(ranks(p.board)), source(p)); },
}; };
const freeKind = (ctx, lv, th) => ({
  title: th !== 'tous' ? THEMES[th] : LEVELS.find(l => l[0] === lv)[1], load: () => api('POST', '/chess/next', { level: lv, theme: th }), hint: async (p, s) => p.moves[s].slice(0, 2),
  judge: async (p, s, u, mate) => u === p.moves[s] || mate ? { ok: true, reply: mate ? null : p.moves[s + 1] } : { ok: false }, giveUp: async () => ({}),
  async over(p, g) {
    const t = g.seconds(), next = h('button.btn.main', { onclick: g.start }, 'Problème suivant'); g.tell(p.shown ? 'À retenir' : p.clean ? 'Bravo, sans faute' : 'Résolu', p.shown ? 'Le suivant sera pour toi.' : `En ${clock(t)}.`, p.shown ? '' : 'ok');
    const line = h('p.elo'), xp = h('div.xpslot'); g.foot.replaceChildren(xp, line, h('div.row', h('button.btn', { onclick: g.quit }, 'Arrêter'), next), tagList(p.tags) || '', source(p));
    try { const r = await api('POST', '/chess/result', { id: p.id, clean: p.clean, shown: p.shown }); xp.replaceChildren(gainCard(SELF, r.gain) || ''); line.replaceChildren('Ta cote : ', h('b', r.rating), r.change ? h('span', { class: r.change > 0 ? 'up' : 'down' }, ` ${r.change > 0 ? '+' : '−'}${Math.abs(r.change)}`) : '', r.streak > 1 ? `, ${r.streak} d’affilée` : ''); } catch { line.textContent = 'Résultat non enregistré : pas de connexion.'; }
  },
});

async function lobby(host, ctx) {
  const [d, counts] = await Promise.all([api('GET', '/chess'), api('GET', '/chess/themes')]), pref = ctx.store.get('chess') || {}; let lv = pref.lv || 'adapte', th = pref.th || 'tous';
  const enough = t => t === 'tous' || lv === 'adapte' || (counts[t]?.[lv] || 0) >= 5, box = h('div.stack'); if (!enough(th)) th = 'tous';
  const draw = () => box.replaceChildren(field('Niveau', select(LEVELS.map(([k, n]) => [k, k === 'adapte' ? `${n} (${d.rating})` : n]), lv, { onchange: e => { lv = e.target.value; if (!enough(th)) th = 'tous'; draw(); } })),
    field('Thème', select([['tous', 'Tous les thèmes, sans indication'], ...Object.entries(THEMES).filter(([k]) => enough(k))], th, { onchange: e => { th = e.target.value; } })), h('button.btn.main.wide', { onclick: () => { ctx.store.set('chess', { lv, th }); ctx.go('echecs/libre'); } }, icon('play'), 'Jouer'));
  draw(); const t = d.daily;
  host.append(ctx.page('Échecs', { back: ctx.gamesOnly() ? '' : 'jeux', aside: [gameLevel(SELF, d.xp, true), d.board?.length > 1 && [h('h2.sec', 'Classement du jour'), fold(ranks(d.board))],
    h('h2.sec', 'Tes résultats'), h('div.figures.three', [[d.rating, 'cote'], [d.solved, 'sans faute'], [d.best, 'meilleure série']].map(([n, l]) => h('div', h('b', n), h('small', l)))),
    recent('chess'), h('p.muted', 'Les problèmes viennent de vraies parties jouées sur Lichess (domaine public).')] },
    h('a.today2', { href: '#/echecs/jour' }, h('img', { src: '/pieces/wn.svg', alt: '' }), h('span.grow', h('small', new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })), h('b', 'Problème du jour'), h('span', t ? t.solved ? `Résolu en ${clock(t.seconds)}${t.errors + t.hints ? '' : ', sans faute'}` : 'Solution consultée' : `Niveau ${level(d.level)}, le même pour tous`)), h('span.btn.inv', t ? 'Revoir' : 'Résoudre')),
    h('h2.sec', 'À volonté'), h('section.card', box)));
}
const SELF = { name: 'Échecs', titles: ['Pion', 'Cavalier', 'Fou', 'Tour', 'Dame', 'Roi'] };
export default {
  ...SELF, id: 'chess', path: 'echecs', icon: 'grid', color: 'slate',
  render: (host, [a], ctx) => { const p = ctx.store.get('chess') || {}; return a === 'jour' ? play(host, ctx, dailyKind(ctx)) : a === 'libre' ? play(host, ctx, freeKind(ctx, LEVELS.some(l => l[0] === p.lv) ? p.lv : 'adapte', THEMES[p.th] ? p.th : 'tous')) : lobby(host, ctx); },
  place(d) { const t = d?.daily; return { art: rookArt(!!t?.solved), state: t ? null : 'daily', text: t ? t.solved ? `Problème du jour résolu en ${clock(t.seconds)}` : 'Problèmes à volonté' : 'le problème du jour t’attend', more: d?.days > 1 ? `${d.days} jours de suite` : null, action: t ? ['Jouer', 'echecs'] : ['Résoudre', 'echecs/jour'] }; },
};
