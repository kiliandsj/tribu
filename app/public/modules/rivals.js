// Ce qu'ont fait les autres, montré une fois la manche ou la partie finie. Commun à tous les jeux de l'Arène.
import { h, plural } from '../ui.js';
const who = p => p.me ? 'Toi' : p.name, few = (l, n) => l.length <= n ? l : l.filter((p, i) => i < n - 1 || p.me).slice(0, n);
// Une manche : la réponse de chacun, ses points, et où il en est.
export const roundList = (l, total) => h('ol.ranks.rivals', few(l, 6).map(p => h('li', { class: p.me ? 'me' : '' }, h('span.grow', h('small', who(p)), h('b', p.text || '—'), p.note && h('small', p.note)), h('span.pts', h('b', `+${p.points}`), total && h('small', `${p.total} en tout`)))), l.length > 6 && h('li.muted', `Et ${plural(l.length - 6, 'autre joueur', 'autres joueurs')}`));
// Toutes les manches, à la fin.
export const roundsRecap = (v, name, top, foot) => h('div.stack', v.rounds.map((l, i) => h('section.card.manche', h('h3', `${name} ${i + 1}`), top(v.mine.results[i]), roundList(l), foot(v.mine.results[i]))));
// Lieu par lieu : une colonne par joueur.
export const grid = (players, rows, cell) => h('div.card.tablebox', h('table.duels', h('thead', h('tr', h('td'), players.map(p => h('th', { scope: 'col' }, who(p))))), h('tbody', rows.map((r, i) => h('tr', h('th', { scope: 'row' }, r), players.map(p => h('td', cell(p.cells[i]))))))));
