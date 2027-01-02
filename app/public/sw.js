// Réseau d'abord, copie locale en secours : pas de version périmée, et l'appli s'ouvre hors ligne.
const CACHE = 'tribu-36';
const PICS = 'ciel-images-1'; // images du ciel et drapeaux : ils ne changent pas, on les garde d'une version à l'autre
const SHELL = ['/', '/style.css', '/app.js', '/ui.js', '/scene.js', '/photo.js', '/play.js', '/vendor/chess.js', '/modules/chess.js', ...'kqrbnp'.split('').flatMap(p => [`/pieces/w${p}.svg`, `/pieces/b${p}.svg`]), '/shared/sudoku.js', '/shared/levels.js', '/modules/progress.js', '/modules/word.js', '/modules/geo.js', '/modules/long.js', '/modules/count.js', '/modules/sky.js', '/shared/astro.js', '/sky/ciel.json', '/modules/guest.js', '/modules/rivals.js', '/qr.js', '/shared/count.js', '/modules/history.js', '/modules/arena.js', '/maps/france.json', '/maps/bzh.json', '/maps/cda.json', '/maps/iev.json', '/maps/drapeaux.json', '/maps/pdl.json', '/maps/monde.json', '/maps/alpes.json', '/maps/pyrenees.json', '/maps/mcentral.json', '/modules/flags.js', '/modules/duel.js', '/maps/duel.json', '/maps/pays.json', '/maps/europe.json', '/maps/afrique.json', '/maps/asie.json', '/maps/amnord.json', '/maps/amsud.json', '/maps/oceanie.json', '/flags/monde/jp.svg', '/flags/monde/fr.svg', '/flags/monde/br.svg', '/shared/word.js', '/shared/geo.js', '/modules/games.js', '/modules/sudoku.js', '/modules/birthdays.js', '/modules/tree.js', '/modules/admin.js', '/modules/account.js',
  '/icons/icon.svg', '/fonts/figtree-latin-wght-normal.woff2', '/fonts/bricolage-grotesque-latin-wght-normal.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== CACHE && k !== PICS) await caches.delete(k); await clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (/^\/(sky\/(vues|photos)|flags)\//.test(u.pathname)) { e.respondWith((async () => { const c = await caches.open(PICS), hit = await c.match(e.request); if (hit) return hit; const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; })()); return; }
  e.respondWith((async () => {
    try { const r = await fetch(e.request); if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return r; }
    catch (err) { const hit = await caches.match(e.request); if (hit) return hit; throw err; }
  })());
});
