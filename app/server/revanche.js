// La revanche : quelques erreurs de géographie reviennent, une fois par jour. Court exprès : cinq questions, rien qui s'accumule.
import { all, get, run, exec } from './db.js';
import { today, shift } from './progress.js';
exec(`CREATE TABLE IF NOT EXISTS geo_revanche(user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, item TEXT NOT NULL, step INTEGER NOT NULL DEFAULT 0, fails INTEGER NOT NULL DEFAULT 0, due TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(user_id,item)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS geo_revanche_day(user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE, day TEXT NOT NULL, items TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);`);
const ASKED = 5, LEAST = 3, PER_GAME = 3, KEPT = 20, WAIT = [1, 3, 7, 21], FAILS = 3; // FAILS : au-delà, on n'insiste pas
const pick = (l, n) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
// Après une partie : trois erreurs au plus sont retenues ; ce qui est su du premier coup sort de la liste.
export function remember(uid, key, missed, known, due = shift(today(), WAIT[0])) {
  for (const id of known) run('DELETE FROM geo_revanche WHERE user_id=? AND item=?', uid, key + id);
  for (const id of pick(missed, PER_GAME)) run('INSERT OR IGNORE INTO geo_revanche(user_id,item,due,at) VALUES(?,?,?,?)', uid, key + id, due, Date.now());
  run('DELETE FROM geo_revanche WHERE user_id=? AND item NOT IN (SELECT item FROM geo_revanche WHERE user_id=? ORDER BY at DESC, item LIMIT ?)', uid, uid, KEPT);
}
const dayOf = uid => get('SELECT * FROM geo_revanche_day WHERE user_id=? AND day=?', uid, today());
const waiting = uid => all('SELECT item FROM geo_revanche WHERE user_id=? AND due<=?', uid, today()).map(r => r.item);
// Nombre de questions du jour ; 0 si c'est déjà fait, ou s'il y a trop peu à demander pour s'amuser.
export const ready = uid => { const d = dayOf(uid); if (d) return d.done ? 0 : d.items.split(' ').length; const n = waiting(uid).length; return n < LEAST ? 0 : Math.min(ASKED, n); };
export function open(uid) {
  const d = dayOf(uid); if (d) return d.done ? null : d.items.split(' '); const l = waiting(uid); if (l.length < LEAST) return null;
  const items = pick(l, ASKED); run('INSERT OR REPLACE INTO geo_revanche_day(user_id,day,items) VALUES(?,?,?)', uid, today(), items.join(' ')); return items;
}
// Renvoie le nombre de bonnes réponses, ou null si la partie du jour n'est pas ouverte.
export function close(uid, right) {
  const d = dayOf(uid); if (!d || d.done) return null; const ok = new Set(Array.isArray(right) ? right : []); let n = 0; run('UPDATE geo_revanche_day SET done=1 WHERE user_id=?', uid);
  for (const item of d.items.split(' ')) {
    if (ok.has(item)) n++; const r = get('SELECT * FROM geo_revanche WHERE user_id=? AND item=?', uid, item); if (!r) continue;
    const step = ok.has(item) ? r.step + 1 : 0, fails = r.fails + (ok.has(item) ? 0 : 1);
    if (step >= WAIT.length || fails >= FAILS) run('DELETE FROM geo_revanche WHERE user_id=? AND item=?', uid, item);
    else run('UPDATE geo_revanche SET step=?, fails=?, due=? WHERE user_id=? AND item=?', step, fails, shift(today(), WAIT[step]), uid, item);
  }
  return n;
}
export const empty = () => !get('SELECT 1 FROM geo_revanche LIMIT 1') && !get('SELECT 1 FROM geo_revanche_day LIMIT 1');
