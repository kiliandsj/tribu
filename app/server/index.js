import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { routes, modules, userFrom, userModules, subscribe, Oops, Raw, need } from './core.js';
import { backup } from './db.js';
import { guestOpen } from './guest.js';
import './accounts.js';
// ---- Modules actifs : ajouter une ligne ici pour un nouveau service ----
import './modules/sudoku.js';
import './modules/chess.js';
import './modules/word.js';
import './modules/geo.js';
import './modules/long.js';
import './modules/count.js';
import './modules/people.js';
import './modules/sky.js';
import './history.js';
import { catchUp } from './progress.js';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Strict-Transport-Security': 'max-age=31536000', 'X-Robots-Tag': 'noindex, nofollow',
};
const APP = process.env.APP_NAME || 'Tribu';

async function readBody(req, max = 65536) {
  let size = 0; const parts = [];
  for await (const c of req) { size += c.length; need(size <= max, 413, 'Requête trop volumineuse.'); parts.push(c); }
  if (!size) return {};
  try { const v = JSON.parse(Buffer.concat(parts)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { throw new Oops(400, 'Requête invalide.'); }
}
// Ce que la porte des invités laisse passer, en plus des jeux eux-mêmes : tout le reste y est introuvable.
const LOCAL = /^\/api\/(state|guest|home|events|progress|history\/.+|arena(\/.+)?)$/;
async function api(req, res, path, door) {
  const user = userFrom(req, door);
  if (req.method !== 'GET') need(req.headers['x-tribu'] === '1', 403, 'Requête refusée.'); // un site tiers ne peut pas ajouter cet en-tête
  if (path === '/api/events' && req.method === 'GET') { need(user, 401, 'Connexion requise.'); subscribe(user, req, res); return; }
  for (const r of routes) {
    const m = r.method === req.method && r.re.exec(path); if (!m) continue;
    if (door === 'guest') need(!r.admin && (r.module ? modules.get(r.module).game : LOCAL.test(path)), 404, 'Introuvable.');
    if (!r.public) need(user, 401, 'Connexion requise.');
    if (r.admin) need(user.is_admin, 403, 'Réservé au compte principal.');
    if (r.module) need(userModules(user).includes(r.module), 403, 'Tu n’as pas accès à ce service.');
    const p = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    // Le conteneur n'est joignable que par Tailscale, qui renseigne la dernière adresse de cet en-tête.
    const ip = (door === 'main' && (req.headers['x-forwarded-for'] || '').split(',').at(-1).trim()) || req.socket.remoteAddress;
    const out = await r.fn({ user, p, ip, res, door, body: req.method === 'GET' ? {} : await readBody(req, r.max) });
    if (out instanceof Raw) { res.writeHead(200, { 'Content-Type': out.type, 'Cache-Control': 'private, max-age=31536000, immutable' }); return res.end(out.data); }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(out));
  }
  throw new Oops(404, 'Introuvable.');
}
async function file(req, res, path) {
  need(req.method === 'GET' || req.method === 'HEAD', 405, 'Méthode non autorisée.');
  let f = normalize(join(PUBLIC, path === '/' ? 'index.html' : path)); need(f.startsWith(PUBLIC), 404, 'Introuvable.');
  const s = await stat(f).catch(() => null); need(s?.isFile(), 404, 'Introuvable.');
  const tag = `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"`;
  const h = { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream', ETag: tag, 'Cache-Control': extname(f) === '.woff2' ? 'public, max-age=31536000' : 'no-cache' };
  if (req.headers['if-none-match'] === tag) { res.writeHead(304, h); return res.end(); }
  let data = await readFile(f); if (/index\.html$|\.webmanifest$/.test(f)) data = data.toString().replaceAll('{{APP}}', APP.replace(/[<>"&]/g, ''));
  res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : data);
}
const CLOSED = '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="20"><title>Mode invité</title><link rel="stylesheet" href="/style.css"><body><main class="gate"><h1>Le mode invité est éteint</h1><p>Demande à la personne qui t’invite de l’ouvrir. Cette page se mettra à jour seule.</p></main>';
const serve = door => createServer(async (req, res) => {
  for (const k in HEADERS) if (door === 'main' || k !== 'Strict-Transport-Security') res.setHeader(k, HEADERS[k]);
  try {
    if (door === 'guest' && !guestOpen() && !/^\/(style\.css|fonts\/[\w.-]+\.woff2)$/.test(req.url)) { if (req.url.startsWith('/api/')) throw new Oops(403, 'Le mode invité est éteint.'); res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(CLOSED); }
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    await (path.startsWith('/api/') ? api(req, res, path, door) : file(req, res, path));
  } catch (e) {
    const status = e.status || (e instanceof URIError || e instanceof TypeError && /URL/.test(e.message) ? 400 : 500); if (status === 500) console.error(e);
    if (res.headersSent) return res.end();
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ error: status === 500 ? 'Erreur du serveur.' : e.message }));
  }
});
catchUp();
const PORT = Number(process.env.PORT || 8080);
serve('main').listen(PORT, () => console.log(`${APP} écoute sur le port ${PORT}`));
// Deuxième porte, pour les invités de la maison : muette tant que le mode invité est éteint.
const GUEST_PORT = Number(process.env.GUEST_PORT || 0);
if (GUEST_PORT) serve('guest').listen(GUEST_PORT, () => console.log(`Porte des invités sur le port ${GUEST_PORT}`));
backup(); setInterval(backup, 36e5).unref();
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0));
