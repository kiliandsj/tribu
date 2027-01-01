import { h, icon, ibtn, api, toast, oops, act } from './ui.js';
import { moment, sky, snow, crest } from './scene.js';
import sudoku from './modules/sudoku.js';
import chess from './modules/chess.js';
import word from './modules/word.js';
import geo from './modules/geo.js';
import long from './modules/long.js';
import count from './modules/count.js';
import { historyPage } from './modules/history.js';
import birthdays from './modules/birthdays.js';
import tree from './modules/tree.js';
import ciel from './modules/sky.js';
import { gamesHub, gamesPlace } from './modules/games.js';
import { arenaPage, onArena } from './modules/arena.js';
import { progressPage } from './modules/progress.js';
import * as account from './modules/account.js';
import admin from './modules/admin.js';
import { welcome, guestPage } from './modules/guest.js';

// ---- Modules côté interface : ajouter une ligne ici pour un nouveau service ----
const GAMES = [sudoku, chess, word, geo, long, count]; // rangés dans l'espace Jeux
const SERVICES = [birthdays, tree, ciel]; // chacun a sa colline sur l'accueil
const MODULES = [...GAMES, ...SERVICES];

const root = document.getElementById('app');
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* idem */ } } };
const listeners = new Set();
export const ctx = {
  me: null, app: 'Tribu', store, go: p => { location.hash = '#/' + p; }, install: null,
  on(type, fn) { const l = [type, fn]; listeners.add(l); return () => listeners.delete(l); },
  emit(type, d) { for (const [t, f] of [...listeners]) if (t === type) f(d); },
  reload: () => boot(),
  gamesOnly: () => !mods().some(m => SERVICES.includes(m)),
  greet: at => `${at.newYear ? 'Bonne année' : at.hour < 5 || at.hour >= 18 ? 'Bonsoir' : 'Bonjour'} ${ctx.me.name}`,
  page(title, { back = '', actions = [], cls = '', wide, aside } = {}, ...kids) { // page standard avec barre de titre ; aside : à droite sur grand écran, à la suite sur téléphone
    if (aside) { kids = [h('div.cols', h('div.col', ...kids), h('div.col', aside))]; cls += ' two'; }
    return h('main.page', { class: cls + (wide ? ' wide' : '') }, h('header.bar', back !== null && ibtn('back', 'Retour', () => ctx.go(back), 'back'), h('h1', title), ...actions), ...kids);
  },
};
let cleanup = null, stream = null, turn = 0;
const mods = () => MODULES.filter(m => ctx.me.modules.includes(m.id)), games = () => mods().filter(m => GAMES.includes(m)), services = () => mods().filter(m => SERVICES.includes(m));
const hub = gamesHub(games);
const HUB = { id: 'games', name: 'Jeux', path: 'jeux', icon: 'dice', color: 'blue', place: (_, __, data) => gamesPlace(games(), data) };
const places = () => [...(games().length ? [HUB] : []), ...services()];

function rail(path) {
  const a = (p, ic, name, color) => h('a', { href: '#/' + p, class: path === p || (p === 'jeux' && GAMES.some(g => g.path === path)) ? 'on' : '', 'aria-current': path === p && 'page', title: name, css: { '--c': color ? `var(--${color})` : 'var(--mute)' } }, icon(ic), h('span', name));
  return h('nav.rail', { 'aria-label': 'Services' }, a('', 'home', 'Accueil'), (ctx.gamesOnly() ? games() : places()).map(m => a(m.path, m.icon, m.name, m.color)), ctx.me.admin && a('gestion', 'users', 'Gestion'), a('compte', 'gear', 'Mon compte'));
}
async function render() {
  const my = ++turn; cleanup?.(); cleanup = null; document.querySelectorAll('dialog').forEach(d => d.close());
  const [path, ...args] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  document.body.className = ''; document.body.style.removeProperty('--c');
  if (ctx.door === 'guest' && !ctx.me) return root.replaceChildren(welcome(ctx, path === 'invite' && /^\d{6}$/.test(args[0]) ? args[0] : ''));
  if (path === 'rejoindre') return root.replaceChildren(await account.join(ctx, args[0]));
  if (ctx.setup) return root.replaceChildren(account.setup(ctx));
  if (!ctx.me) return root.replaceChildren(account.login(ctx));
  const m = mods().find(m => m.path === path), view = path === '' ? (games().length && ctx.gamesOnly() ? hub : home) : path === 'jeux' && games().length ? (ctx.gamesOnly() ? null : hub) : path === 'arene' && games().some(g => g.arena) ? arenaPage(games) : path === 'progression' && games().length ? progressPage(games) : path === 'historique' && games().length ? historyPage(games) : path === 'compte' ? ctx.me.guest ? guestPage : account.profile : path === 'gestion' && ctx.me.admin ? admin : m?.render;
  if (!view) return ctx.go('');
  if (m) document.body.style.setProperty('--c', `var(--${m.color})`);
  const host = h('div.host'); root.replaceChildren(...(path && path !== 'jeux' && path !== 'arene' ? [rail(path)] : []), host); scrollTo(0, 0);
  try { const c = await view(host, args, ctx); if (my === turn) cleanup = c; else c?.(); }
  catch (e) { if (my === turn) host.replaceChildren(ctx.page('Indisponible', {}, h('p', e.message), h('button.btn', { onclick: render }, 'Réessayer'))); }
}
async function home(host) {
  const draw = async () => {
    let data = {}; try { data = await api('GET', '/home'); store.set('home', data); } catch (e) { if (!e.offline) throw e; data = store.get('home') || {}; }
    const at = moment(), list = places();
    // Du plus lointain au plus proche : le premier service déclaré est au premier plan.
    host.replaceChildren(h('main.scene', { class: at.phase + ' ' + at.season }, sky(at), at.season === 'winter' && snow(),
      h('header.hello', h('div', h('h1', ctx.greet(at)), h('p', new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))), h('div.row', ctx.me.admin && ibtn('users', 'Gestion des accès', () => ctx.go('gestion')), ibtn('gear', 'Mon compte', () => ctx.go('compte')))),
      h('div.lands', { class: list.length === 1 ? 'one' : '', css: { '--n': list.length } }, [...list].reverse().map((m, i) => { const p = m.place(data[m.id], at, data); return h('section.land', { class: i % 2 ? 'flip' : '', css: { '--c': `var(--${m.color})`, '--pn': (list.length > 1 ? i / (list.length - 1) * 100 : 100) + '%', '--i': i } }, crest(i),
        h('div.spot', h('a.go', { href: '#/' + (p.href || m.path), 'aria-label': m.name, tabindex: -1 }, p.art), h('div.sign', h('a', { href: '#/' + m.path }, h('h2', m.name), h('p', p.text), p.more && h('small', p.more)), p.action && h('a.btn.main', { href: '#/' + p.action[1] }, p.action[0])))); }),
        !list.length && h('div.empty', h('h2', 'Aucun service pour l’instant'), h('p', 'La personne qui t’a invité peut t’ouvrir des accès.')))));
  };
  document.body.classList.add('outside'); await draw();
  const again = () => draw().catch(() => {}), clock = setInterval(again, 6e5), off = [ctx.on('arena', again), ctx.on('people', again), ctx.on('resume', again)]; return () => { clearInterval(clock); off.forEach(f => f()); };
}

function connect() {
  stream?.close(); if (!ctx.me) return;
  stream = new EventSource('/api/events');
  stream.onmessage = e => { const d = JSON.parse(e.data); if (d.type === 'access') { boot(); return; } if (d.type === 'arena') onArena(ctx, d); ctx.emit(d.type, d); };
  stream.onopen = () => ctx.emit('resume');
  if (ctx.door === 'guest') stream.onerror = () => { if (stream.readyState === 2) boot(); }; // mode invité refermé, ou invité retiré
}
async function boot() {
  try {
    const s = await api('GET', '/state'); Object.assign(ctx, { me: s.me, app: s.app, setup: s.setup, door: s.door, offline: false });
    if (s.me) store.set('me', { me: s.me, app: s.app }); else { store.del('me'); store.del('home'); }
  } catch (e) { if (e.status === 403) { store.del('me'); return location.reload(); } const c = store.get('me'); if (c) Object.assign(ctx, c, { offline: true }); else { root.replaceChildren(h('main.gate', h('h1', 'Connexion impossible'), h('p', e.message), h('button.btn.main', { onclick: boot }, 'Réessayer'))); return; } }
  connect(); await render(); if (ctx.offline) toast(`Hors ligne : ${ctx.me.modules.includes('sky') ? 'le ciel et ta partie de sudoku en cours restent disponibles' : 'seule ta partie de sudoku en cours est jouable'}.`);
}
addEventListener('hashchange', () => render().catch(oops));
addEventListener('tribu-out', () => { if (ctx.me) { ctx.me = null; store.del('me'); store.del('home'); stream?.close(); render(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx.me) { if (ctx.offline) boot(); else if (stream?.readyState !== 1) connect(); else ctx.emit('resume'); } });
addEventListener('online', () => ctx.offline && boot());
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ctx.install = e; ctx.emit('install'); });
// Après un redéploiement, la nouvelle version s'installe seule ; on recharge dès que la personne n'est pas en train de jouer.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').then(r => { document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); }); setInterval(() => r.update().catch(() => {}), 36e5); }).catch(() => {});
  let stale = false, had = !!navigator.serviceWorker.controller; const fresh = () => { if (stale && !document.body.classList.contains('immersive') && !document.querySelector('dialog') && !location.hash.startsWith('#/arene')) location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { stale = true; fresh(); } had = true; }); addEventListener('hashchange', () => setTimeout(fresh, 300));
}
boot();
