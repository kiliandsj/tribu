// Historique des parties : les dernières sur la page de chaque jeu, et tout sur une page commune.
import { h, api, icon } from '../ui.js';
const when = (t, short) => { const n = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return n === 0 ? 'Aujourd’hui' : n === 1 ? 'Hier' : new Date(t).toLocaleDateString('fr-FR', short ? { day: 'numeric', month: 'short' } : { weekday: 'long', day: 'numeric', month: 'long', ...(new Date(t).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) }); };
const hour = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const detail = m => m.rows ? h('div.hgrid', m.rows.map(r => h('div', [...r.w].map((c, i) => h('div.wc', { class: 'm' + r.m[i] }, h('span', c.toUpperCase())))))) : m.draws ? h('ul.hdraws', m.draws.map(d => h('li', h('b', d.letters.toUpperCase()), h('span', d.mine ? `Ton mot : ${d.mine}` : 'Aucun mot'), h('small', `Possible : ${d.best}`)))) : h('p', m.text);
function row(e, game, showGame, day) {
  const line = [h('span.dot', { class: e.good > 0 ? 'win' : e.good < 0 ? 'lose' : '' }), h('span.grow', h('b', e.title), h('small', [showGame && game?.name, e.text].filter(Boolean).join(' · '))), h('span.hside', e.xp && h('span.hx', `+${e.xp} XP`), h('small', day ? when(e.at, true) : hour(e.at)))], m = e.more;
  if (!m) return h('li.item', line); if (m.link) return h('li', h('a.item', { href: '#/' + m.link }, line, icon('next'))); if (m.href) return h('li', h('a.item', { href: m.href, target: '_blank', rel: 'noopener' }, line, icon('link')));
  return h('li', h('details', h('summary.item', line, icon('down')), h('div.hmore', detail(m))));
}
// Bloc « Dernières parties » d'un jeu ; reste vide tant que rien n'a été joué.
export function recent(id) {
  const box = h('div.stack'); api('GET', `/history/${id}/0`).then(({ list }) => { if (list.length) box.replaceChildren(h('h2.sec', 'Dernières parties', list.length > 5 && h('a.go2', { href: '#/historique/' + id }, 'Tout voir')), h('ul.list.hist', list.slice(0, 5).map(e => row(e, null, false, true)))); }).catch(() => {}); return box;
}
export const historyPage = games => async function render(host, [pick], ctx) {
  const list = games(), body = h('div.stack'), more = h('button.btn.wide', { hidden: true, onclick: () => load() }, 'Voir plus'), chips = h('div.chips.wrap'); let game = list.some(g => g.id === pick) ? pick : 'tous', next = 0, last = '', ul = null, turn = 0;
  async function load(fresh) {
    const my = fresh ? ++turn : turn; more.disabled = true; const r = await api('GET', `/history/${game}/${fresh ? 0 : next}`); more.disabled = false; if (my !== turn) return; if (fresh) { body.replaceChildren(); last = ''; }
    for (const e of r.list) { const d = when(e.at); if (d !== last) { last = d; ul = h('ul.list.hist'); body.append(h('h2.sec', d), ul); } ul.append(row(e, list.find(g => g.id === e.game), game === 'tous')); }
    if (fresh && !r.list.length) body.append(h('div.empty', h('h2', 'Aucune partie pour l’instant'), h('p', 'Tes parties terminées apparaîtront ici.'))); next = r.next; more.hidden = !next;
  }
  const draw = () => chips.replaceChildren(...[{ id: 'tous', name: 'Tous' }, ...list].map(g => h('button.chip', { 'aria-pressed': String(g.id === game), onclick: () => { game = g.id; history.replaceState(null, '', '#/historique/' + game); draw(); load(true).catch(() => {}); } }, g.name)));
  draw(); host.append(ctx.page('Historique', { back: ctx.gamesOnly() ? '' : 'jeux' }, list.length > 1 && chips, body, more)); await load(true);
};
