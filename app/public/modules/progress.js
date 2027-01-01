// Niveaux, rangs, succès : la page Progression et les éléments affichés dans les jeux.
import { h, api, icon, sheet, fold } from '../ui.js';
import { svg } from '../scene.js';
import { progress, levelOf, rankOf, titleOf, RANKS } from '../shared/levels.js';

const num = n => Math.round(n).toLocaleString('fr-FR');
// ---- Médaillons des rangs : une graine qui devient forêt, montagne, puis étoile ----
export function rankArt(i, off) {
  const tree = (x, y, s, c = 0) => `<g transform="translate(${x} ${y}) scale(${s})"><path class="rk-b" d="M-3 0L-2-22H2L3 0Z"/><circle class="rk-l${c}" cy="-34" r="15"/><circle class="rk-l${c + 1}" cx="-10" cy="-25" r="10"/><circle class="rk-l${c + 1}" cx="10" cy="-25" r="10"/></g>`;
  const fir = (x, y, s, c = 0) => `<g transform="translate(${x} ${y}) scale(${s})"><path class="rk-b" d="M-2 0V-10H2V0Z"/><path class="rk-l${c}" d="M0-52L13-28H8L16-8H-16L-8-28H-13Z"/></g>`;
  const star = (x, y, r) => `<path class="rk-s" d="${Array.from({ length: 10 }, (_, k) => { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? r * .45 : r; return `${k ? 'L' : 'M'}${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`; }).join('')}Z"/>`;
  const hill = '<path class="rk-h" d="M0 72Q50 58 100 72V100H0Z"/>', soil = '<path class="rk-h" d="M0 60Q50 52 100 60V100H0Z"/><path class="rk-e" d="M0 68Q50 60 100 68V100H0Z"/>', leaf = (x, y, r, s) => `<path class="rk-l0" transform="translate(${x} ${y}) rotate(${r}) scale(${s})" d="M0 0C2-12 12-17 24-15C23-4 13 3 0 0Z"/>`;
  const art = [
    soil + '<ellipse class="rk-g" cx="50" cy="77" rx="10" ry="7" transform="rotate(-18 50 77)"/><path class="rk-t" d="M53 71Q56 64 52 57"/>',
    soil + '<path class="rk-t" d="M50 66Q48 52 50 40"/>' + leaf(50, 42, 0, .95) + '<g transform="translate(100 0) scale(-1 1)">' + leaf(50, 48, 8, .8) + '</g>',
    hill + '<path class="rk-b" d="M46 74L48 60H52L54 74Z"/><circle class="rk-l1" cx="36" cy="56" r="13"/><circle class="rk-l1" cx="64" cy="56" r="13"/><circle class="rk-l0" cx="50" cy="48" r="16"/>',
    hill + tree(50, 78, 1.15),
    hill + '<path class="rk-b" d="M41 82Q46 66 45 50H55Q54 66 59 82Z"/><circle class="rk-l1" cx="27" cy="46" r="15"/><circle class="rk-l1" cx="73" cy="46" r="15"/><circle class="rk-l0" cx="38" cy="33" r="17"/><circle class="rk-l0" cx="62" cy="33" r="17"/><circle class="rk-l1" cx="50" cy="44" r="17"/>',
    hill + tree(24, 76, .8, 1) + tree(77, 77, .85, 1) + tree(50, 84, 1.05),
    '<path class="rk-f" d="M0 62Q30 44 60 56T100 50V100H0Z"/>' + fir(14, 70, .8, 1) + fir(36, 66, .85, 1) + fir(62, 67, .9, 1) + fir(86, 70, .85, 1) + hill + fir(24, 86, 1) + fir(75, 88, 1.05) + fir(50, 90, 1.15),
    '<path class="rk-m2" d="M-6 84L28 36L62 84Z"/><path class="rk-m" d="M16 88L58 20L104 88Z"/><path class="rk-n" d="M58 20L72 41L65 38L58 45L51 37L45 41Z"/><path class="rk-n" d="M28 36L36 47L28 45L20 47Z"/>' + hill + fir(18, 84, .5) + fir(82, 85, .55) + fir(70, 87, .45),
    [[18, 24], [80, 20], [86, 46], [12, 50], [30, 12]].map(([x, y]) => `<circle class="rk-s" cx="${x}" cy="${y}" r="1.600"/>`).join('') + '<circle class="rk-o" cx="50" cy="40" r="30"/>' + star(50, 40, 24) + hill + fir(20, 84, .45) + fir(78, 85, .5) + fir(66, 88, .4),
  ][i];
  return svg(`<svg class="rank r${i}${off ? ' off' : ''}" viewBox="0 0 100 100" aria-hidden="true"><clipPath id="rk"><circle cx="50" cy="50" r="46"/></clipPath><circle class="rk-sky" cx="50" cy="50" r="46"/><g clip-path="url(#rk)">${art}</g><circle class="rk-ring" cx="50" cy="50" r="47"/></svg>`);
}
const bar = (part, from) => { const i = h('i', { css: { width: (from ?? part) * 100 + '%' } }); if (from !== undefined) requestAnimationFrame(() => setTimeout(() => { i.style.width = part * 100 + '%'; }, 120)); return h('div.xpbar', i); };
const medal = (ic, off) => h('span.medal2', { class: off ? 'off' : '' }, icon(ic));

// Bandeau de l'espace Jeux
export function band(xp) {
  if (!xp) return null; const p = progress(xp.xp), r = rankOf(p.level);
  return h('a.band', { href: '#/progression' }, rankArt(r), h('span.grow', h('b', RANKS[r][1]), h('span', `Niveau ${p.level}`), bar(p.part), h('small', [xp.week > 0 && `${num(xp.week)} XP cette semaine`, xp.days > 1 && `${xp.days} jours de suite`].filter(Boolean).join(', ') || 'Voir ma progression')));
}
// Niveau dans un jeu : sur sa carte et en tête de sa page
export const gameLevel = (g, xp = 0, link) => { const p = progress(xp); return h(link ? 'a.glevel.big' : 'div.glevel', link ? { href: '#/progression' } : {}, h('span', h('b', `Niveau ${p.level}`), ` ${titleOf(g.titles, p.level)}`), bar(p.part), link && h('small', `${num(p.span - p.into)} XP avant le niveau ${p.level + 1}`)); };

// Gain affiché à la fin d'une partie
export function gainCard(g, gain, brief) { // brief : le calcul des XP ne s'ouvre qu'au toucher
  if (!gain) return null;
  const a = progress(gain.before.game), b = progress(gain.after.game), up = b.level > a.level, all = [levelOf(gain.before.all), levelOf(gain.after.all)], n = h('b.xpn', '+0 XP');
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, t0 = performance.now(), D = calm ? 1 : 700;
  const count = t => { const k = Math.min(1, Math.max(0, (t - t0) / D)); n.textContent = `+${num(gain.xp * (1 - (1 - k) ** 3))} XP`; if (k < 1) requestAnimationFrame(count); }; requestAnimationFrame(count);
  if (gain.rankUp) setTimeout(() => rankSheet(all[1]), calm ? 0 : 900);
  const lines = gain.lines.length > 1 ? gain.lines.map(([l, x]) => `${l} ${x > 0 ? '+' : '−'}${Math.abs(x)}`).join(', ') : '';
  const top = [h('div.gtop', n, h('span', up ? h('strong', `Niveau ${b.level} atteint`) : `${g.name}, niveau ${b.level}`)), bar(b.part, up ? 0 : a.part)];
  return h('div.gain', { class: up ? 'up2' : '', role: 'status' }, up && !calm && confetti(), brief && lines ? h('details', h('summary', top), h('small', lines)) : [top, lines && h('small', lines)],
    up && titleOf(g.titles, b.level) !== titleOf(g.titles, a.level) && h('p', `Nouveau titre : ${titleOf(g.titles, b.level)}`), all[1] > all[0] && !gain.rankUp && h('p', `Niveau général ${all[1]}`),
    gain.badges.map(x => h('div.won', medal(x.icon), h('span', h('b', x.name), h('small', `Succès débloqué, +${x.xp} XP`)))));
}
export const confetti = () => h('div.confetti', { 'aria-hidden': 'true' }, Array.from({ length: 26 }, (_, i) => h('i', { class: 'k' + i % 5, css: { '--x': ((i * 53) % 100) - 50 + '%', left: (i * 37) % 100 + '%', '--r': (i * 71) % 360 + 'deg', '--w': (i % 7) * 40 + 'ms' } })));
function rankSheet(level) { const r = rankOf(level), d = sheet('Nouveau rang', h('div.newrank', confetti(), rankArt(r), h('h3', RANKS[r][1]), h('p', `Tu atteins le niveau ${level}.${RANKS[r + 1] ? ` Prochain rang, ${RANKS[r + 1][1]}, au niveau ${RANKS[r + 1][0]}.` : ' C’est le rang le plus haut.'}`), h('button.btn.main', { onclick: () => d.close() }, 'Continuer'))); }

// ---- Page Progression ----
export const progressPage = games => async function render(host, _, ctx) {
  const d = await api('GET', '/progress'), list = games(), p = progress(d.xp), r = rankOf(p.level), next = RANKS[r + 1], name = g => list.find(x => x.id === g)?.name || 'Tous les jeux', got = d.badges.filter(b => b.at).length;
  const road = h('ol.road', RANKS.map(([l, n], i) => h('li', { class: i === r ? 'on' : '', 'aria-current': i === r && 'step' }, rankArt(i, i > r), h('b', n), h('small', `Niveau ${l}`))));
  const badge = b => h('div.badge', { class: b.at ? '' : 'off' }, medal(b.icon, !b.at), h('span', h('b', b.name), h('small', b.desc), !b.at && b.goal > 1 && h('small.count', bar(b.n / b.goal), `${num(b.n)} / ${num(b.goal)}`)), h('em', `+${b.xp}`));
  const near = d.badges.filter(b => !b.at).sort((a, b) => b.n / b.goal - a.n / a.goal).slice(0, 3);
  const panes = { // une question par volet : où j'en suis, et les autres, et que viser
    moi: () => [h('section.hero', rankArt(r), h('div.grow', h('h2', RANKS[r][1]), h('p', `Niveau ${p.level}`), bar(p.part, 0), h('small', `${num(p.span - p.into)} XP avant le niveau ${p.level + 1}`))),
      h('div.figures.three', [[num(d.xp), 'XP en tout'], [num(d.week), 'cette semaine'], [d.days, d.days > 1 ? 'jours de suite' : 'jour de suite']].map(([n, l]) => h('div', h('b', n), h('small', l)))),
      h('h2.sec', 'Par jeu', h('a.go2', { href: '#/historique' }, 'Mes parties')), h('div.pergame', list.map(g => { const q = progress(d.games[g.id] || 0); return h('a.pg', { href: '#/' + g.path, css: { '--c': `var(--${g.color})` } }, h('span.lv', q.level), h('span.grow', h('b', g.name), h('span', titleOf(g.titles, q.level)), bar(q.part))); })),
      h('details.quiet', { ontoggle: () => { road.scrollLeft = Math.max(0, road.children[r].offsetLeft - road.offsetLeft - road.clientWidth / 2 + 50); } }, h('summary', next ? `Prochain rang : ${next[1]}, au niveau ${next[0]}` : 'Tous les rangs', icon('down')), road),
      h('details.quiet.rules', h('summary', 'Comment gagner des XP', icon('down')), h('div.card', h('p', 'Environ 10 XP par minute dans tous les jeux, pour que chacun puisse jouer à son préféré.'),
        list.map(g => h('details', h('summary', g.name), h('dl', d.rules.games[g.id].map(([l, x]) => [h('dt', l), h('dd', typeof x === 'number' ? x + ' XP' : x)])))), h('dl', h('dt', 'Première partie du jour'), h('dd', `+${d.rules.first} XP`), d.rules.second > 0 && [h('dt', 'Deuxième jeu différent'), h('dd', `+${d.rules.second} XP`)])))],
    tous: () => [h('h2.sec', 'Cette semaine', h('small', 'Remise à zéro chaque lundi')), fold(h('ol.ranks', d.board.map((o, i) => { const l = levelOf(o.xp); return h('li', { class: o.me ? 'me' : '' }, h('b', i + 1), rankArt(rankOf(l)), h('span.grow', o.me ? 'Toi' : o.name, h('small', `${RANKS[rankOf(l)][1]}, niveau ${l}`)), h('span', `${num(o.week)} XP`)); })), 10)],
    succes: () => [near.length > 0 && [h('h2.sec', 'À ta portée'), h('div.badges', near.map(badge))], h('h2.sec', 'Tous les succès', h('small', `${got} sur ${d.badges.length}`)),
      [...list.map(g => g.id), ''].map(g => { const l = d.badges.filter(b => b.game === g).sort((a, b) => !!b.at - !!a.at); return l.length > 0 && h('details.shelf', h('summary', h('b', name(g)), h('span', `${l.filter(b => b.at).length} / ${l.length}`), icon('down')), h('div.badges', l.map(badge))); })],
  };
  const box = h('div.stack'), tabs = h('div.tabs.three', [['moi', 'Toi'], ['tous', 'Classement'], ['succes', 'Succès']].map(([k, t]) => h('button', { 'data-k': k, onclick: () => show(k) }, t)));
  function show(k) { for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.k === k)); box.replaceChildren(...panes[k]().flat(3)); }
  show('moi'); host.append(ctx.page('Progression', { back: ctx.gamesOnly() ? '' : 'jeux' }, tabs, box));
};
