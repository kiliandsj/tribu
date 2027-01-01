// Mode invité : l'arrivée d'un invité, sa page « compte », et la commande dans Gestion.
import { h, api, form, field, input, sheet, confirmSheet, act, toast, icon, plural } from '../ui.js';
import { gate } from './account.js';
import { qr, qrPath } from '../qr.js';

const hour = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), when = t => `${new Date(t).toDateString() === new Date().toDateString() ? '' : 'demain '}${hour(t)}`;
export function welcome(ctx, code = '') {
  const c = input({ required: true, value: code, inputmode: 'numeric', maxlength: 7, autocomplete: 'off' }), n = input({ required: true, maxlength: 20, autocomplete: 'given-name' });
  return gate(ctx, 'Bienvenue', 'Choisis un prénom et joue. Pas de compte à créer.', form([!code && field('Code', c, 'Les six chiffres donnés par la personne qui t’invite.'), field('Ton prénom', n)], 'Jouer', async () => { await api('POST', '/guest', { code: c.value, name: n.value }); history.replaceState(null, '', '#/'); ctx.reload(); }),
    h('p.muted', 'Ton profil et tes parties seront effacés à la fin.'));
}
export const guestPage = (host, _, ctx) => { host.append(ctx.page('Invité', {}, h('section.card', h('h2', ctx.me.name), h('p', `Tu peux jouer jusqu’à ${when(ctx.me.until)}. Ensuite, ton profil et tes parties seront effacés.`)),
  h('button.btn', { onclick: () => confirmSheet('Quitter les jeux ?', 'Ton profil et tes parties seront effacés tout de suite.', 'Quitter', async () => { await api('DELETE', '/guest'); ctx.reload(); }) }, 'Quitter'))); };

// ---- Dans Gestion ----
export function guestCard(d, redraw) {
  const { url, on, guests } = d;
  if (!url) return h('section.card', h('p', 'Le mode invité permet de jouer à la maison sans Tailscale ni compte. Il reste à régler son adresse locale sur le serveur : la marche à suivre est dans le fichier README du dépôt.'));
  if (!on) return h('section.card', h('p', 'Ouvre les jeux aux personnes connectées au Wi-Fi de la maison, sans Tailscale ni compte. Elles ne voient ni les anniversaires, ni l’arbre. Tout s’éteint seul après 24 heures.'), h('button.btn.main.wide', { onclick: act(async () => { const r = await api('POST', '/guest/mode'); await redraw(); show(r); }) }, 'Ouvrir pour 24 heures'));
  return h('section.card', h('p', `Ouvert jusqu’à ${when(on.until)}.`), h('button.btn.main.wide', { onclick: () => show(d) }, 'Afficher le QR code'),
    guests.length > 0 && h('div.list.flat', guests.map(g => h('div.item', h('span.grow', h('b', g.name), h('small', g.online ? 'En ligne' : 'Absent')), h('button.btn', { 'aria-label': `Retirer ${g.name}`, onclick: () => confirmSheet(`Retirer ${g.name} ?`, 'Son profil et ses parties seront effacés.', 'Retirer', async () => { await api('DELETE', '/guest/people/' + g.id); await redraw(); }) }, 'Retirer')))),
    h('button.btn.wide', { onclick: () => confirmSheet('Fermer le mode invité ?', guests.length ? `${plural(guests.length, 'profil')} d’invité ${guests.length > 1 ? 'seront effacés' : 'sera effacé'}, et la porte locale sera coupée.` : 'La porte locale sera coupée.', 'Fermer', async () => { await api('DELETE', '/guest/mode'); await redraw(); toast('Mode invité fermé'); }) }, 'Fermer maintenant'));
}
function show({ url, on }) {
  const g = qr(`${url}/#/invite/${on.code}`), n = g.length + 8, NS = 'http://www.w3.org/2000/svg', el = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; }, s = el('svg', { viewBox: `-4 -4 ${n} ${n}`, class: 'qr', role: 'img', 'aria-label': 'QR code à scanner', 'shape-rendering': 'crispEdges' });
  s.append(el('rect', { x: -4, y: -4, width: n, height: n, fill: '#fff' }), el('path', { d: qrPath(g), fill: '#000' }));
  sheet('Joue avec nous', h('div.qrbox', s, h('p', 'Connecte-toi au Wi-Fi de la maison, puis scanne.'), h('details.quiet', h('summary', 'Sans appareil photo', icon('down')), h('p', 'Ouvre ', h('b', url.replace(/^http:\/\//, '')), h('br'), 'puis tape le code ', h('b', on.code.replace(/(...)/, '$1 '))))));
}
