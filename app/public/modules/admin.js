import { guestCard } from './guest.js';
import { h, api, form, field, input, sheet, confirmSheet, act, toast, check, plural, icon } from '../ui.js';
export default async function admin(host, _, ctx) {
  const mods = (await api('GET', '/state')).modules; let d;
  const share = (r, title, text) => {
    const url = `${location.origin}/#/rejoindre/${r.token}`, box = input({ value: url, readonly: true, onfocus: e => e.target.select() });
    sheet(title, h('p', text), field('Lien', box, `Utilisable une seule fois, pendant ${r.days} jours.`), h('div.row.end',
      navigator.share && h('button.btn', { onclick: () => navigator.share({ title: ctx.app, url }).catch(() => {}) }, 'Partager'),
      h('button.btn.main', { onclick: async () => { try { await navigator.clipboard.writeText(url); toast('Lien copié'); } catch { box.select(); toast('Copie le lien sélectionné'); } } }, 'Copier le lien')));
  };
  // Accès aux services, rangés par famille. « Tous les jeux » couvre aussi les jeux ajoutés plus tard.
  const ALL = '*games', list = [{ t: 'Jeux', m: mods.filter(m => m.game) }, { t: 'Famille', m: mods.filter(m => !m.game) }];
  const access = on => { const s = new Set(on), each = []; const lock = () => { each.forEach(([id, c]) => { c.checked = s.has(ALL) || s.has(id); }); const b = each[0]?.[1].closest('.checks'); if (b) b.hidden = s.has(ALL); };
    const box = x => { const e = check(x.name, false, v => v.target.checked ? s.add(x.id) : s.delete(x.id)); if (x.game) each.push([x.id, e.firstChild]); else e.firstChild.checked = s.has(x.id); return e; };
    const el = h('div.access', list.map(c => h('div.field', h('span', c.t), c.t === 'Jeux' && check('Tous les jeux, y compris les prochains', s.has(ALL), v => { v.target.checked ? s.add(ALL) : s.delete(ALL); lock(); }), h('div.checks', c.m.map(box))))); lock(); return { el, s }; };
  const pick = (list, on) => { const s = new Set(on); return { el: h('div.checks', list.map(x => check(x.name, s.has(x.id), e => e.target.checked ? s.add(x.id) : s.delete(x.id)))), s }; };
  function invite() {
    const n = input({ maxlength: 30 }), m = access([ALL]), g = pick(d.groups, d.groups.length === 1 ? [d.groups[0].id] : []);
    const s = sheet('Inviter quelqu’un', form([field('Prénom', n, 'Proposé comme pseudo, modifiable par la personne.'), m.el, h('div.field', h('span', 'Groupes'), g.el, h('small', 'Sert à trouver des adversaires, et à partager les dates et l’arbre si tu y donnes accès.'))], 'Créer le lien', async () => {
      const r = await api('POST', '/admin/invites', { label: n.value, modules: [...m.s], groups: [...g.s] }); s.close(); await draw(); share(r, 'Invitation prête', 'Envoie ce lien à la personne concernée.');
    }));
  }
  function user(u) {
    const m = access(u.granted), gs = new Map(u.groups.map(g => [g.id, g.can_edit]));
    const rows = d.groups.map(g => { const e = check('gestionnaire', !!gs.get(g.id), x => gs.set(g.id, x.target.checked ? 1 : 0), { disabled: !gs.has(g.id) }), box = e.firstChild; return h('div.split', check(g.name, gs.has(g.id), x => { if (x.target.checked) gs.set(g.id, 0); else { gs.delete(g.id); box.checked = false; } box.disabled = !x.target.checked; }), e); });
    const s = sheet(u.name, form([
      u.is_admin ? h('p', 'Compte principal : accès à tous les services et à tous les groupes.') : m.el,
      h('div.field', h('span', 'Groupes'), rows, h('small', 'Un gestionnaire peut modifier toutes les fiches du groupe, pas seulement les siennes.')),
    ], 'Enregistrer', async () => { await api('PUT', '/admin/users/' + u.id, { modules: u.is_admin ? undefined : [...m.s], groups: [...gs].map(([id, can_edit]) => ({ id, can_edit })) }); s.close(); toast('Accès mis à jour'); draw(); }),
      !u.is_admin && h('div.actions',
        h('button.btn', { onclick: act(async () => { const r = await api('POST', `/admin/users/${u.id}/reset`); s.close(); share(r, 'Nouveau mot de passe', `Envoie ce lien à ${u.name} pour choisir un nouveau mot de passe.`); }) }, 'Réinitialiser le mot de passe'),
        h('button.btn', { onclick: act(async () => { await api('PUT', '/admin/users/' + u.id, { disabled: !u.disabled }); s.close(); draw(); }) }, u.disabled ? 'Réactiver' : 'Suspendre'),
        h('button.btn.danger', { onclick: () => { s.close(); confirmSheet(`Supprimer ${u.name} ?`, 'Son compte, ses parties et ses résultats seront effacés. Les anniversaires et les fiches de l’arbre restent.', 'Supprimer', async () => { await api('DELETE', '/admin/users/' + u.id); draw(); }); } }, 'Supprimer')));
  }
  function group(g) {
    const n = input({ required: true, maxlength: 40, value: g?.name || '' });
    const s = sheet(g ? 'Groupe' : 'Nouveau groupe', form([field('Nom', n)], g ? 'Renommer' : 'Créer', async () => { await api(g ? 'PUT' : 'POST', '/admin/groups' + (g ? '/' + g.id : ''), { name: n.value }); s.close(); draw(); }),
      g && h('div.actions', h('button.btn.danger', { onclick: () => { s.close(); confirmSheet(`Supprimer « ${g.name} » ?`, g.persons ? `${plural(g.persons, 'fiche')} (anniversaires et arbre) et leurs notes seront effacées définitivement.` : 'Ce groupe ne contient aucune fiche.', 'Supprimer', async () => { await api('DELETE', '/admin/groups/' + g.id); draw(); }); } }, 'Supprimer le groupe')));
  }
  async function draw() {
    const [, gm] = [d = await api('GET', '/admin'), await api('GET', '/guest/mode')]; const gname = id => d.groups.find(g => g.id === id)?.name, mname = id => mods.find(m => m.id === id).name;
    host.replaceChildren(ctx.page('Gestion', { actions: [h('button.btn.main', { onclick: invite }, icon('plus'), 'Inviter')] },
      h('h2.sec', 'Personnes'), h('div.list.people', d.users.map(u => h('button.item', { onclick: () => user(u) }, h('span.av', u.name[0].toUpperCase()), h('span.grow', h('b', u.name), h('small', u.disabled ? 'Suspendu' : u.is_admin ? 'Compte principal' : [...(u.granted.includes(ALL) ? ['Tous les jeux'] : []), ...u.modules.filter(m => !u.granted.includes(ALL) || !mods.find(x => x.id === m).game).map(mname)].join(', ') || 'Aucun service')), h('small', u.groups.map(g => gname(g.id)).join(', '))))),
      d.invites.length > 0 && [h('h2.sec', 'Invitations en attente'), h('div.list', d.invites.map(i => h('div.item', h('span.grow', h('b', i.label || 'Sans prénom'), h('small', 'Expire le ' + new Date(i.expires).toLocaleDateString('fr-FR'))), h('button.btn', { onclick: act(async () => { await api('DELETE', '/admin/invites/' + i.hash); draw(); }) }, 'Annuler'))))],
      h('h2.sec', 'Groupes'), h('div.list', d.groups.map(g => h('button.item', { onclick: () => group(g) }, h('span.grow', h('b', g.name)), h('small', plural(g.persons, 'fiche'))))), h('button.btn', { onclick: () => group() }, icon('plus'), 'Nouveau groupe'),
      h('h2.sec', 'Invités à la maison'), guestCard(gm, draw)));
  }
  await draw(); return ctx.on('joined', () => { if (!document.querySelector('dialog')) draw().catch(() => {}); });
}
