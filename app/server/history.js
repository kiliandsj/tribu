// Historique des parties, commun à tous les jeux. Un module y participe avec history(uid, before, n) :
// [{ at, title, text, good: 1 | 0 | -1, more }], du plus récent au plus ancien.
import { all } from './db.js';
import { arenaHistory } from './arena.js';
import { need, route, modules, userModules } from './core.js';
const PAGE = 25;
route('GET', '/api/history/:game/:before', ({ user, p }) => {
  const mine = userModules(user).filter(m => modules.get(m).game), games = p.game === 'tous' ? mine : mine.filter(m => m === p.game), before = Number(p.before); need(games.length, 404, 'Jeu inconnu.'); need(Number.isFinite(before), 400, 'Date invalide.');
  const list = [...arenaHistory(user.id, games, before || Date.now() + 1e4, PAGE + 1), ...games.flatMap(g => (modules.get(g).history?.(user.id, before || Date.now() + 1e4, PAGE + 1) || []).map(x => ({ game: g, ...x })))].sort((a, b) => b.at - a.at), out = list.slice(0, PAGE);
  // Les XP sont inscrits au même instant que la partie : on les rapproche par jeu et par date.
  if (out.length) { const xp = all(`SELECT game, xp, at FROM xp_events WHERE user_id=? AND kind='play' AND at BETWEEN ? AND ?`, user.id, out.at(-1).at - 1500, out[0].at + 1500); for (const o of out) { const e = xp.filter(e => e.game === o.game && Math.abs(e.at - o.at) < 1500).sort((a, b) => Math.abs(a.at - o.at) - Math.abs(b.at - o.at))[0]; if (e) { o.xp = e.xp; xp.splice(xp.indexOf(e), 1); } } }
  return { list: out, next: list.length > PAGE ? out.at(-1).at : null };
});
