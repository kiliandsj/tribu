// L'espace Jeux : un seul encart sur l'accueil, et ici tous les jeux accessibles à la personne.
import { h, api, ibtn, icon } from '../ui.js';
import { monument, arenaPlace } from './arena.js';
import { band, gameLevel } from './progress.js';
import { levelOf, rankOf, RANKS } from '../shared/levels.js';
import { moment, sky, snow, crest, wheelArt, plotArt } from '../scene.js';

const rank = p => p.state === 'progress' ? 1 : p.state === 'daily' ? 2 : 3;
// Résumé pour l'encart de l'accueil : d'abord l'Arène, puis les parties en cours.
export function gamesPlace(games, data) {
  const all = games.map(g => ({ g, p: g.place(data[g.id]) })).sort((a, b) => rank(a.p) - rank(b.p)), top = all[0], live = top && rank(top.p) < 3, call = arenaPlace(data.arena);
  const l = data.xp && levelOf(data.xp.xp);
  return { more: l && `${RANKS[rankOf(l)][1]}, niveau ${l}`, art: wheelArt(games.length, !!call), text: call ? call.text : live ? `${top.g.name} : ${top.p.text}` : games.length > 1 ? `${games.length} jeux` : games[0].name, action: call ? call.action : live ? top.p.action : ['Jouer', 'jeux'] };
}
export const gamesHub = games => async function render(host, _, ctx) {
  const root = ctx.gamesOnly(); // la personne n'a que des jeux : cet écran est son accueil
  async function draw() {
    let data = {}; try { data = await api('GET', '/home'); ctx.store.set('home', data); } catch (e) { if (!e.offline) throw e; data = ctx.store.get('home') || {}; }
    const at = moment(), list = games(), log = data.xp?.xp > 0 && h('a.histlink', { href: '#/historique', 'aria-label': 'Historique' }, icon('list'), h('span', 'Historique')), tools = h('div.row', log, root && ctx.me.admin && ibtn('users', 'Gestion des accès', () => ctx.go('gestion')), root && ibtn('gear', 'Mon compte', () => ctx.go('compte')));
    host.replaceChildren(h('main.scene.gameland', { class: at.phase + ' ' + at.season }, sky(at), at.season === 'winter' && snow(),
      root ? h('header.hello', h('div', h('h1', ctx.greet(at)), h('p', 'À quoi joue-t-on ?')), tools) : h('header.hello', h('div.titled', ibtn('back', 'Retour', () => ctx.go('')), h('h1', 'Jeux')), tools),
      band(data.xp),
      h('div.ground', { class: data.arena ? 'witharena' : '' }, crest(1), monument(data.arena), h('div.lots', list.map(g => { const p = g.place(data[g.id]); return h('article.lot', { css: { '--c': `var(--${g.color})` } }, h('a.build', { href: '#/' + g.path, 'aria-label': g.name, tabindex: -1 }, p.art), h('div.sign', h('a', { href: '#/' + g.path }, h('h2', g.name), h('p', p.text), p.more && h('small', p.more), data.xp && gameLevel(g, data.xp.games[g.id])), h('a.btn.main', { href: '#/' + p.action[1] }, p.action[0]))); }),
        h('article.lot.free', h('div.build', plotArt()), h('p', 'Terrain libre pour le prochain jeu'))))));
  }
  document.body.classList.add('outside'); await draw();
  const again = () => draw().catch(() => {}), off = [ctx.on('arena', again), ctx.on('resume', again)]; return () => off.forEach(f => f());
};
