// Le ciel : tout le calcul se fait dans le navigateur (public/shared/astro.js). Le serveur ne garde que le lieu choisi, arrondi au kilomètre.
import { get, run, exec } from '../db.js';
import { need, str, defineModule } from '../core.js';

exec('CREATE TABLE IF NOT EXISTS sky_places(user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL)');
const placeOf = u => get('SELECT name,lat,lon FROM sky_places WHERE user_id=?', u.id) || null;
const S = defineModule({ id: 'sky', name: 'Ciel', home: u => ({ place: placeOf(u) }) });
S('GET', '/api/sky', ({ user }) => ({ place: placeOf(user) }));
S('PUT', '/api/sky', ({ user, body }) => {
  const c = (v, max) => { need(typeof v === 'number' && Math.abs(v) <= max, 400, 'Position invalide.'); return Math.round(v * 100) / 100; };
  run('INSERT OR REPLACE INTO sky_places VALUES(?,?,?,?)', user.id, str(body.name, 40, 'Lieu', true), c(body.lat, 66), c(body.lon, 180)); return { place: placeOf(user) };
});
