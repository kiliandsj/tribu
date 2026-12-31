import { h, icon, ibtn, api, toast, oops, act, plural } from './ui.js';
import sudoku from './modules/sudoku.js';
import birthdays from './modules/birthdays.js';
import tree from './modules/tree.js';
import * as account from './modules/account.js';
import admin from './modules/admin.js';

// ---- Modules côté interface : ajouter une ligne ici pour un nouveau service ----
const MODULES = [sudoku, birthdays, tree];

const root = document.getElementById('app');
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* idem */ } } };
const listeners = new Set();
export const ctx = {
  me: null, app: 'Tribu', store, go: p => { location.hash = '#/' + p; }, install: null,
  on(type, fn) { const l = [type, fn]; listeners.add(l); return () => listeners.delete(l); },
  emit(type, d) { for (const [t, f] of [...listeners]) if (t === type) f(d); },
  reload: () => boot(),
  page(title, { back = '', actions = [], cls = '', wide } = {}, ...kids) { // page standard avec barre de titre
    return h('main.page', { class: cls + (wide ? ' wide' : '') }, h('header.bar', back !== null && ibtn('back', 'Retour', () => ctx.go(back), 'back'), h('h1', title), ...actions), ...kids);
  },
};
let cleanup = null, stream = null, turn = 0;
const mods = () => MODULES.filter(m => ctx.me.modules.includes(m.id));

function rail(path) {
  const a = (p, ic, name, color) => h('a', { href: '#/' + p, class: path === p ? 'on' : '', 'aria-current': path === p && 'page', css: color ? { '--c': `var(--${color})` } : {} }, icon(ic), h('span', name));
  return h('nav.rail', { 'aria-label': 'Services' }, h('strong', ctx.app), a('', 'home', 'Accueil'), mods().map(m => a(m.path, m.icon, m.name, m.color)), h('i'), ctx.me.admin && a('gestion', 'users', 'Gestion'), a('compte', 'gear', 'Mon compte'));
}
async function render() {
  const my = ++turn; cleanup?.(); cleanup = null; document.querySelectorAll('dialog').forEach(d => d.close());
  const [path, ...args] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  document.body.className = ''; document.body.style.removeProperty('--c');
  if (path === 'rejoindre') return root.replaceChildren(await account.join(ctx, args[0]));
  if (ctx.setup) return root.replaceChildren(account.setup(ctx));
  if (!ctx.me) return root.replaceChildren(account.login(ctx));
  const m = mods().find(m => m.path === path), view = path === '' ? home : path === 'compte' ? account.profile : path === 'gestion' && ctx.me.admin ? admin : m?.render;
  if (!view) return ctx.go('');
  if (m) document.body.style.setProperty('--c', `var(--${m.color})`);
  const host = h('div.host'); root.replaceChildren(rail(path), host); scrollTo(0, 0);
  try { const c = await view(host, args, ctx); if (my === turn) cleanup = c; else c?.(); }
  catch (e) { if (my === turn) host.replaceChildren(ctx.page('Indisponible', {}, h('p', e.message), h('button.btn', { onclick: render }, 'Réessayer'))); }
}
async function home(host) {
  const draw = async () => {
    let data = {}; try { data = await api('GET', '/home'); store.set('home', data); } catch (e) { if (!e.offline) throw e; data = store.get('home') || {}; }
    const hr = new Date().getHours();
    host.replaceChildren(h('main.home',
      h('header.hello', h('div', h('h1', `${hr < 5 || hr >= 18 ? 'Bonsoir' : 'Bonjour'} ${ctx.me.name}`), h('p', new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))), h('div.row', ctx.me.admin && ibtn('users', 'Gestion des accès', () => ctx.go('gestion'), 'onlysmall'), ibtn('gear', 'Mon compte', () => ctx.go('compte'), 'onlysmall'))),
      h('div.tiles', mods().map(m => { const t = m.tile(data[m.id], ctx); t.style.setProperty('--c', `var(--${m.color})`); return t; })),
      !mods().length && h('div.empty', h('h2', 'Aucun service pour l’instant'), h('p', 'La personne qui t’a invité peut t’ouvrir des accès.'))));
  };
  await draw();
  const again = () => draw().catch(() => {}), off = [ctx.on('battle', again), ctx.on('people', again), ctx.on('resume', again)]; return () => off.forEach(f => f());
}

function connect() {
  stream?.close(); if (!ctx.me) return;
  stream = new EventSource('/api/events');
  stream.onmessage = e => { const d = JSON.parse(e.data); if (d.type === 'access') { boot(); return; } if (d.type === 'battle') onBattle(d.battle); ctx.emit(d.type, d); };
  stream.onopen = () => ctx.emit('resume');
}
const invites = new Map();
function onBattle(b) {
  invites.get(b.id)?.remove(); invites.delete(b.id);
  if (b.state === 'pending' && b.incoming) invites.set(b.id, toast(`${b.opponent.name} te défie au sudoku`, { ms: 6e4, action: 'Accepter', onaction: act(async () => { await api('POST', `/sudoku/battles/${b.id}/accept`); ctx.go('sudoku/battle/' + b.id); }) }));
  else if (b.state === 'active' && b.startAt > b.now && !b.incoming && !document.hidden) ctx.go('sudoku/battle/' + b.id);
  else if (b.state === 'declined' && b.reason === 'declined' && !b.incoming) toast(`${b.opponent.name} a décliné le défi`);
}
async function boot() {
  try {
    const s = await api('GET', '/state'); Object.assign(ctx, { me: s.me, app: s.app, setup: s.setup, offline: false });
    if (s.me) store.set('me', { me: s.me, app: s.app }); else { store.del('me'); store.del('home'); }
  } catch (e) { const c = store.get('me'); if (c) Object.assign(ctx, c, { offline: true }); else { root.replaceChildren(h('main.gate', h('h1', 'Connexion impossible'), h('p', e.message), h('button.btn.main', { onclick: boot }, 'Réessayer'))); return; } }
  connect(); await render(); if (ctx.offline) toast('Hors ligne : seule ta partie de sudoku en cours est jouable.');
}
addEventListener('hashchange', () => render().catch(oops));
addEventListener('tribu-out', () => { if (ctx.me) { ctx.me = null; store.del('me'); store.del('home'); stream?.close(); render(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx.me) { if (ctx.offline) boot(); else if (stream?.readyState !== 1) connect(); else ctx.emit('resume'); } });
addEventListener('online', () => ctx.offline && boot());
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ctx.install = e; ctx.emit('install'); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
boot();
