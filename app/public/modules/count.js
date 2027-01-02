import { h, api, icon, ibtn, act, toast, plural, fold, confirmSheet } from '../ui.js';
import { fullscreen } from '../play.js';
import { gainCard, gameLevel } from './progress.js';
import { recent } from './history.js';
import { scaleArt } from '../scene.js';
import { roundList, roundsRecap } from './rivals.js';
import { calc, SIGNS, FULL } from '../shared/count.js';

const SELF = { name: 'Le compte est bon', titles: ['Jeton', 'Boulier', 'Calcul', 'Équation', 'Formule', 'Théorème'] }, NAMES = { '+': 'plus', '-': 'moins', '*': 'fois', '/': 'divisé par' };
const split = s => /^(\d+)([-+*/])(\d+)$/.exec(s).slice(1), line = s => { const [a, o, b] = split(s); return h('li', `${a} ${SIGNS[o]} ${b}`, h('b', `= ${calc(+a, o, +b)}`)); };
const off = (v, target) => v === target ? 'Compte exact' : `À ${Math.abs(v - target)} du compte`;

// Les plaques et les quatre opérations, communes au jeu seul et à l'Arène. Chaque résultat plus proche part tout seul : rien à valider.
function bench(onSteps) {
  let d = null, tiles = [], steps = [], past = [], a = null, op = null, near = null, fixed = false;
  const goal = h('b'), say = h('p.help', { role: 'status' }), rack = h('div.ctiles'), ops = h('div.cops'), list = h('ol.csteps'), best = h('p.cbest');
  const undo = h('button.btn', { onclick: () => back() }, icon('undo'), 'Annuler'), wipe = h('button.btn', { onclick: () => { if (fixed) return; while (past.length) [tiles, steps] = past.pop(); a = op = null; say.textContent = ''; draw(); } }, icon('erase'), 'Recommencer');
  const back = () => { if (fixed) return; if (op) op = null; else if (a !== null) a = null; else if (past.length) [tiles, steps] = past.pop(); say.textContent = ''; draw(); };
  const tell = (t, no) => { say.className = 'help' + (no ? ' no' : ''); say.textContent = t; };
  function pick(i) {
    if (fixed) return; if (a === i) { a = op = null; return draw(); } if (a === null || !op) { a = i; say.textContent = ''; return draw(); }
    const x = tiles[a].v, y = tiles[i].v, r = calc(x, op, y); if (typeof r !== 'number') { tell(`${x} ${SIGNS[op]} ${y} : ${r.toLowerCase()}`, true); return; }
    past.push([tiles, steps]); steps = [...steps, `${x}${op}${y}`]; const made = { v: r, made: true }; tiles = tiles.map((t, k) => k === a ? null : k === i ? made : t); op = null; a = tiles.filter(Boolean).length > 1 ? i : null; // le résultat reste en main pour enchaîner
    say.textContent = ''; if (near === null || Math.abs(r - d.target) < Math.abs(near - d.target)) { near = r; send(); } draw();
  }
  async function send() { const was = d, v = near, s = steps; for (let n = 0; n < 4 && d === was && near === v; n++) try { await onSteps(s); return; } catch (e) { if (!e.offline) { toast(e.message, { bad: true }); return; } await new Promise(r => setTimeout(r, 1200)); } }
  function draw() {
    fixed = fixed || near === d.target; goal.textContent = d.target;
    rack.replaceChildren(...tiles.map((t, i) => t ? h('button.ct', { class: (t.made ? 'made ' : '') + (i === a ? 'on' : ''), 'aria-pressed': String(i === a), disabled: fixed, onclick: () => pick(i) }, h('span', { class: String(t.v).length > 3 ? 'long' : '' }, t.v)) : h('i.ct.gone')));
    ops.replaceChildren(...Object.keys(SIGNS).map(o => h('button', { class: o === op ? 'on' : '', 'aria-label': NAMES[o], 'aria-pressed': String(o === op), disabled: fixed || a === null, onclick: () => { op = o; draw(); } }, SIGNS[o])));
    undo.disabled = fixed || (!past.length && a === null); wipe.disabled = fixed || !past.length; list.replaceChildren(...steps.map(line));
    best.replaceChildren(...(near === null ? [] : near === d.target ? [h('b', 'Le compte est bon !')] : ['Ton plus proche : ', h('b', near), `, à ${Math.abs(near - d.target)}`])); best.className = 'cbest' + (near === d.target ? ' ok' : '');
  }
  return { nodes: [h('div.cgoal', h('small', 'À atteindre'), goal), say, rack, ops, h('div.lctl', undo, wipe)], side: [best, list], close: () => { fixed = true; },
    deal(n) { d = n; tiles = n.tiles.map(v => ({ v })); steps = []; past = []; a = op = null; near = n.mine; fixed = false; tell(n.round ? '' : 'Touche un nombre, une opération, puis un autre nombre.'); draw(); },
    key(e) { if (e.ctrlKey || e.metaKey || e.altKey || !d || fixed || document.querySelector('dialog')) return; const o = { x: '*', X: '*', ':': '/' }[e.key] || e.key; if (SIGNS[o] && a !== null) { e.preventDefault(); op = o; draw(); } else if (e.key === 'Backspace') { e.preventDefault(); back(); } } };
}
const plates = r => h('div.minis.plates', r.tiles.map(v => h('i', v)));
const recap = r => h('div.lres', plates(r), h('div.lcols', h('div', { class: r.points === FULL ? 'top' : '' }, h('small', `Toi, pour ${r.target}`), h('b', r.mine ?? '—'), h('span', r.mine === null ? 'aucun calcul' : off(r.mine, r.target)))),
  r.points < FULL && h('div.csol', h('small', 'Une solution'), h('ol.csteps', r.best.map(line))));
const table = l => h('ol.ltable', l.map(r => h('li', h('span.ctar', r.target), h('span', h('b', r.mine ?? '—'), h('small', r.mine === null ? 'Aucun calcul' : off(r.mine, r.target))), h('strong', `${r.points} / ${FULL}`))));
const details = l => h('details.quiet', h('summary', 'Voir les solutions', icon('down')), h('div.stack', l.map(r => h('section.card.csol', h('h3', r.target), plates(r), h('ol.csteps', r.best.map(line))))));
const gauge = () => { const bar = h('i'), secs = h('b.secs'); return { bar, secs, set(left, span, low) { const s = Math.max(0, Math.ceil(left / 1000)); secs.textContent = s; secs.classList.toggle('low', low && s <= 10); if (low) bar.style.width = Math.max(0, Math.min(100, left / span * 100)) + '%'; } }; };

async function play(host, ctx, src) {
  const fs = fullscreen(ctx), sub = h('span.muted'), g = gauge(), stage = h('div.lstage'), side = h('div.side'), b = bench(async steps => { const r = await src.send('try', { steps, round: v.round }); if (!dead) apply(r); });
  let v = null, skew = 0, shown = '', dead = false, asked = 0, tick; const now = () => Date.now() + skew, quit = () => ctx.go('compte-bon'), next = () => h('button.btn.main', { onclick: act(async () => apply(await src.send('next', { round: v.round }))) }, v.round + 1 < v.n ? 'Tirage suivant' : 'Voir le résultat');
  function apply(n) { if (dead || (v && n.now < v.now)) return; const old = v; v = n; skew = n.now - Date.now(); if (old && n.phase === 'over' && !n.gain && old.gain) v.gain = old.gain; draw(); }
  function draw() {
    const key = v.phase + v.round; sub.textContent = v.phase === 'over' ? '' : v.n > 1 ? `Tirage ${v.round + 1} sur ${v.n}` : 'Un seul essai';
    if (key !== shown) {
      if (v.phase === 'play') { b.deal(v); stage.replaceChildren(h('div.ltime', h('div.track', g.bar), g.secs), ...b.nodes); side.replaceChildren(...b.side, h('button.link.lstop', { onclick: act(async () => apply(await src.send('stop', { round: v.round }))) }, 'J’ai fini ce tirage')); }
      else if (v.phase === 'recap') { b.close(); const r = v.results.at(-1); stage.replaceChildren(h('h1.lh', r.points === FULL ? 'Le compte est bon !' : r.mine === null ? 'Temps écoulé' : off(r.mine, r.target)), recap(r)); side.replaceChildren(h('p.lscore', `${v.points} points sur ${v.max}`), h('div.row', next())); }
      else over();
    }
    shown = key; beat();
  }
  function over() {
    b.close(); const day = v.kind === 'jour', r = v.results[0]; stage.replaceChildren(h('h1.lh', day ? r.points === FULL ? 'Le compte est bon !' : r.mine === null ? 'Aucun calcul' : off(r.mine, r.target) : `${v.points} points sur ${v.max}`), ...(day ? [recap(r)] : [table(v.results), details(v.results)]));
    side.replaceChildren(h('div.cbtns', gainCard(SELF, v.gain) || '', h('div.row', h('button.btn', { onclick: quit }, 'Retour'), h('button.btn.main', { onclick: act(async () => { if (day) { ctx.go('compte-bon/serie'); return; } v = null; shown = ''; apply(await src.fresh()); }) }, day ? 'Jouer une série' : 'Nouvelle série')), v.board?.length > 1 && [h('h3', 'Classement du jour'), fold(ranks(v.board))]));
  }
  function beat() { if (!v || dead || !v.until) return; const left = v.until - now(); g.set(left, v.span, true); if (left < -900 && Date.now() - asked > 700) { asked = Date.now(); src.load().then(apply).catch(() => {}); } }
  const leave = () => { if (v?.phase === 'play' && v.kind === 'jour') confirmSheet('Quitter le compte du jour ?', 'Le temps continue de tourner, et tu ne pourras pas le rejouer.', 'Quitter', async () => quit()); else quit(); };
  const stop = () => { dead = true; clearInterval(tick); document.removeEventListener('keydown', b.key); fs.off(); };
  try { const n = await src.load(); host.append(h('main.game.longgame.countgame', h('header.gamebar', ibtn('back', 'Quitter', leave), h('div.gt', h('b', src.title), sub), ...fs.button), stage, side)); apply(n); } catch (e) { stop(); document.body.classList.remove('immersive', 'day', 'dark'); throw e; }
  document.addEventListener('keydown', b.key); tick = setInterval(beat, 200); return stop;
}
// ---- Dans l'Arène ----
const arena = {
  say: 'Cinq comptes identiques, une minute chacun', recapName: 'Compte par compte', recap: (m, v) => v.rounds ? roundsRecap(v, 'Compte', r => h('div.stack', h('p.cwas', 'Il fallait ', h('b', r.target)), plates(r)), r => h('details.quiet', h('summary', 'Une solution', icon('down')), h('ol.csteps', r.best.map(line)))) : table(m.results),
  open({ send, now }) {
    let m, shown = ''; const others = h('div'), g = gauge(), stage = h('div.lstage'), side = h('div.side'), b = bench(steps => send({ steps, round: m.round }));
    const tick = () => { if (m?.until) g.set(m.until - now(), m.span, m.phase === 'play'); };
    return { cls: 'longgame countgame', nodes: [stage, side], side, ownTime: true, tick, due: () => m?.until && now() > m.until + 250, key: b.key, stop: b.close,
      update(n, v) {
        m = n; const key = n.phase + n.round;
        if (key !== shown) {
          if (n.phase === 'play') { b.deal(n); stage.replaceChildren(h('div.ltime', h('small', `${n.round + 1} / ${n.n}`), h('div.track', g.bar), g.secs), ...b.nodes); side.replaceChildren(...b.side); }
          else if (n.results.length) { b.close(); const r = n.results.at(-1); others.replaceChildren(h('p.muted', 'Les réponses arrivent…')); stage.replaceChildren(h('div.lres', h('p.cwas', 'Il fallait ', h('b', r.target)), r.points < FULL && h('div.csol', h('small', 'Une solution'), h('ol.csteps', r.best.map(line)))), others); side.replaceChildren(n.round + 1 < n.n ? h('p.lnext', 'Tirage suivant dans ', g.secs) : ''); }
        }
        if (n.phase === 'recap' && v.turn) others.replaceChildren(roundList(v.turn, true));
        shown = key; tick();
      } };
  },
};
const ranks = l => h('ol.ranks', l.map((r, i) => h('li', { class: r.me ? 'me' : '' }, h('b', i + 1), h('span.grow', r.me ? 'Toi' : r.name, r.v !== null && h('small', r.points === FULL ? `en ${Math.round(r.ms / 1000)} s` : r.v)), h('span', plural(r.points, 'point')))));
// L'identifiant de la partie suit la dernière réponse : une série relancée en change.
const source = kind => { const s = { id: null }, keep = async p => { const r = await p; s.id = r.id; return r; }; return { title: kind === 'jour' ? 'Compte du jour' : 'Série', load: () => keep(api('POST', '/count/' + kind, {})), send: (a, d) => keep(api('POST', `/count/solo/${s.id}/${a}`, d)), fresh: () => keep(api('POST', '/count/serie', { fresh: true })) }; };

async function lobby(host, ctx) {
  async function draw() {
    const d = await api('GET', '/count'), t = d.daily, slot = h('div.hslot', recent('count'));
    host.replaceChildren(ctx.page('Le compte est bon', { back: ctx.gamesOnly() ? '' : 'jeux', aside: [gameLevel(SELF, d.xp, true), d.board?.length > 1 && [h('h2.sec', 'Classement du jour'), fold(ranks(d.board))],
      (d.series > 0 || d.exact > 0) && [h('h2.sec', 'Tes résultats'), h('div.figures.three', [[d.exact, d.exact > 1 ? 'comptes exacts' : 'compte exact'], [d.record ?? '–', `meilleure série, sur ${5 * FULL}`], [d.fast === null ? '–' : Math.round(d.fast / 1000) + ' s', 'ton plus rapide']].map(([n, l]) => h('div', h('b', n), h('small', l))))], slot] },
      h('a.today2', { href: '#/compte-bon/jour' }, h('span.qtile', t && !t.live ? t.points : icon('sums')), h('span.grow', h('small', new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })), h('b', 'Compte du jour'), h('span', t && !t.live ? t.mine === null ? 'Aucun calcul' : `${t.mine} pour ${t.target}, ${plural(t.points, 'point')} sur ${FULL}` : 'Six plaques, 90 secondes, un seul essai')), h('span.btn.inv', t ? t.live ? 'Continuer' : 'Revoir' : 'Jouer')),
      h('h2.sec', 'À volonté'), h('section.card', h('p', 'Cinq nombres à atteindre, 90 secondes chacun. Chaque compte est réalisable.'), h('button.btn.main.wide', { onclick: () => ctx.go('compte-bon/serie') }, icon('play'), d.serie ? `Reprendre la série au tirage ${d.serie.round}` : 'Jouer une série'),
        d.serie && h('div.lagain', h('button.btn', { onclick: () => confirmSheet('Recommencer une série ?', 'La série en cours sera abandonnée, et tu auras cinq nouveaux tirages.', 'Recommencer', async () => { await api('POST', '/count/serie', { fresh: true }); ctx.go('compte-bon/serie'); }) }, icon('shuffle'), 'Recommencer'),
          h('button.btn', { onclick: () => confirmSheet('Supprimer cette série ?', 'La série en cours sera perdue. Elle ne comptera pas dans tes résultats.', 'Supprimer', async () => { await api('DELETE', '/count/serie'); await draw(); }) }, icon('trash'), 'Supprimer')))));
  }
  await draw(); const again = () => draw().catch(() => {}), undo = ctx.on('resume', again); return undo;
}
export default {
  ...SELF, id: 'count', path: 'compte-bon', icon: 'sums', color: 'rose',
  arena,
  render: (host, [a], ctx) => a === 'jour' || a === 'serie' ? play(host, ctx, source(a)) : lobby(host, ctx),
  place(d) { const t = d?.daily; return { art: scaleArt(!!t), state: t ? null : 'daily', text: t ? t.points === t.max ? 'Compte du jour : exact' : `Compte du jour : ${plural(t.points, 'point')}` : 'le compte du jour t’attend', more: d?.days > 1 ? `${d.days} jours de suite` : null, action: t ? ['Jouer', 'compte-bon'] : ['Jouer', 'compte-bon/jour'] }; },
};
