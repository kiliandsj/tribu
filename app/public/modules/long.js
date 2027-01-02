import { h, api, icon, ibtn, act, toast, plural, fold, confirmSheet } from '../ui.js';
import { fullscreen } from '../play.js';
import { gainCard, gameLevel } from './progress.js';
import { recent } from './history.js';
import { clockArt } from '../scene.js';
import { roundList, roundsRecap } from './rivals.js';
import { plain } from '../shared/word.js';

const SELF = { name: 'Mot le plus long', titles: ['Murmure', 'Parole', 'Phrase', 'Discours', 'Plaidoyer', 'Éloquence'] }, up = s => s.toLocaleUpperCase('fr');
const tiles = s => h('div.minis', [...s].map(c => h('i', c.toUpperCase())));

// Les lettres, les cases et les trois boutons, communs au jeu seul et à l'Arène. onWord renvoie { ok } ou { refused }.
function bench(onWord) {
  let letters = '', order = [], used = [], busy = false; const say = h('p.help', { role: 'status' }), slots = h('div.lword', { 'aria-live': 'polite' }), rack = h('div.lrack'), typed = () => used.map(i => letters[i]).join('');
  function board() {
    const w = typed(); slots.replaceChildren(...Array.from({ length: 9 }, (_, i) => h('button.ltr', { class: i < used.length ? 'on' : '', disabled: i >= used.length, 'aria-label': i < used.length ? `Retirer ${w[i]}` : null, onclick: () => { used.splice(i, 1); board(); } }, i < used.length ? w[i].toUpperCase() : '')));
    rack.replaceChildren(...order.map(i => h('button.ltr.on', { disabled: used.includes(i), onclick: () => { used.push(i); say.textContent = ''; board(); } }, letters[i].toUpperCase())));
  }
  const ctl = h('div.lctl', h('button.btn', { onclick: () => { used = []; board(); }, 'aria-label': 'Tout effacer' }, icon('erase'), 'Effacer'), h('button.btn', { onclick: () => { order.sort(() => Math.random() - .5); board(); } }, icon('shuffle'), 'Mélanger'), h('button.btn.main', { onclick: () => submit() }, icon('check'), 'Valider'));
  async function submit() {
    if (busy || !letters || !used.length) return; const word = typed(), was = letters; busy = true;
    try { const r = await onWord(word); if (was !== letters) return; if (r.refused) { say.className = 'help no'; say.textContent = `${up(word)} : ${r.refused.toLowerCase()}`; slots.classList.remove('shake'); void slots.offsetWidth; slots.classList.add('shake'); return; } if (r.ok) { say.className = 'help ok'; say.textContent = r.ok === 9 ? 'Neuf lettres, bravo !' : `${up(word)}, ${r.ok} lettres`; } used = []; board(); }
    catch (e) { toast(e.message, { bad: true }); } finally { busy = false; }
  }
  return { nodes: [slots, say, rack, ctl], close: () => { letters = ''; }, deal(l) { letters = l; order = [...l].map((_, i) => i); used = []; say.className = 'help'; say.textContent = 'Touche les lettres, ou tape au clavier. Ton mot le plus long compte.'; board(); },
    key(e) { if (e.ctrlKey || e.metaKey || e.altKey || !letters || document.querySelector('dialog')) return; if (e.key === 'Enter') { e.preventDefault(); submit(); } else if (e.key === 'Backspace') { used.pop(); board(); } else if (e.key === 'Escape') { used = []; board(); } else { const c = plain(e.key); if (/^[a-z]$/.test(c)) { const i = order.find(i => letters[i] === c && !used.includes(i)); if (i !== undefined) { used.push(i); say.textContent = ''; board(); } } } } };
}
const chosen = l => l.map((w, i) => h('span', { class: i ? '' : 'first' }, up(w), h('b', plain(w).length)));
const best = r => h('p.lbest', h('small', `Le mieux possible, ${r.max} lettres`), h('span', r.best.slice(0, 5).map(up).join(', ')));
const recap = r => h('div.lres', tiles(r.letters), h('div.lcols', h('div', { class: r.len === r.max ? 'top' : '' }, h('small', 'Toi'), h('b', r.mine ? up(r.mine) : '—'), h('span', r.mine ? plural(r.len, 'lettre') : 'aucun mot'))), best(r));
const table = l => h('ol.ltable', l.map(r => h('li', tiles(r.letters), h('span', h('b', r.mine ? up(r.mine) : '—'), h('small', r.len === r.max ? 'Maximum atteint' : `Possible : ${up(r.best[0])}`)), h('strong', `${r.len} / ${r.max}`))));

async function play(host, ctx, src) {
  const fs = fullscreen(ctx), title = h('b', src.title), sub = h('span.muted'), bar = h('i'), secs = h('b.secs'), stage = h('div.lstage'), side = h('div.side'), found = h('div.lfound'), b = bench(async word => { const r = await src.send('word', { word, round: v.round }); if (!dead) apply(r); return r; });
  let v = null, skew = 0, shown = '', dead = false, asked = 0, tick; const now = () => Date.now() + skew, quit = () => ctx.go('long');
  function apply(n) { if (dead || (v && n.now < v.now)) return; const old = v; v = n; skew = n.now - Date.now(); if (old && n.phase === 'over' && !n.gain && old.gain) v.gain = old.gain; draw(); }
  function draw() {
    const key = v.phase + (v.round ?? ''); sub.textContent = v.phase === 'play' || v.phase === 'recap' ? v.n > 1 ? `Tirage ${v.round + 1} sur ${v.n}` : 'Un seul essai' : '';
    if (v.phase === 'play') { if (key !== shown) { b.deal(v.letters); stage.replaceChildren(h('div.ltime', h('div.track', bar), secs), ...b.nodes); side.replaceChildren(found, h('button.link.lstop', { onclick: act(async () => apply(await src.send('stop', { round: v.round }))) }, 'J’ai fini ce tirage')); } found.replaceChildren(...chosen(v.words)); }
    else if (key !== shown || v.phase === 'over') {
      b.close(); if (v.phase === 'recap') { const last = v.results.at(-1); stage.replaceChildren(h('h1.lh', last.len === last.max ? 'Impossible de faire mieux' : last.len ? `${last.len} lettres` : 'Pas de mot'), recap(last)); side.replaceChildren(h('p.lscore', `${v.points} sur ${v.max}`), h('div.row', h('button.btn.main', { onclick: act(async () => apply(await src.send('next', { round: v.round }))) }, v.round + 1 < v.n ? 'Tirage suivant' : 'Voir le résultat'))); }
      else if (v.phase === 'over') over();
    }
    shown = key; beat();
  }
  function over() {
    if (shown === 'over' + (v.round ?? '') && stage.querySelector('.ltable')) return;
    stage.replaceChildren(h('h1.lh', `${plural(v.points, 'lettre')} sur ${v.max}`), table(v.results));
    side.replaceChildren(h('div.cbtns', gainCard(SELF, v.gain) || '', h('div.row', h('button.btn', { onclick: quit }, 'Retour'), h('button.btn.main', { onclick: act(async () => { if (v.kind === 'jour') { ctx.go('long/serie'); return; } v = null; shown = ''; apply(await src.fresh()); }) }, v.kind === 'jour' ? 'Jouer une série' : 'Nouvelle série')), v.board?.length > 1 && [h('h3', 'Classement du jour'), fold(ranks(v.board))]));
  }
  function beat() {
    if (!v || dead || !v.until) return; const left = v.until - now(), s = Math.max(0, Math.ceil(left / 1000)); secs.textContent = s; secs.classList.toggle('low', v.phase === 'play' && s <= 10);
    if (v.phase === 'play') bar.style.width = Math.max(0, Math.min(100, left / 600)) + '%'; if (left < -900 && Date.now() - asked > 700) { asked = Date.now(); src.load().then(apply).catch(() => {}); }
  }
  const leave = () => { if (v?.phase === 'play' && v.kind === 'jour') confirmSheet('Quitter le tirage du jour ?', 'Le temps continue de tourner, et tu ne pourras pas le rejouer.', 'Quitter', async () => quit()); else quit(); };
  const stop = () => { dead = true; clearInterval(tick); document.removeEventListener('keydown', b.key); fs.off(); };
  try { const n = await src.load(true); src.id ??= n.id; host.append(h('main.game.longgame', h('header.gamebar', ibtn('back', 'Quitter', leave), h('div.gt', title, sub), ...fs.button), stage, side)); apply(n); } catch (e) { stop(); document.body.classList.remove('immersive', 'day', 'dark'); throw e; }
  document.addEventListener('keydown', b.key); tick = setInterval(beat, 200); return stop;
}
// ---- Dans l'Arène ----
const arena = {
  say: 'Cinq tirages identiques, 45 secondes chacun', recapName: 'Tirage par tirage', recap: (m, v) => v.rounds ? roundsRecap(v, 'Tirage', r => tiles(r.letters), best) : table(m.results),
  open({ send, now }) {
    let m, shown = ''; const others = h('div'), bar = h('i'), secs = h('b.secs'), stage = h('div.lstage'), side = h('div.side'), found = h('div.lfound'), b = bench(word => send({ word, round: m.round }));
    function tick() { if (!m?.until) return; const left = m.until - now(), s = Math.max(0, Math.ceil(left / 1000)); secs.textContent = s; secs.classList.toggle('low', m.phase === 'play' && s <= 10); if (m.phase === 'play') bar.style.width = Math.max(0, Math.min(100, left / m.span * 100)) + '%'; }
    return { cls: 'longgame', nodes: [stage, side], side, ownTime: true, tick, due: () => m?.until && now() > m.until + 250, key: b.key, stop: b.close,
      update(n, v) {
        m = n; const key = n.phase + n.round;
        if (n.phase === 'play') { if (key !== shown) { b.deal(n.letters); stage.replaceChildren(h('div.ltime', h('small', `${n.round + 1} / ${n.n}`), h('div.track', bar), secs), ...b.nodes); side.replaceChildren(found); } found.replaceChildren(...chosen(n.words)); }
        else if (key !== shown && n.results.length) { b.close(); const r = n.results.at(-1); others.replaceChildren(h('p.muted', 'Les réponses arrivent…')); stage.replaceChildren(h('div.lres', tiles(r.letters), best(r)), others); side.replaceChildren(n.round + 1 < n.n ? h('p.lnext', 'Tirage suivant dans ', secs) : ''); }
        if (n.phase === 'recap' && v.turn) others.replaceChildren(roundList(v.turn, true));
        shown = key; tick();
      } };
  },
};
const ranks = l => h('ol.ranks', l.map((r, i) => h('li', { class: r.me ? 'me' : '' }, h('b', i + 1), h('span.grow', r.me ? 'Toi' : r.name, r.word && h('small', up(r.word))), h('span', plural(r.points, 'lettre')))));
const solo = kind => { const s = { kind, title: kind === 'jour' ? 'Tirage du jour' : 'Série', id: null, load: () => api('POST', '/long/' + kind, {}), send: (a, d) => api('POST', `/long/solo/${s.id}/${a}`, d) }; return s; };
// Une série relancée change d'identifiant : on suit celui de la dernière réponse.
const serie = () => { const s = solo('serie'), keep = async p => { const r = await p; s.id = r.id; return r; }; return { ...s, load: () => keep(s.load()), send: (a, d) => keep(s.send(a, d)), fresh: () => keep(api('POST', '/long/serie', { fresh: true })) }; };

async function lobby(host, ctx) {
  async function draw() {
    const d = await api('GET', '/long'), t = d.daily, old = host.querySelector('.hslot'), slot = h('div.hslot', recent('long'));
    host.replaceChildren(ctx.page('Mot le plus long', { back: ctx.gamesOnly() ? '' : 'jeux', aside: [gameLevel(SELF, d.xp, true), d.board?.length > 1 && [h('h2.sec', 'Classement du jour'), fold(ranks(d.board))],
      d.series > 0 && [h('h2.sec', 'Tes résultats'), h('div.figures.three', [[d.series, d.series > 1 ? 'séries' : 'série'], [d.record === null ? '–' : d.record + ' %', 'meilleure série'], [d.top.length, 'lettres, ton plus long mot']].map(([n, l]) => h('div', h('b', n), h('small', l))))], slot, h('p.muted', 'Mots tirés de Lexique 3, base ouverte du français.')] },
      h('a.today2', { href: '#/long/jour' }, h('span.qtile', t && !t.live ? t.points : '9'), h('span.grow', h('small', new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })), h('b', 'Tirage du jour'), h('span', t && !t.live ? t.word ? `${up(t.word)}, ${t.points} lettres sur ${t.max}` : 'Aucun mot trouvé' : 'Neuf lettres, une minute, un seul essai')), h('span.btn.inv', t ? t.live ? 'Continuer' : 'Revoir' : 'Jouer')),
      h('h2.sec', 'À volonté'), h('section.card', h('p', 'Cinq tirages de neuf lettres, une minute chacun.'), h('button.btn.main.wide', { onclick: () => ctx.go('long/serie') }, icon('play'), d.serie ? `Reprendre la série au tirage ${d.serie.round}` : 'Jouer une série'),
        d.serie && h('div.lagain', h('button.btn', { onclick: () => confirmSheet('Recommencer une série ?', 'La série en cours sera abandonnée, et tu auras cinq nouveaux tirages.', 'Recommencer', async () => { await api('POST', '/long/serie', { fresh: true }); ctx.go('long/serie'); }) }, icon('shuffle'), 'Recommencer'),
          h('button.btn', { onclick: () => confirmSheet('Supprimer cette série ?', 'La série en cours sera perdue. Elle ne comptera pas dans tes résultats.', 'Supprimer', async () => { await api('DELETE', '/long/serie'); await draw(); }) }, icon('trash'), 'Supprimer')))));
  }
  await draw(); const again = () => draw().catch(() => {}), off = [ctx.on('resume', again)]; return () => off.forEach(f => f());
}
export default {
  ...SELF, id: 'long', path: 'long', icon: 'letters', color: 'plum',
  arena,
  render: (host, [a], ctx) => a === 'jour' ? play(host, ctx, solo('jour')) : a === 'serie' ? play(host, ctx, serie()) : lobby(host, ctx),
  place(d) { const t = d?.daily; return { art: clockArt(!!t), state: t ? null : 'daily', text: t ? `Tirage du jour : ${t.points} lettres` : 'le tirage du jour t’attend', more: d?.days > 1 ? `${d.days} jours de suite` : null, action: t ? ['Jouer', 'long'] : ['Jouer', 'long/jour'] }; },
};
