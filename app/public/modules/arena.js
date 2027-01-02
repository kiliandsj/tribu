// L'Arène : les parties à plusieurs. Une décision par écran : ouvrir ou rejoindre, choisir qui, choisir quoi, jouer.
import { h, api, icon, ibtn, act, sheet, confirmSheet, toast, oops, clock, plural } from '../ui.js';
import { fullscreen } from '../play.js';
import { gainCard, confetti } from './progress.js';
import { arenaArt } from '../scene.js';

const nth = n => n === 1 ? '1er' : n + 'e', face = (n, o = {}) => h('span.token', { class: (o.online === false ? 'away ' : '') + (o.cls || '') }, n[0].toUpperCase());
const names = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' et ' + l.at(-1);
const asks = new Map(); // invitations affichées en haut de l'écran
const world = on => { document.body.classList.toggle('arena', on); };
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

// Monument dans l'espace Jeux : rien d'autre que son nom, sauf si on t'y attend.
export function monument(a) {
  if (!a) return null; const inv = a.invites[0], live = a.room?.live;
  return h('a.monument', { href: live ? '#/arene/partie/' + live : '#/arene', class: inv || live ? 'lit' : '' }, arenaArt(inv || live || a.room), h('span.plate', h('b', 'L’Arène'), h('span', live ? 'Ta partie t’attend' : inv ? `${inv.host} t’y attend` : a.room ? 'Ton salon est ouvert' : a.here ? `${plural(a.here, 'personne')} en ligne` : 'Jouer à plusieurs')));
}
export const arenaPlace = a => a && (a.room?.live ? { text: 'Arène : ta partie t’attend', action: ['Rejoindre', 'arene/partie/' + a.room.live] } : a.invites.length ? { text: `${a.invites[0].host} t’attend dans l’Arène`, action: ['Répondre', 'arene'] } : null);

// ---- Choix des joueurs ----
function pickPeople(people, label, done, guest) {
  const on = new Set(), b = h('button.btn.main.wide', { disabled: true, onclick: act(async () => { await done([...on]); d.close(); }) }, label(0));
  const toggle = p => e => { on.has(p.id) ? on.delete(p.id) : on.add(p.id); tell(); }, tell = () => { [...crew.children].forEach((b, i) => b.setAttribute('aria-pressed', String(on.has(people[i].id)))); every.textContent = on.size === people.length ? 'Personne' : 'Tout le monde'; b.disabled = !on.size; b.textContent = label(on.size); };
  const every = h('button.chip.every', { onclick: () => { const all = on.size === people.length; people.forEach(p => all ? on.delete(p.id) : on.add(p.id)); tell(); } }, 'Tout le monde');
  const crew = h('div.crew.pick', { class: people.length > 8 ? 'many' : '' }, people.map(p => h('button', { 'aria-pressed': 'false', onclick: toggle(p) }, face(p.name, p), h('b', p.name), h('small', p.guest ? p.online ? 'Invité' : 'Absent' : p.online ? 'En ligne' : 'Absent'))));
  const d = sheet('Qui vient ?', people.length > 3 && every, people.length ? crew : h('p', guest ? 'Personne d’autre n’est là pour l’instant.' : 'Personne à inviter pour l’instant. Il faut partager un groupe avec quelqu’un qui a accès aux jeux.'), people.length > 0 && b); d.classList.add('arenasheet'); return d;
}

// ---- Entrée et salon ----
async function lounge(host, ctx, games) {
  let d, dead = false, last = ''; const of = id => games.find(g => g.id === id), post = (a, b) => api('POST', `/arena/rooms/${d.room.id}/${a}`, b), page = (title, ...k) => h('main.page.arenapage', h('header.bar', ibtn('back', 'Retour', () => ctx.go(ctx.gamesOnly() ? '' : 'jeux'), 'back'), h('h1', title)), ...k);
  const join = r => act(async () => { await api('POST', `/arena/rooms/${r.id}/join`); await load(); });
  // Qui est là, dès l'entrée : on touche ceux qu'on veut inviter, et le salon s'ouvre avec eux.
  const chosen = new Set();
  function entry() {
    const inv = d.invites, open = async l => { await api('POST', '/arena/rooms', { people: l }); chosen.clear(); await load(); }, here = d.people.filter(p => p.online); for (const id of chosen) if (!here.some(p => p.id === id)) chosen.delete(id);
    const go = h('button.btn.wide', { class: inv.length ? '' : 'main', onclick: act(async () => { if (chosen.size) await open([...chosen]); else pickPeople(d.people, n => n ? `Inviter ${plural(n, 'personne')}` : 'Choisis au moins une personne', open, ctx.me.guest); }) }), tell = () => { go.textContent = chosen.size ? `Inviter ${chosen.size > 2 ? plural(chosen.size, 'personne') : names(here.filter(p => chosen.has(p.id)).map(p => p.name))}` : 'Ouvrir un salon'; }; tell();
    const around = d.people.length > 0 && h('section.around', h('h2', here.length ? 'En ligne' : 'Personne en ligne pour l’instant'), here.length > 0 && h('div.crew.pick', { class: here.length > 6 ? 'many' : '' }, here.map(p => h('button', { 'aria-pressed': String(chosen.has(p.id)), onclick: e => { chosen.has(p.id) ? chosen.delete(p.id) : chosen.add(p.id); e.currentTarget.setAttribute('aria-pressed', String(chosen.has(p.id))); tell(); } }, face(p.name, p), h('b', p.name), p.guest && h('small', 'Invité')))), ctx.me.hidden && h('p.muted', 'Les autres ne voient pas que tu es là.'));
    return page('L’Arène', h('div.amphi', arenaArt(true)), inv.length ? inv.map(r => h('section.call2', h('h2', `${r.host} t’attend`), h('div.row', h('button.btn', { onclick: act(async () => { await api('POST', `/arena/rooms/${r.id}/decline`); await load(); }) }, 'Pas maintenant'), h('button.btn.main', { onclick: join(r) }, 'Entrer')))) : h('p.lead', 'Un salon, tes amis, et vous enchaînez les jeux.'), around,
      go,
      d.stats.played > 0 && h('details.quiet', h('summary', 'Mon palmarès', icon('down')), h('div.figures.three', [[d.stats.played, d.stats.played > 1 ? 'parties' : 'partie'], [d.stats.won, d.stats.won > 1 ? 'victoires' : 'victoire'], [d.stats.beaten, d.stats.beaten > 1 ? 'adversaires battus' : 'adversaire battu']].map(([n, l]) => h('div', h('b', n), h('small', l))))));
  }
  function chooseGame() {
    const r = d.room, s = sheet('À quoi joue-t-on ?', h('div.pickgame', r.games.filter(g => of(g.id)).map(g => { const x = of(g.id), no = g.without.length; return h('button', { 'aria-pressed': String(g.id === r.game), disabled: !!no, css: { '--c': `var(--${x.color})` }, onclick: act(async () => { await post('choose', { game: g.id, choice: g.id === r.game ? r.choice : g.first }); await load(); s.close(); }) }, icon(x.icon), h('span', h('b', x.name), h('small', no ? `Pas d’accès : ${names(g.without)}` : x.arena.say))); }))); s.classList.add('arenasheet');
  }
  // Les réglages de la partie : d'abord quoi, puis comment. Chaque choix est enregistré aussitôt.
  function tune() {
    const box = h('div'), dlg = sheet('Régler la partie', box, h('button.btn.main.wide', { onclick: () => dlg.close() }, 'C’est bon')); dlg.classList.add('arenasheet');
    const row = (name, l, now, pick) => l.length > 1 && h('div.setrow', h('b', name), h('div.chips.wrap', l.map(([v, t]) => h('button.chip', { 'aria-pressed': String(v === now), onclick: act(async () => { if (v !== now) { await pick(v); await load(); paint(); } }) }, t))));
    const paint = () => {
      const r = d.room, g = r?.games.find(g => g.id === r.game); if (!g) { dlg.close(); return; } const c = g.choices, cur = c.find(x => x[0] === r.choice) || c[0], set = (choice, set) => post('choose', { game: r.game, choice, set }), uniq = l => [...new Set(l)].map(x => [x, x]), first = f => c.find(f)[0], same = c.filter(x => x[2] === cur[2]), near = same.filter(x => x[3] === cur[3]), kind = x => x[3].includes(' : ') ? x[3].split(' : ')[0] : 'Régions et départements';
      box.replaceChildren(...[...(cur[2] ? [row('Thème', uniq(c.map(x => x[2])), cur[2], t => set(first(x => x[2] === t))), row('Quoi', uniq(same.map(x => kind(x))), kind(cur), k => set(same.find(x => kind(x) === k)[0])), row('Où', uniq(same.filter(x => kind(x) === kind(cur)).map(x => x[3])).map(([z]) => [z, z.split(' : ').at(-1)]), cur[3], z => set((same.find(x => x[3] === z && x[4] === cur[4]) || same.find(x => x[3] === z))[0])), row('Combien', near.map(x => [x[0], x[4]]), cur[0], v => set(v))] : [row(r.game === 'word' ? 'Longueur du mot' : 'Niveau', c, cur[0], v => set(v))]), ...r.settings.map(o => row(o.name, o.values, o.value, value => set(cur[0], { id: o.id, value })))].filter(Boolean));
    };
    paint();
  }
  function room() {
    const r = d.room, g = r.games.find(g => g.id === r.game), x = of(r.game), here = r.seats.filter(s => s.state === 'in'), ready = here.filter(s => s.online || s.me).length, scored = r.played > 0, top = Math.max(...here.map(s => s.points));
    const seats = [...r.seats].sort((a, b) => scored ? b.points - a.points : 0);
    return h('main.page.arenapage', h('header.bar', ibtn('back', 'Quitter le salon', () => confirmSheet('Quitter le salon ?', here.length > 1 ? 'Les autres peuvent continuer sans toi.' : 'Le salon sera fermé.', 'Quitter', async () => { await post('leave'); d.room = null; ctx.go(ctx.gamesOnly() ? '' : 'jeux'); }), 'back'), h('h1', r.mine ? 'Ton salon' : `Salon de ${r.host}`), ibtn('plus', 'Inviter', () => pickPeople(d.people.filter(p => !r.seats.some(s => s.id === p.id)), n => n ? `Inviter ${plural(n, 'personne')}` : 'Choisis au moins une personne', async l => { await post('invite', { people: l }); await load(); }, ctx.me.guest))),
      h('div.crew.ring', { class: seats.length > 8 ? 'many' : '' }, seats.map(s => h('div', { class: s.state === 'invited' ? 'soon' : '' }, face(s.name, { online: s.state === 'in' && (s.online || s.me), cls: scored && s.points === top && s.state === 'in' && top ? 'lead' : '' }), h('b', s.me ? 'Toi' : s.name), h('small', s.state === 'invited' ? 'Invité' : !s.online && !s.me ? 'Absent' : scored ? plural(s.points, 'point') : s.host ? 'Hôte' : 'Prêt')))),
      r.match ? h('section.stagecard', h('h2', 'Partie en cours'), r.match.playing ? h('button.btn.main.wide', { onclick: () => ctx.go('arene/partie/' + r.match.id) }, 'Rejoindre') : h('p', 'Tu joueras la prochaine.'))
        : h('section.stagecard', h('div.gamepick', icon(x?.icon || 'dice'), h('span.grow', h('b', x?.name || 'Jeu'), h('small', x?.arena.say || '')), r.mine && h('button.link', { onclick: chooseGame }, 'Changer')),
          r.mine ? [h('div.setline', r.brief && h('p.brief', r.brief), h('button.btn.wide', { onclick: tune }, icon('gear'), 'Régler la partie')), h('button.btn.main.wide.launch', { disabled: ready < 2, onclick: act(async () => { await post('start'); }) }, ready < 2 ? 'En attente d’un adversaire' : `Lancer à ${ready}`)] : [r.brief && h('p.brief', r.brief), h('p.lead', `${r.host} va lancer la partie.`)]));
  }
  function draw() { if (dead) return; const key = JSON.stringify([d.room, d.invites, d.stats, d.room ? 0 : d.people]); if (key === last) return; last = key; host.replaceChildren(d.room ? room() : entry()); }
  async function load() { d = await api('GET', '/arena'); draw(); }
  asks.forEach(t => t.remove()); asks.clear(); world(true); await load(); const again = () => load().catch(() => {}), tick = setInterval(() => !document.hidden && again(), 5000), off = [ctx.on('arena', e => { if (e.room && d.room?.id === e.room.id) { d.room = e.room; draw(); } else again(); }), ctx.on('resume', again)];
  return () => { dead = true; clearInterval(tick); off.forEach(f => f()); };
}

// ---- Partie ----
async function match(host, id, ctx, games) {
  let v, skew = 0, ui, fs, shown = '', asked = 0, dead = false, over = false, waiting, late = 0; const now = () => Date.now() + skew, main = h('main.game'), time = h('span.time'), go = h('p.tminus', '');
  const send = async (a, b) => { const r = await api('POST', `/arena/match/${id}/${a}`, b); apply(r.match); return r.reply; }, load = async () => apply(await api('GET', '/arena/match/' + id));
  function apply(n) { if (dead || (v && n.now < v.now)) return; v = n; skew = n.now - Date.now(); draw().catch(oops); }
  const row = p => h('li', { class: (p.me ? 'me' : '') + (p.left ? ' out' : '') }, h('b', p.left ? '–' : p.place), h('span.grow', p.me ? 'Toi' : p.name, (p.left || p.note) && h('small', p.left ? 'Parti' : p.note)), h('span', p.value));
  // En jeu, rien sur les autres : chacun est à sa partie. L'hôte garde seulement de quoi l'arrêter.
  const halt = ibtn('flag', 'Terminer la partie', () => confirmSheet('Terminer la partie ?', 'Elle s’arrête pour tout le monde, avec les scores actuels.', 'Terminer', () => send('stop'))); halt.hidden = true;
  const quit = () => over ? ctx.go('arene') : confirmSheet('Quitter la partie ?', 'Les autres continuent sans toi, et tu termines dernier.', 'Quitter', async () => { await send('leave'); ctx.go('arene'); });
  async function draw() {
    if (v.left && !over) { ctx.go('arene'); return; }
    const phase = v.state === 'play' && v.done ? 'done' : v.state;
    if (phase === 'count' && shown !== phase) { shown = phase; world(true); host.replaceChildren(h('main.page.arenapage.count', h('p.lead', `${games.find(g => g.id === v.game)?.name || ''}, ${v.choice[0].toLowerCase() + v.choice.slice(1)}`), go, v.names.length > 6 ? h('p.lead', `${v.names.length} joueurs`) : h('div.crew.ring', v.names.map(n => h('div', face(n), h('b', n === ctx.me.name ? 'Toi' : n)))))); }
    if (v.state === 'play') {
      if (!ui) { const g = games.find(g => g.id === v.game); if (!g) { ctx.go('arene'); return; } shown = 'open'; ui = {}; world(false); fs = fullscreen(ctx); ui = await g.arena.open({ v, send: b => send('play', b), now, host: () => host }); if (dead) return; main.className = 'game inarena ' + (ui.cls || ''); main.replaceChildren(h('header.gamebar', ibtn('back', 'Quitter la partie', quit), h('div.gt', h('b', g.name)), time, halt, fs.button[0]), ...ui.nodes); host.replaceChildren(main); }
      if (!ui.update) return; ui.update(v.mine, v); halt.hidden = !v.host;
      if (phase === 'done' && !waiting) { waiting = h('div.resting'); setTimeout(() => !dead && !over && ui.side.replaceChildren(waiting), ui.pause || 0); }
      if (waiting) { const l = v.board.filter(p => !p.done && !p.left); waiting.replaceChildren(h('h2', 'Terminé'), h('p', l.length > 3 ? `${l.length} joueurs n’ont pas fini.` : l.length ? `${names(l.map(p => p.name))} ${l.length > 1 ? 'jouent' : 'joue'} encore.` : 'Calcul du classement…'), h('ol.ranks', v.board.filter((p, i) => i < 5 || p.me).map(row))); }
    }
    if (v.state === 'over' && !over) { over = true; const wait = shown === '' || !ui?.update ? 0 : ui.pause || 0; if (ui?.update) ui.update(v.mine, v); setTimeout(() => !dead && result(), wait); }
    // Les réponses des autres arrivent juste après la fin de la manche, une fois les derniers envois reçus.
    if (v.state === 'play' && v.mine.phase === 'recap' && !v.turn && !late) late = setTimeout(() => { late = 0; if (!dead && !over) load().catch(() => {}); }, 700);
    beat();
  }
  function result() {
    document.querySelectorAll('dialog').forEach(d => d.close()); ui?.stop?.(); fs?.off(); fs = null; document.body.classList.remove('immersive', 'day', 'dark'); world(true);
    const me = v.board.find(p => p.me), n = v.board.length, won = me.place === 1 && me.beaten > 0, g = games.find(g => g.id === v.game), tops = v.board.filter(p => !p.left).slice(0, 3), pod = tops.length > 1 ? [tops[1], tops[0], tops[2]].filter(Boolean) : tops;
    host.replaceChildren(h('main.page.arenapage.final', h('header.bar', ibtn('back', 'Retour au salon', () => ctx.go('arene'), 'back'), h('h1', '')), won && !calm() && confetti(),
      h('h2.verdict', me.left ? 'Partie quittée' : won ? 'Tu gagnes' : me.beaten === 0 && n > 1 && v.board.some(p => p.place === 1 && p.me) ? 'Égalité' : `Tu termines ${nth(me.place)}`),
      h('div.podium', pod.map(p => h('div', { class: `p${Math.min(3, p.place)}` + (p.me ? ' me' : '') }, face(p.name), h('b', p.me ? 'Toi' : p.name), h('span.step', h('strong', p.place), h('small', p.value))))),
      v.gain && gainCard(g, v.gain, true), h('button.btn.main.wide', { onclick: () => ctx.go('arene') }, v.open ? 'Retour au salon' : 'Retour à l’Arène'),
      n > 1 && [h('h2.sec', 'Les résultats de chacun'), h('ol.ranks', v.board.map(row))], g?.arena.recap && [h('h2.sec', g.arena.recapName), g.arena.recap(v.mine, v)]));
  }
  function beat() {
    if (!v || dead) return;
    if (v.state === 'count') { const s = Math.max(1, Math.ceil((v.startAt - now()) / 1000)); if (go.textContent !== String(s)) { go.textContent = s; go.classList.remove('hit'); void go.offsetWidth; go.classList.add('hit'); } if (now() >= v.startAt) ask(); }
    else if (v.state === 'play') { if (ui?.update && !ui.ownTime) time.textContent = clock((now() - v.startAt) / 1000); ui?.tick?.(); if (now() > v.until + 400 || (ui?.due && ui.due())) ask(); }
  }
  const ask = () => { if (Date.now() - asked > 600) { asked = Date.now(); load().catch(() => {}); } };
  try { await load(); } catch (e) { if (e.status === 404) { ctx.go('arene'); return; } throw e; }
  const tick = setInterval(beat, 100), key = e => { if (ui?.key && !over && !v.done && !document.querySelector('dialog')) ui.key(e); }; document.addEventListener('keydown', key);
  const off = [ctx.on('match', e => String(e.match.id) === id && apply(e.match)), ctx.on('resume', () => load().catch(() => {}))];
  return () => { dead = true; clearInterval(tick); document.removeEventListener('keydown', key); off.forEach(f => f()); ui?.stop?.(); fs?.off(); };
}
export const arenaPage = games => (host, [a, id], ctx) => a === 'partie' && id ? match(host, id, ctx, games().filter(g => g.arena)) : lounge(host, ctx, games().filter(g => g.arena));

// Invitations et départs, où que l'on soit dans l'application.
export function onArena(ctx, d) {
  if (d.gone) { asks.get(d.gone)?.remove(); asks.delete(d.gone); } if (d.say) toast(d.say);
  if (d.start && !document.hidden) ctx.go('arene/partie/' + d.start);
  if (d.invite && !location.hash.startsWith('#/arene')) { asks.get(d.invite.id)?.remove(); asks.set(d.invite.id, toast(`${d.invite.host} t’attend dans l’Arène`, { ms: 6e4, action: 'Entrer', onaction: act(async () => { await api('POST', `/arena/rooms/${d.invite.id}/join`); ctx.go('arene'); }) })); }
}
