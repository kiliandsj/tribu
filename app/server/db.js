import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, unlinkSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const DATA = process.env.DATA_DIR || './data';
const BACKUPS = process.env.BACKUP_DIR || join(DATA, 'backups');
mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(join(DATA, 'tribu.db'));
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, pass TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0, disabled INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS user_modules(user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, module TEXT NOT NULL, PRIMARY KEY(user_id,module));
CREATE TABLE IF NOT EXISTS groups(id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS members(group_id INTEGER NOT NULL REFERENCES groups ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
  can_edit INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(group_id,user_id));
CREATE TABLE IF NOT EXISTS links(hash TEXT PRIMARY KEY, kind TEXT NOT NULL, user_id INTEGER REFERENCES users ON DELETE CASCADE, label TEXT NOT NULL DEFAULT '',
  modules TEXT NOT NULL DEFAULT '[]', groups TEXT NOT NULL DEFAULT '[]', expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS persons(id INTEGER PRIMARY KEY, group_id INTEGER NOT NULL REFERENCES groups ON DELETE CASCADE,
  first TEXT NOT NULL, last TEXT NOT NULL DEFAULT '', maiden TEXT NOT NULL DEFAULT '', sex TEXT NOT NULL DEFAULT '',
  bd INTEGER, bm INTEGER, by INTEGER, place TEXT NOT NULL DEFAULT '', job TEXT NOT NULL DEFAULT '',
  dead INTEGER NOT NULL DEFAULT 0, dd INTEGER, dm INTEGER, dy INTEGER, in_tree INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER REFERENCES users ON DELETE SET NULL);
CREATE INDEX IF NOT EXISTS persons_group ON persons(group_id);
CREATE TABLE IF NOT EXISTS parents(child INTEGER NOT NULL REFERENCES persons ON DELETE CASCADE, parent INTEGER NOT NULL REFERENCES persons ON DELETE CASCADE, PRIMARY KEY(child,parent));
CREATE TABLE IF NOT EXISTS couples(a INTEGER NOT NULL REFERENCES persons ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES persons ON DELETE CASCADE,
  ended INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(a,b));
CREATE TABLE IF NOT EXISTS siblings(a INTEGER NOT NULL REFERENCES persons ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES persons ON DELETE CASCADE, PRIMARY KEY(a,b), CHECK(a<b));
CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY, person_id INTEGER NOT NULL REFERENCES persons ON DELETE CASCADE,
  author INTEGER REFERENCES users ON DELETE SET NULL, text TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS photos(person_id INTEGER PRIMARY KEY REFERENCES persons ON DELETE CASCADE, data BLOB NOT NULL, v INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS solo(user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE, level TEXT NOT NULL, puzzle TEXT NOT NULL, solution TEXT NOT NULL,
  state TEXT NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS solo_results(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, level TEXT NOT NULL,
  seconds INTEGER NOT NULL, hints INTEGER NOT NULL, errors INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS battles(id INTEGER PRIMARY KEY, p1 INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, p2 INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
  level TEXT NOT NULL, puzzle TEXT NOT NULL DEFAULT '', solution TEXT NOT NULL DEFAULT '', state TEXT NOT NULL, created INTEGER NOT NULL,
  start_at INTEGER, ended_at INTEGER, winner INTEGER, reason TEXT, g1 TEXT, g2 TEXT, e1 INTEGER NOT NULL DEFAULT 0, e2 INTEGER NOT NULL DEFAULT 0,
  t1 INTEGER NOT NULL DEFAULT 0, t2 INTEGER NOT NULL DEFAULT 0);
`);

const cache = new Map();
const st = sql => { let s = cache.get(sql); if (!s) cache.set(sql, s = db.prepare(sql)); return s; };
export const all = (sql, ...a) => st(sql).all(...a);
export const get = (sql, ...a) => st(sql).get(...a);
export const run = (sql, ...a) => st(sql).run(...a);
export const exec = sql => db.exec(sql); // tables propres à un module
export const addColumn = (table, col) => { try { db.exec(`ALTER TABLE ${table} ADD COLUMN ${col}`); } catch (e) { if (!/duplicate column/.test(e.message)) throw e; } };
addColumn('users', 'hidden INTEGER NOT NULL DEFAULT 0'); // 1 : les autres ne voient pas que la personne est connectée
addColumn('users', 'guest INTEGER NOT NULL DEFAULT 0'); // mode invité : heure de fin ; -1 pour un invité effacé
export function tx(fn) { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }

// Une copie cohérente par jour, 14 conservées.
export function backup() {
  try {
    mkdirSync(BACKUPS, { recursive: true });
    const file = join(BACKUPS, `tribu-${new Date().toISOString().slice(0, 10)}.db`);
    if (!existsSync(file)) db.prepare('VACUUM INTO ?').run(file);
    readdirSync(BACKUPS).filter(f => /^tribu-\d{4}-\d\d-\d\d\.db$/.test(f)).sort().slice(0, -14).forEach(f => unlinkSync(join(BACKUPS, f)));
  } catch (e) { console.error('Sauvegarde impossible :', e.message); }
}
