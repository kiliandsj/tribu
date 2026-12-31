import { h, api, icon, ibtn, act, toast, plural, confirmSheet } from '../ui.js';
import { fullscreen } from '../play.js';
import { gainCard, gameLevel } from './progress.js';
import { recent } from './history.js';
import { clockArt } from '../scene.js';
import { plain } from '../shared/word.js';

const SELF = { name: 'Mot le plus long', titles: ['Murmure', 'Parole', 'Phrase', 'Discours', 'Plaidoyer', 'Éloquence'] }, up = s => s.toLocaleUpperCase('fr');
const tiles = s => h('div.minis', [...s].map(c => h('i', c.toUpperCase())));

async function play(host, ctx, src) {
  const fs = fullscreen(ctx), duel = src.kind === 'duel', title = h('b', src.title), sub = h('span.muted'), bar = h('i'), secs = h('b.secs'), stage = h('div.lstage'), side = h('div.side'); let v = null, skew = 0, order = [], used = [], shown = '', busy = false, dead = false, asked = 0, tick, off = []; const now = () => Date.now() + skew, quit = () => ctx.go('long');
  const say = h('p.help', { role: 'status' }), slots = h('div.lword', { 'aria-live': 'polite' }), rack = h('div.lrack'), found = h('div.lfound'), rival = h('p.rival');
  const typed = () => used.map(i => v.letters[i]).join('');
  function board() {
    const w = typed(); slots.replaceChildren(...Array.from({ length: 9 }, (_, i) => h('button.lt', { class: i < used.length ? 'on' : '', disabled: i >= used.length, 'aria-label': i < used.length ? `Retirer ${w[i]}` : null, onclick: () => { used.splice(i, 1); board(); } }, i < used.length ? w[i].toUpperCase() : '')));
    rack.replaceChildren(...order.map(i => h('button.lt.on', { disabled: used.includes(i), onclick: () => { used.push(i); say.textContent = ''; board(); } }, v.letters[i].toUpperCase())));
  }
  const words = () => { found.replaceChildren(...v.words.map((w, i) => h('span', { class: i ? '' : 'first' }, up(w), h('b', plain(w).length)))); };
  const ctl = h('div.lctl', h('button.btn', { onclick: () => { used = []; board(); }, 'aria-label': 'Tout effacer' }, icon('erase'), 'Effacer'), h('button.btn', { onclick: () => { order.sort(() => Math.random() - .5); board(); } }, icon('shuffle'), 'Mélanger'), h('button.btn.main', { onclick: () => submit() }, icon('check'), 'Valider'));
  async function submit() {
    if (busy || v.phase !== 'play' || !used.length) return; const word = typed(); busy = true;
    try { const r = await src.send('word', { word, round: v.round }); if (dead) return; if (r.refused) { say.className = 'help no'; say.textContent = `${up(word)} : ${r.refused.toLowerCase()}`; slots.classList.remove('shake'); void slots.offsetWidth; slots.classList.add('shake'); } else if (r.ok) { say.className = 'help ok'; say.textContent = r.ok === 9 ? 'Neuf lettres, bravo !' : `${up(word)}, ${r.ok} lettres`; } if (r.ok || !r.refused) used = []; apply(r); if (v.phase === 'play') board(); }
    catch (e) { toast(e.message, { bad: true }); } finally { busy = false; }
  }
  const recap = r => h('div.lres', tiles(r.letters), h('div.lcols', h('div', { class: r.len === r.max ? 'top' : '' }, h('small', 'Toi'), h('b', r.mine ? up(r.mine) : '—'), h('span', r.mine ? plural(r.len, 'lettre') : 'aucun mot')), duel && h('div', h('small', v.opponent.name), h('b', r.theirs ? up(r.theirs) : '—'), h('span', r.theirs ? plural(r.theirLen, 'lettre') : 'aucun mot'))), h('p.lbest', h('small', `Le mieux possible, ${r.max} lettres`), h('span', r.best.slice(0, 5).map(up).join(', '))));
  const table = () => h('ol.ltable', v.results.map(r => h('li', tiles(r.letters), h('span', h('b', r.mine ? up(r.mine) : '—'), duel && h('em', r.theirs ? up(r.theirs) : '—'), h('small', r.len === r.max ? 'Maximum atteint' : `Possible : ${up(r.best[0])}`)), h('strong', duel ? `${r.len} – ${r.theirLen}` : `${r.len} / ${r.max}`))));
  function apply(n) { if (dead || (v && n.now < v.now)) return; const old = v; v = n; skew = n.now - Date.now(); if (old && n.phase === 'over' && !n.gain && old.gain) v.gain = old.gain; draw(); }
  function draw() {
    const key = v.phase + (v.round ?? ''); sub.textContent = v.phase === 'play' || v.phase === 'recap' ? v.n > 1 ? `Tirage ${v.round + 1} sur ${v.n}` : 'Un seul essai' : '';
    if (v.phase === 'play') { if (key !== shown) { order = [...v.letters].map((_, i) => i); used = []; say.className = 'help'; say.textContent = 'Touche les lettres, ou tape au clavier. Ton mot le plus long compte.'; stage.replaceChildren(h('div.ltime', h('div.track', bar), secs), slots, say, rack, ctl); side.replaceChildren(duel ? h('div.vs', h('span', 'Toi ', h('b.vme')), rival, h('span', v.opponent.name + ' ', h('b.vop'))) : '', found, duel ? '' : h('button.link.lstop', { onclick: act(async () => apply(await src.send('stop', { round: v.round }))) }, 'J’ai fini ce tirage')); board(); } words(); if (duel) { side.querySelector('.vme').textContent = v.points; side.querySelector('.vop').textContent = v.theirs; rival.textContent = v.oppLen ? `${v.opponent.name} a un mot de ${v.oppLen} lettres` : `${v.opponent.name} cherche…`; } }
    else if (key !== shown || v.phase === 'over') {
      if (v.phase === 'recap') { const last = v.results.at(-1); stage.replaceChildren(h('h1.lh', last.len === last.max ? 'Impossible de faire mieux' : last.len ? `${last.len} lettres` : 'Pas de mot'), recap(last)); side.replaceChildren(h('p.lscore', duel ? `${v.points} – ${v.theirs}` : `${v.points} sur ${v.max}`), duel ? h('p.lnext', 'Tirage suivant dans ', secs) : h('div.row', h('button.btn.main', { onclick: act(async () => apply(await src.send('next', { round: v.round }))) }, v.round + 1 < v.n ? 'Tirage suivant' : 'Voir le résultat'))); }
      else if (v.phase === 'over') over();
      else if (v.phase === 'count') { stage.replaceChildren(h('div.wait', h('h1', `Toi contre ${v.opponent.name}`), h('p.go', secs))); side.replaceChildren(); }
      else if (v.phase === 'pending') { stage.replaceChildren(h('div.wait', h('h1', v.incoming ? `${v.opponent.name} te défie` : `En attente de ${v.opponent.name}`), h('p', v.incoming ? 'Cinq tirages identiques, 45 secondes chacun, au même moment.' : v.opponent.online ? 'Le défi vient de s’afficher sur son écran.' : 'Pas connecté pour l’instant. Le défi reste ouvert 15 minutes.'), h('div.row', v.incoming ? [h('button.btn', { onclick: act(async () => apply(await src.send('decline'))) }, 'Refuser'), h('button.btn.main', { onclick: act(async () => apply(await src.send('accept'))) }, 'Accepter')] : h('button.btn', { onclick: act(async () => apply(await src.send('decline'))) }, 'Annuler le défi')))); side.replaceChildren(); }
      else if (v.phase === 'declined') { stage.replaceChildren(h('div.wait', h('h1', v.reason === 'expired' ? 'Défi expiré' : v.reason === 'cancelled' ? 'Défi annulé' : 'Défi refusé'), h('button.btn.main', { onclick: quit }, 'Retour'))); side.replaceChildren(); }
    }
    shown = key; beat();
  }
  function over() {
    if (shown === 'over' + (v.round ?? '') && stage.querySelector('.ltable')) return;
    stage.replaceChildren(h('h1.lh', duel ? v.won ? 'Gagné' : v.winner ? 'Perdu' : 'Égalité' : `${v.points} lettres sur ${v.max}`), duel && h('p.lscore', v.reason === 'forfeit' ? v.won ? `${v.opponent.name} a abandonné` : 'Tu as abandonné' : `${v.points} – ${v.theirs}`) || '', v.results.length ? table() : '');
    side.replaceChildren(h('div.cbtns', gainCard(SELF, v.gain) || '', h('div.row', h('button.btn', { onclick: quit }, 'Retour'), duel ? h('button.btn.main', { onclick: act(async () => { const n = await api('POST', '/long/duels', { opponent: v.opponent.id }); ctx.go('long/battle/' + n.id); }) }, 'Revanche') : h('button.btn.main', { onclick: act(async () => { if (v.kind === 'jour') { ctx.go('long/serie'); return; } v = null; shown = ''; apply(await src.fresh()); }) }, v.kind === 'jour' ? 'Jouer une série' : 'Nouvelle série')), v.board?.length > 0 && [h('h3', 'Classement du jour'), ranks(v.board)]));
  }
  function beat() {
    if (!v || dead) return; const end = v.phase === 'count' ? v.startAt : v.until; if (!end) return; const left = end - now(), s = Math.max(0, Math.ceil(left / 1000)); secs.textContent = s; secs.classList.toggle('low', v.phase === 'play' && s <= 10);
    if (v.phase === 'play') bar.style.width = Math.max(0, Math.min(100, left / (duel ? 450 : 600))) + '%'; if (left < -300 - (duel ? 0 : 600) && Date.now() - asked > 700) { asked = Date.now(); src.load().then(apply).catch(() => {}); }
  }
  const leave = () => { if (duel && v && ['play', 'recap', 'count'].includes(v.phase)) confirmSheet('Quitter la battle ?', `Tu peux abandonner, ce qui donne la victoire à ${v.opponent.name}, ou fermer cette fenêtre pour continuer.`, 'Abandonner', async () => { await src.send('forfeit'); quit(); }); else if (v?.phase === 'play' && v.kind === 'jour') confirmSheet('Quitter le tirage du jour ?', 'Le temps continue de tourner, et tu ne pourras pas le rejouer.', 'Quitter', async () => quit()); else quit(); };
  const key = e => { if (e.ctrlKey || e.metaKey || e.altKey || v?.phase !== 'play' || document.querySelector('dialog')) return; if (e.key === 'Enter') { e.preventDefault(); submit(); } else if (e.key === 'Backspace') { used.pop(); board(); } else if (e.key === 'Escape') { used = []; board(); } else { const c = plain(e.key); if (/^[a-z]$/.test(c)) { const i = order.find(i => v.letters[i] === c && !used.includes(i)); if (i !== undefined) { used.push(i); say.textContent = ''; board(); } } } };
  const stop = () => { dead = true; clearInterval(tick); off.forEach(f => f()); document.removeEventListener('keydown', key); fs.off(); };
  try { const n = await src.load(true); src.id ??= n.id; host.append(h('main.game.longgame', h('header.gamebar', ibtn('back', 'Quitter', leave), h('div.gt', title, sub), ...fs.button), stage, side)); apply(n); } catch (e) { stop(); document.body.classList.remove('immersive', 'day', 'dark'); throw e; }
  document.addEventListener('keydown', key); tick = setInterval(beat, 200); if (duel) off = [ctx.on('duel', d => d.duel.id === v?.id && apply(d.duel)), ctx.on('resume', () => src.load().then(apply).catch(() => {}))]; return stop;
}
const ranks = l => h('ol.ranks', l.map((r, i) => h('li', { class: r.me ? 'me' : '' }, h('b', i + 1), h('span.grow', r.me ? 'Toi' : r.name, r.word && h('small', up(r.word))), h('span', plural(r.points, 'lettre')))));
const solo = kind => { const s = { kind, title: kind === 'jour' ? 'Tirage du jour' : 'Série', id: null, load: () => api('POST', '/long/' + kind, {}), send: (a, d) => api('POST', `/long/solo/${s.id}/${a}`, d) }; return s; };
// Une série relancée change d'identifiant : on suit celui de la dernière réponse.
const serie = () => { const s = solo('serie'), keep = async p => { const r = await p; s.id = r.id; return r; }; return { ...s, load: () => keep(s.load()), send: (a, d) => keep(s.send(a, d)), fresh: () => keep(api('POST', '/long/serie', { fresh: true })) }; };
const versus = id => ({ kind: 'duel', title: 'Battle', id, load: () => api('GET', '/long/duels/' + id), send: (a, d = {}) => api('POST', `/long/duels/${id}/${a}`, d) });

async function lobby(host, ctx) {
  async function draw() {
    const d = await api('GET', '/long'), t = d.daily, old = host.querySelector('.hslot'), slot = h('div.hslot', recent('long'));
    host.replaceChildren(ctx.page('Mot le plus long', { back: ctx.gamesOnly() ? '' : 'jeux' }, gameLevel(SELF, d.xp, true),
      d.duels.map(b => h('button.item.call', { onclick: () => ctx.go('long/battle/' + b.id) }, h('span.grow', h('b', b.state === 'active' ? `Battle en cours contre ${b.opponent.name}` : b.incoming ? `${b.opponent.name} te défie` : `Défi envoyé à ${b.opponent.name}`)), h('span', b.incoming && b.state === 'pending' ? 'Répondre' : 'Ouvrir'))),
      h('a.today2', { href: '#/long/jour' }, h('span.qtile', t && !t.live ? t.points : '9'), h('span.grow', h('small', new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })), h('b', 'Tirage du jour'), h('span', t && !t.live ? t.word ? `${up(t.word)}, ${t.points} lettres sur ${t.max}` : 'Aucun mot trouvé' : 'Neuf lettres, une minute, un seul essai')), h('span.btn.inv', t ? t.live ? 'Continuer' : 'Revoir' : 'Jouer')),
      d.board.length > 0 && [h('h2.sec', 'Classement du jour'), ranks(d.board)],
      h('h2.sec', 'À volonté'), h('section.card', h('p', 'Cinq tirages de neuf lettres, une minute chacun.'), h('button.btn.main.wide', { onclick: () => ctx.go('long/serie') }, icon('play'), d.serie ? `Reprendre la série au tirage ${d.serie.round}` : 'Jouer une série'),
        d.serie && h('div.lagain', h('button.btn', { onclick: () => confirmSheet('Recommencer une série ?', 'La série en cours sera abandonnée, et tu auras cinq nouveaux tirages.', 'Recommencer', async () => { await api('POST', '/long/serie', { fresh: true }); ctx.go('long/serie'); }) }, icon('shuffle'), 'Recommencer'),
          h('button.btn', { onclick: () => confirmSheet('Supprimer cette série ?', 'La série en cours sera perdue. Elle ne comptera pas dans tes résultats.', 'Supprimer', async () => { await api('DELETE', '/long/serie'); await draw(); }) }, icon('trash'), 'Supprimer'))),
      h('h2.sec', 'Battle'), d.opponents.length ? h('div.list', d.opponents.map(o => h('button.item', { onclick: act(async () => { const n = await api('POST', '/long/duels', { opponent: o.id }); ctx.go('long/battle/' + n.id); }) }, h('span.av', { class: o.online ? 'on' : '' }, o.name[0].toUpperCase()), h('span.grow', h('b', o.name), h('small', `${o.online ? 'En ligne. ' : ''}${o.won + o.lost ? `Toi ${o.won}, ${o.name} ${o.lost}` : 'Aucune battle ensemble'}`)), h('span.go2', 'Défier')))) : h('p.muted', 'Personne à défier pour l’instant : il faut partager un groupe avec un autre joueur.'),
      d.series > 0 && [h('h2.sec', 'Tes résultats'), h('div.figures.three', [[d.series, d.series > 1 ? 'séries' : 'série'], [d.record === null ? '–' : d.record + ' %', 'meilleure série'], [d.top.length, 'lettres, ton plus long mot']].map(([n, l]) => h('div', h('b', n), h('small', l))))], slot, h('p.muted', 'Mots tirés de Lexique 3, base ouverte du français.')));
  }
  await draw(); const again = () => draw().catch(() => {}), off = [ctx.on('duel', again), ctx.on('resume', again)]; return () => off.forEach(f => f());
}
export default {
  ...SELF, id: 'long', path: 'long', icon: 'letters', color: 'plum',
  render: (host, [a, id], ctx) => a === 'jour' ? play(host, ctx, solo('jour')) : a === 'serie' ? play(host, ctx, serie()) : a === 'battle' ? play(host, ctx, versus(id)) : lobby(host, ctx),
  place(d) { const b = d?.duels?.[0], t = d?.daily; return { art: clockArt(!!t, !!b), state: b ? 'challenge' : t ? null : 'daily', text: b ? b.state === 'active' ? `Battle en cours contre ${b.opponent.name}` : b.incoming ? `${b.opponent.name} te défie` : `Défi envoyé à ${b.opponent.name}` : t ? `Tirage du jour : ${t.points} lettres` : 'le tirage du jour t’attend', more: d?.days > 1 ? `${d.days} jours de suite` : null, action: b ? [b.state === 'active' ? 'Rejoindre' : b.incoming ? 'Répondre' : 'Voir le défi', 'long/battle/' + b.id] : t ? ['Jouer', 'long'] : ['Jouer', 'long/jour'] }; },
};
