// Réseau d'abord, copie locale en secours : pas de version périmée, et l'appli s'ouvre hors ligne.
const CACHE = 'tribu-22';
const SHELL = ['/', '/style.css', '/app.js', '/ui.js', '/scene.js', '/photo.js', '/play.js', '/vendor/chess.js', '/modules/chess.js', ...'kqrbnp'.split('').flatMap(p => [`/pieces/w${p}.svg`, `/pieces/b${p}.svg`]), '/shared/sudoku.js', '/shared/levels.js', '/modules/progress.js', '/modules/word.js', '/modules/geo.js', '/modules/long.js', '/modules/count.js', '/modules/sky.js', '/shared/astro.js', '/sky/ciel.json', '/modules/guest.js', '/qr.js', '/shared/count.js', '/modules/history.js', '/modules/arena.js', '/maps/france.json', '/shared/word.js', '/shared/geo.js', '/modules/games.js', '/modules/sudoku.js', '/modules/birthdays.js', '/modules/tree.js', '/modules/admin.js', '/modules/account.js',
  '/icons/icon.svg', '/fonts/figtree-latin-wght-normal.woff2', '/fonts/bricolage-grotesque-latin-wght-normal.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k); await clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    try { const r = await fetch(e.request); if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return r; }
    catch (err) { const hit = await caches.match(e.request); if (hit) return hit; throw err; }
  })());
});
