import { h, api, form, field, input, act, toast, check, oops } from '../ui.js';
import { moment, sky, crest } from '../scene.js';
export const gate = (ctx, title, text, ...k) => { const at = moment(); return h('main.scene.gatescene', { class: at.phase + ' ' + at.season }, sky(at), h('div.gateland', crest(0), h('div.gate', h('h1', title), text && h('p', text), ...k))); };
const code = (o = {}) => input({ type: 'password', required: true, minlength: 6, maxlength: 100, autocomplete: 'new-password', ...o });
const twice = (a, b) => { if (a.value !== b.value) throw new Error('Les deux mots de passe ne sont pas identiques.'); };

export function login(ctx) {
  const n = input({ required: true, autocomplete: 'username', autocapitalize: 'off' }), c = code({ autocomplete: 'current-password' });
  return gate(ctx, ctx.app, null, form([field('Pseudo', n), field('Mot de passe', c)], 'Se connecter', async () => { await api('POST', '/login', { name: n.value, code: c.value }); ctx.reload(); }),
    h('p.muted', 'Mot de passe oublié ? La personne qui gère l’application peut t’envoyer un lien pour en choisir un nouveau.'));
}
export function setup(ctx) {
  const s = input({ required: true }), n = input({ required: true, maxlength: 30, autocomplete: 'username' }), c = code({ minlength: 10 }), c2 = code({ minlength: 10 }), g = input({ required: true, value: 'Famille', maxlength: 40 });
  return gate(ctx, 'Première installation', 'Tu crées le compte principal, celui qui gère les accès.', form([
    field('Code d’installation', s, 'Affiché dans les journaux du conteneur.'), field('Ton pseudo', n), field('Mot de passe', c, '10 caractères minimum : ce compte contrôle tout.'), field('Confirme le mot de passe', c2), field('Premier groupe', g, 'Tu pourras en créer d’autres ensuite.'),
  ], 'Créer le compte', async () => { twice(c, c2); await api('POST', '/setup', { setup: s.value.trim(), name: n.value, code: c.value, group: g.value }); ctx.go(''); ctx.reload(); }));
}
export async function join(ctx, token) {
  let l; try { l = await api('POST', '/link/check', { token }); } catch (e) { return gate(ctx, 'Lien expiré', e.message, h('button.btn', { onclick: () => { ctx.go(''); } }, 'Aller à l’accueil')); }
  const reset = l.kind === 'reset', n = input({ required: true, maxlength: 30, value: l.name, autocomplete: 'username', readonly: reset }), c = code(), c2 = code();
  return gate(ctx, reset ? 'Nouveau mot de passe' : `Bienvenue dans ${ctx.app}`, reset ? 'Choisis un nouveau mot de passe pour ton compte.' : 'Choisis un pseudo et un mot de passe. Rien d’autre n’est demandé.',
    form([field('Pseudo', n), field('Mot de passe', c, '6 caractères minimum. Il te servira à te connecter sur tes autres appareils.'), field('Confirme le mot de passe', c2)], reset ? 'Enregistrer le mot de passe' : 'Créer mon compte', async () => {
      twice(c, c2); await api('POST', '/link/use', { token, name: n.value, code: c.value }); history.replaceState(null, '', '#/'); ctx.reload();
    }));
}
export function profile(host, _, ctx) {
  const n = input({ required: true, maxlength: 30, value: ctx.me.name, autocomplete: 'username' }), cur = code({ required: false, autocomplete: 'current-password' }), c = code({ required: false });
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inst = h('section.card');
  const drawInstall = () => { inst.hidden = !!standalone; inst.replaceChildren(h('h2', 'Installer l’application'), ctx.install
    ? h('button.btn.main', { onclick: act(async () => { await ctx.install.prompt(); ctx.install = null; drawInstall(); }) }, 'Installer sur cet appareil')
    : h('p', ios ? 'Dans Safari, touche le bouton Partager, puis « Sur l’écran d’accueil ».' : 'Ouvre le menu du navigateur, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».')); };
  drawInstall(); const off = ctx.on('install', drawInstall);
  host.append(ctx.page('Mon compte', {}, inst,
    h('section.card', h('h2', 'Pseudo et mot de passe'), form([field('Pseudo', n), field('Mot de passe actuel', cur, 'Seulement pour en changer.'), field('Nouveau mot de passe', c)], 'Enregistrer', async () => { await api('PUT', '/me', { name: n.value, current: cur.value, code: c.value }); toast('Compte mis à jour'); ctx.reload(); })),
    h('section.card', h('h2', 'Présence'), check('Masquer quand je suis en ligne', ctx.me.hidden, async e => { const box = e.target; try { ctx.me.hidden = (await api('PUT', '/me/presence', { hidden: box.checked })).hidden; toast(box.checked ? 'Tu n’apparais plus en ligne' : 'Tu apparais de nouveau en ligne'); } catch (x) { box.checked = !box.checked; oops(x); } }), h('p.muted', 'Dans l’Arène, les autres te verront absent. Tu peux toujours être invité, et tu redeviens visible dans un salon que tu rejoins.')),
    h('section.card', h('h2', 'Mes groupes'), h('p', ctx.me.groups.map(g => g.name).join(', ') || 'Aucun groupe pour l’instant.')),
    h('button.btn', { onclick: act(async () => { await api('POST', '/logout'); ctx.store.del('solo'); ctx.go(''); ctx.reload(); }) }, 'Se déconnecter')));
  return off;
}
