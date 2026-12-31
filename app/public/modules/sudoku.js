import { h, api, icon, ibtn, act, sheet, confirmSheet, clock, toast, oops, select, field, form, plural, check } from '../ui.js';
import { towerArt, levelArt } from '../scene.js';
import { LEVELS, PEERS, UNITS, ROW, COL, BOX, hint } from '../shared/sudoku.js';
const level = id => LEVELS.find(l => l.id === id)?.name || id;

// ---- Grille et pavé, communs au solo et à la battle ----
function board({ puzzle, onDigit, tools }) {
  const s = { grid: [...puzzle], notes: new Array(81).fill(0), wrong: new Set(), sel: puzzle.indexOf('0'), pen: false, locked: false };
  const cells = [...puzzle].map((_, i) => h('button.cell', { role: 'gridcell', tabindex: -1, onclick: () => { s.sel = i; draw(); } }));
  const el = h('div.board', { role: 'grid', 'aria-label': 'Grille de sudoku', tabindex: 0 }, cells);
  const keys = Array.from({ length: 9 }, (_, d) => h('button.key', { onclick: () => press(d + 1) }, h('b', d + 1), h('small')));
  const penBtn = h('button.tool', { 'aria-pressed': 'false', onclick: () => setPen(!s.pen) }, icon('pencil'), h('span', 'Notes'));
  const setPen = v => { s.pen = v; penBtn.setAttribute('aria-pressed', String(v)); pad.classList.toggle('pen', v); };
  const pad = h('div.pad', h('div.tools', penBtn, tools), h('div.keys', keys));
  function press(d) {
    if (s.locked || s.sel < 0) return; const i = s.sel;
    if (puzzle[i] !== '0') return;
    onDigit(i, d, s.pen);
  }
  function draw() {
    const v = s.sel >= 0 ? s.grid[s.sel] : '0', n = new Array(10).fill(0); s.grid.forEach(c => n[c]++);
    cells.forEach((c, i) => {
      const x = s.grid[i], clash = x !== '0' && PEERS[i].some(p => s.grid[p] === x);
      c.className = 'cell' + (puzzle[i] !== '0' ? ' given' : '') + (i === s.sel ? ' sel' : s.sel >= 0 && PEERS[s.sel].includes(i) ? ' peer' : '') + (x !== '0' && x === v && i !== s.sel ? ' same' : '') + (s.wrong.has(i) || (clash && puzzle[i] === '0') ? ' bad' : '');
      c.setAttribute('aria-label', `Ligne ${ROW[i] + 1}, colonne ${COL[i] + 1} : ${x === '0' ? 'vide' : x}`);
      const key = x + '|' + (x === '0' ? s.notes[i] : ''); if (c._k === key) return; c._k = key;
      c.replaceChildren(x !== '0' ? x : s.notes[i] ? h('span.notes', Array.from({ length: 9 }, (_, d) => h('i', s.notes[i] >> d & 1 ? d + 1 : ''))) : '');
    });
    keys.forEach((k, d) => { const left = 9 - n[d + 1]; k.lastChild.textContent = left > 0 ? left : ''; k.classList.toggle('done', left <= 0); });
  }
  const move = (r, c) => { const i = s.sel < 0 ? 0 : s.sel; s.sel = ((ROW[i] + r + 9) % 9) * 9 + (COL[i] + c + 9) % 9; draw(); };
  function key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog')) return;
    const go = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key], dig = /^[1-9]$/.test(e.key) ? +e.key : +(/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1] || 0);
    if (go) move(...go); else if (dig) press(dig); else if (e.key.toLowerCase() === 'n') setPen(!s.pen); else return; e.preventDefault();
  }
  const clearPeers = (i, d) => { for (const p of PEERS[i]) s.notes[p] &= ~(1 << (d - 1)); s.notes[i] = 0; };
  const wave = () => cells.forEach((c, i) => { c.style.setProperty('--d', (ROW[i] + COL[i]) * 45 + 'ms'); c.classList.add('wave'); });
  draw(); return { s, el, pad, draw, key, clearPeers, wave };
}
// Mode jour ou nuit du jeu : celui de l'appareil au départ, puis le dernier choix, mémorisé sur l'appareil.
function daylight(ctx) {
  const system = matchMedia('(prefers-color-scheme: dark)'), metas = [...document.querySelectorAll('meta[name=theme-color]')], before = metas.map(m => m.content), b = h('button.ib', { onclick: () => { ctx.store.set('day', !day()); paint(); } });
  const day = () => ctx.store.get('day') ?? !system.matches;
  function paint() { const d = day(), label = d ? 'Passer en mode nuit' : 'Passer en mode jour'; document.body.classList.toggle('day', d); document.body.classList.toggle('dark', !d); b.replaceChildren(icon(d ? 'moon' : 'sun')); b.title = label; b.setAttribute('aria-label', label); metas.forEach(m => { m.content = d ? '#dde5ef' : '#12143a'; }); }
  paint(); system.addEventListener('change', paint);
  return { button: b, off: () => { system.removeEventListener('change', paint); metas.forEach((m, i) => { m.content = before[i]; }); } };
}
function fullscreen(ctx) {
  const light = daylight(ctx);
  const b = document.documentElement.requestFullscreen && !matchMedia('(display-mode: standalone)').matches && ibtn('full', 'Plein écran', () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}));
  let lock; const awake = async () => { try { if (!document.hidden) lock = await navigator.wakeLock?.request('screen'); } catch { /* non disponible */ } }; awake(); document.addEventListener('visibilitychange', awake);
  document.body.classList.add('immersive');
  return { button: [light.button, b], off: () => { light.off(); document.removeEventListener('visibilitychange', awake); lock?.release().catch(() => {}); if (document.fullscreenElement) document.exitFullscreen(); } };
}

// ---- Partie solo ----
async function solo(host, ctx) {
  const local = ctx.store.get('solo'); let g;
  try {
    g = (await api('GET', '/sudoku')).solo;
    if (local?.uid === ctx.me.id && local.dirty) { // des coups joués hors ligne n'ont pas encore été envoyés
      const r = await api('PUT', '/sudoku/solo', local); if (r.done) { ctx.store.del('solo'); toast('Ta grille terminée hors ligne est enregistrée'); ctx.go('sudoku'); return; }
      if (r.ok) g = local; else ctx.store.del('solo');
    }
  } catch (e) { if (!e.offline || local?.uid !== ctx.me.id) throw e; g = local; }
  if (!g) { ctx.go('sudoku'); return; }
  let { seconds = 0, hints = 0, errors = 0 } = g, paused = false, over = false, timer, saveT; const undo = [];
  const fs = fullscreen(ctx), time = h('span.time', clock(seconds)), errs = h('span.muted'), help = h('p.help', { role: 'status' });
  let checkOn = ctx.store.get('check') !== false;
  const pack = () => ({ uid: ctx.me.id, level: g.level, puzzle: g.puzzle, solution: g.solution, grid: b.s.grid.join(''), notes: b.s.notes, seconds, hints, errors });
  const keep = dirty => ctx.store.set('solo', { ...pack(), dirty });
  async function save() { clearTimeout(saveT); if (over) return; keep(true); try { const sent = b.s.grid.join('') + seconds; const r = await api('PUT', '/sudoku/solo', pack()); if (!r.ok) { over = true; ctx.store.del('solo'); toast('Une autre partie a été commencée sur un autre appareil'); ctx.go('sudoku'); } else if (sent === b.s.grid.join('') + seconds) keep(false); } catch { /* conservé localement */ } }
  const later = () => { keep(true); clearTimeout(saveT); saveT = setTimeout(save, 1500); };
  const wrong = () => { b.s.wrong = new Set(checkOn ? b.s.grid.flatMap((c, i) => c !== '0' && c !== g.solution[i] ? [i] : []) : []); errs.textContent = checkOn && errors ? plural(errors, 'erreur') : ''; };
  const snap = () => { undo.push([b.s.grid.slice(), b.s.notes.slice()]); if (undo.length > 200) undo.shift(); };
  function set(i, d) {
    snap(); help.textContent = ''; b.s.grid[i] = String(d); b.clearPeers(i, d); if (String(d) !== g.solution[i]) errors++;
    wrong(); b.draw(); if (b.s.grid.join('') === g.solution) finish(); else { later(); if (!b.s.grid.includes('0') && !checkOn) help.textContent = 'La grille est pleine, mais il reste une erreur.'; }
  }
  const b = board({
    puzzle: g.puzzle, onDigit(i, d, pen) {
      if (pen) { if (b.s.grid[i] !== '0') return; snap(); b.s.notes[i] ^= 1 << (d - 1); b.draw(); later(); }
      else if (b.s.grid[i] === String(d)) wipe(); else set(i, d);
    },
    tools: [h('button.tool', { onclick: () => wipe() }, icon('erase'), h('span', 'Effacer')), h('button.tool', { onclick: () => back() }, icon('undo'), h('span', 'Annuler')), h('button.tool', { onclick: () => tip() }, icon('bulb'), h('span', 'Indice'))],
  });
  function wipe() { const i = b.s.sel; if (b.s.locked || i < 0 || g.puzzle[i] !== '0' || (b.s.grid[i] === '0' && !b.s.notes[i])) return; snap(); b.s.grid[i] = '0'; b.s.notes[i] = 0; wrong(); b.draw(); later(); }
  function back() { if (b.s.locked) return; const u = undo.pop(); if (!u) return; [b.s.grid, b.s.notes] = u; wrong(); b.draw(); later(); }
  function tip() {
    if (b.s.locked) return;
    const bad = b.s.grid.findIndex((c, i) => c !== '0' && c !== g.solution[i]); hints++;
    if (bad >= 0) { b.s.sel = bad; b.draw(); help.textContent = `Le ${b.s.grid[bad]} sélectionné est faux.`; later(); return; }
    const t = hint(b.s.grid.join('')); if (!t) return;
    const at = `ligne ${ROW[t.cell] + 1}, colonne ${COL[t.cell] + 1}`, where = t.unit === undefined ? '' : t.unit < 9 ? 'cette ligne' : t.unit < 18 ? 'cette colonne' : 'ce bloc';
    b.s.sel = t.cell; set(t.cell, t.value);
    if (!over) help.textContent = `${t.value} en ${at} : ${t.how === 'naked' ? 'seul chiffre possible dans cette case' : `seule place du ${t.value} dans ${where}`}${t.used.length ? `, après ${t.used.join(', ')}` : ''}.`;
  }
  const veil = h('button.veil', { hidden: true, onclick: () => pause(false) }, icon('play'), h('span', 'Reprendre'));
  function pause(v) { if (over) return; paused = v; veil.hidden = !v; b.s.locked = v; b.el.classList.toggle('blur', v); if (v) save(); }
  async function finish() {
    over = true; b.s.locked = true; clearTimeout(saveT); b.s.sel = -1; b.draw(); b.wave(); keep(true); let r = {};
    try { r = await api('PUT', '/sudoku/solo', pack()); ctx.store.del('solo'); } catch { /* sera envoyé au retour du réseau */ }
    b.pad.replaceChildren(h('div.result', h('h2', 'Grille terminée'), h('p.score', clock(seconds)), h('p', [r.record ? (r.best ? `Record battu, l’ancien était de ${clock(r.best)}` : 'Premier temps enregistré') : r.best && `Ton record : ${clock(r.best)}`, plural(errors, 'erreur'), plural(hints, 'indice')].filter(Boolean).join('. ') + '.'),
      h('div.row', h('button.btn', { onclick: () => ctx.go('sudoku') }, 'Retour'), h('button.btn.main', { onclick: act(async () => { await api('POST', '/sudoku/solo', { level: g.level }); stop(); host.replaceChildren(); restart = await solo(host, ctx); }) }, 'Nouvelle grille'))));
  }
  let restart;
  b.s.grid = [...g.grid]; if (g.notes?.length === 81) b.s.notes = g.notes.slice(); b.s.sel = g.grid.indexOf('0'); wrong(); b.draw();
  const opts = () => sheet('Réglages', check('Signaler les erreurs dès la saisie', checkOn, e => { checkOn = e.target.checked; ctx.store.set('check', checkOn); wrong(); b.draw(); }), h('p.muted', 'Au clavier : flèches pour se déplacer, chiffres pour remplir, N pour les notes.'));
  host.append(h('main.game', h('header.gamebar', ibtn('back', 'Quitter la partie', () => ctx.go('sudoku')), h('div.gt', h('b', level(g.level)), errs), time, ibtn('pause', 'Pause', () => pause(!paused)), ibtn('gear', 'Réglages', opts), ...fs.button), h('div.stage', h('div.boardbox', b.el, veil)), h('div.side', help, b.pad)));
  const key = e => { if (e.key === 'Backspace' || e.key === 'Delete') wipe(); else if ((e.ctrlKey || e.metaKey) && e.key === 'z') { back(); e.preventDefault(); } else b.key(e); };
  const hide = () => { if (document.hidden) pause(true); };
  document.addEventListener('keydown', key); document.addEventListener('visibilitychange', hide);
  timer = setInterval(() => { if (!paused && !over) { time.textContent = clock(++seconds); if (seconds % 30 === 0) save(); } }, 1000);
  function stop() { clearInterval(timer); document.removeEventListener('keydown', key); document.removeEventListener('visibilitychange', hide); fs.off(); }
  return () => { if (!over) save(); if (restart) restart(); else stop(); clearTimeout(saveT); };
}

// ---- Battle ----
async function battle(host, id, ctx) {
  let v, skew = 0, b, tick, queue = [], busy = false, dead = false, shown = ''; const fs = fullscreen(ctx), now = () => Date.now() + skew;
  const bar = (n, me) => { const f = h('i'), t = h('small'); return { el: h('div.racer', { class: me ? 'me' : '' }, h('span', n), h('div.track', f), t), set(x, tot, err) { f.style.width = (tot ? x / tot * 100 : 0) + '%'; t.textContent = `${x}/${tot}`; t.title = plural(err, 'erreur'); } }; };
  let mine, theirs; const time = h('span.time', '00:00'), main = h('main.game.duel'), help = h('p.help', { role: 'status' }), veil = h('div.veil', { hidden: true });
  const post = (a, d) => api('POST', `/sudoku/battles/${id}/${a}`, d);
  function apply(n) {
    if (dead || (v && n.now < v.now)) return; v = n; skew = n.now - Date.now();
    if (n.puzzle && b) {
      n.grid.split('').forEach((c, i) => { if (c !== '0' && b.s.grid[i] === '0') { b.s.grid[i] = c; b.clearPeers(i, +c); } }); b.draw();
    }
    draw();
  }
  function draw() {
    const phase = v.state === 'active' ? (v.puzzle ? 'play' : 'count') : v.state;
    if (phase !== shown) {
      shown = phase; main.replaceChildren();
      const top = extra => h('header.gamebar', ibtn('back', 'Quitter', quit), h('div.gt', h('b', 'Battle'), h('span.muted', 'Niveau ' + level(v.level).toLowerCase())), ...extra.flat());
      if (phase === 'pending') main.append(top([fs.button[0]]), h('div.wait', h('h1', v.incoming ? `${v.opponent.name} te défie` : `En attente de ${v.opponent.name}`), h('p', v.incoming ? 'Même grille, départ en même temps. Une erreur coûte 10 secondes.' : v.opponent.online ? 'Le défi vient de s’afficher sur son écran.' : 'Pas connecté pour l’instant. Le défi reste ouvert 15 minutes.'),
        h('div.row', v.incoming ? [h('button.btn', { onclick: act(async () => apply(await post('decline'))) }, 'Refuser'), h('button.btn.main', { onclick: act(async () => apply(await post('accept'))) }, 'Accepter')] : h('button.btn', { onclick: act(async () => apply(await post('decline'))) }, 'Annuler le défi'))));
      else if (phase === 'declined') main.append(top([fs.button[0]]), h('div.wait', h('h1', v.reason === 'expired' ? 'Défi expiré' : v.reason === 'cancelled' ? 'Défi annulé' : 'Défi refusé'), h('button.btn.main', { onclick: () => ctx.go('sudoku') }, 'Retour au sudoku')));
      else if (phase === 'count') main.append(top([fs.button[0]]), h('div.wait', h('h1', `Toi contre ${v.opponent.name}`), h('p.go', '')));
      else {
        if (!b) {
          if (!v.puzzle) { main.append(top([fs.button[0]]), h('div.wait', h('h1', v.won ? 'Gagné par forfait' : 'Battle terminée'), h('button.btn.main', { onclick: () => ctx.go('sudoku') }, 'Retour au sudoku'))); return; }
          b = board({ puzzle: v.puzzle, tools: [h('button.tool', { onclick: () => { if (b.s.sel >= 0 && !b.s.locked) { b.s.notes[b.s.sel] = 0; b.draw(); } } }, icon('erase'), h('span', 'Effacer les notes'))], onDigit(i, d, pen) { if (b.s.grid[i] !== '0') return; if (pen) { b.s.notes[i] ^= 1 << (d - 1); b.draw(); } else { queue.push([i, d]); pump(); } } });
          b.s.grid = [...v.grid]; b.draw(); mine = bar('Toi', true); theirs = bar(v.opponent.name);
        }
        if (phase === 'ended') { b.s.locked = true; b.s.sel = -1; b.s.wrong.clear(); help.textContent = ''; b.draw(); if (v.won) b.wave(); veil.hidden = true; queue = []; }
        main.append(top([time, fs.button]), h('div.stage', h('div.boardbox', b.el, veil)), h('div.side', h('div.race', mine.el, theirs.el), help, phase === 'play' ? b.pad : h('div.result',
          h('h2', v.reason === 'expired' ? 'Temps écoulé' : v.won ? 'Gagné' : 'Perdu'), h('p', v.reason === 'forfeit' ? (v.won ? `${v.opponent.name} a abandonné.` : 'Tu as abandonné.') : v.reason === 'expired' ? 'Personne n’a terminé la grille.' : `${v.won ? 'Tu termines' : v.opponent.name + ' termine'} en ${clock((v.endedAt - v.startAt) / 1000)}. Tes erreurs : ${v.errors}, les siennes : ${v.theirErrors}.`),
          h('div.row', h('button.btn', { onclick: () => ctx.go('sudoku') }, 'Retour'), h('button.btn.main', { onclick: act(async () => { const n = await api('POST', '/sudoku/battles', { opponent: v.opponent.id, level: v.level }); ctx.go('sudoku/battle/' + n.id); }) }, 'Revanche')))));
      }
    }
    if (b && mine) { mine.set(v.mine, v.total, v.errors); theirs.set(v.theirs, v.total, v.theirErrors); }
  }
  async function pump() { // les coups partent un par un : l'ordre d'arrivée au serveur fait foi
    if (busy) return; busy = true;
    while (queue.length && !dead) {
      const [cell, value] = queue.shift(); if (b.s.grid[cell] !== '0') continue;
      try { const r = await post('move', { cell, value }); apply(r); if (r.result === 'wrong') { queue = []; b.s.sel = cell; b.s.wrong = new Set([cell]); help.textContent = `Le ${value} ne va pas ici.`; b.draw(); beat(); } else if (r.result === 'ok') { help.textContent = ''; b.s.wrong.clear(); } }
      catch (e) { queue = []; oops(e); }
    }
    busy = false;
  }
  let asked = 0;
  function beat() {
    if (!v) return;
    if (shown === 'count') { const s = Math.ceil((v.startAt - now()) / 1000), p = main.querySelector('.go'); if (p && p.textContent !== String(Math.max(s, 1))) p.replaceWith(h('p.go', Math.max(s, 1))); if (s <= 0 && Date.now() - asked > 400) { asked = Date.now(); load(); } }
    if (shown === 'play') { time.textContent = clock((now() - v.startAt) / 1000); const w = Math.ceil((v.blockedUntil - now()) / 1000), on = w > 0; if (on !== b.s.locked) { b.s.locked = on; veil.hidden = !on; if (!on) { b.s.wrong.clear(); help.textContent = ''; b.draw(); } } if (on) veil.replaceChildren(h('b', w), h('span', 'secondes de pénalité')); }
    if (shown === 'ended' && v.startAt && v.endedAt) time.textContent = clock((v.endedAt - v.startAt) / 1000);
  }
  const quit = () => shown === 'play' || shown === 'count' ? confirmSheet('Quitter la battle ?', `Tu peux abandonner, ce qui donne la victoire à ${v.opponent.name}, ou fermer cette fenêtre pour continuer.`, 'Abandonner', async () => { apply(await post('forfeit')); ctx.go('sudoku'); }) : ctx.go('sudoku');
  const load = async () => apply(await api('GET', '/sudoku/battles/' + id));
  await load(); host.append(main); beat(); tick = setInterval(beat, 100);
  const key = e => { if (b && shown === 'play') b.key(e); }; document.addEventListener('keydown', key);
  const off = [ctx.on('battle', d => d.battle.id === v.id && apply(d.battle)), ctx.on('resume', () => load().catch(() => {}))];
  return () => { dead = true; clearInterval(tick); document.removeEventListener('keydown', key); off.forEach(f => f()); fs.off(); };
}

// ---- Accueil du sudoku ----
async function lobby(host, ctx) {
  async function draw() {
    let d; try { d = await api('GET', '/sudoku'); } catch (e) { const l = ctx.store.get('solo'); if (!e.offline || l?.uid !== ctx.me.id) throw e; d = { solo: l, battles: [], opponents: [], stats: [], score: { won: 0, lost: 0 } }; }
    const start = l => act(async () => { const go = async () => { ctx.store.del('solo'); await api('POST', '/sudoku/solo', { level: l }); ctx.go('sudoku/partie'); }; if (d.solo) confirmSheet('Commencer une nouvelle grille ?', `Ta partie en cours (niveau ${level(d.solo.level).toLowerCase()}) sera remplacée.`, 'Remplacer', go); else await go(); });
    const challenge = o => { const l = select(LEVELS.map(l => [l.id, l.name]), 'moyen'); const s = sheet(`Défier ${o.name}`, form([field('Niveau', l), h('p.muted', 'Même grille, départ en même temps, première grille juste gagnante. Chaque erreur bloque 10 secondes.')], 'Envoyer le défi', async () => { const n = await api('POST', '/sudoku/battles', { opponent: o.id, level: l.value }); s.close(); ctx.go('sudoku/battle/' + n.id); })); };
    host.replaceChildren(ctx.page('Sudoku', { back: ctx.gamesOnly() ? '' : 'jeux' },
      d.battles.map(b => h('button.item.call', { onclick: () => ctx.go('sudoku/battle/' + b.id) }, h('span.grow', h('b', b.state === 'active' ? `Battle en cours contre ${b.opponent.name}` : b.incoming ? `${b.opponent.name} te défie` : `Défi envoyé à ${b.opponent.name}`), h('small', level(b.level))), h('span', b.incoming && b.state === 'pending' ? 'Répondre' : 'Ouvrir'))),
      d.solo && h('div.resume', h('a', { href: '#/sudoku/partie' }, icon('play'), h('span', h('b', 'Reprendre'), h('span', `${level(d.solo.level)}, ${clock(d.solo.seconds)}, ${Math.round(100 * (1 - (d.solo.grid.split('0').length - 1) / (d.solo.puzzle.split('0').length - 1)))} % remplie`))),
        ibtn('trash', 'Supprimer cette partie', () => confirmSheet('Supprimer cette partie ?', 'La grille en cours sera perdue. Tes records ne changent pas.', 'Supprimer', async () => { await api('DELETE', '/sudoku/solo'); ctx.store.del('solo'); await draw(); }))),
      h('h2.sec', 'Nouvelle grille'), h('div.levels', LEVELS.map((l, i) => { const s = d.stats.find(x => x.level === l.id); return h('button.level', { onclick: start(l.id) }, levelArt(i + 1), h('span', h('b', l.name), h('small', l.desc), h('small.best', s ? `Record ${clock(s.best)}, ${plural(s.played, 'grille')}` : 'Pas encore jouée'))); })),
      h('h2.sec', 'Battle', h('small', `${plural(d.score.won, 'victoire')}, ${plural(d.score.lost, 'défaite')}`)),
      d.opponents.length ? h('div.list', d.opponents.map(o => h('button.item', { onclick: () => challenge(o) }, h('span.av', { class: o.online ? 'on' : '' }, o.name[0].toUpperCase()), h('span.grow', h('b', o.name), h('small', `${o.online ? 'En ligne. ' : ''}${o.won + o.lost ? `Toi ${o.won}, ${o.name} ${o.lost}` : 'Aucune battle ensemble'}`)), h('span.go2', 'Défier')))) : h('p.muted', 'Personne à défier pour l’instant : il faut partager un groupe avec un autre joueur.')));
  }
  await draw(); const again = () => draw().catch(() => {}), off = [ctx.on('battle', again), ctx.on('resume', again)]; return () => off.forEach(f => f());
}
export default {
  id: 'sudoku', path: 'sudoku', name: 'Sudoku', icon: 'grid', color: 'blue',
  render: (host, [a, id], ctx) => a === 'partie' ? solo(host, ctx) : a === 'battle' ? battle(host, id, ctx) : lobby(host, ctx),
  place(d) {
    const s = d?.solo, b = d?.battles?.[0], left = s && s.puzzle.split('0').length - 1;
    return { art: towerArt(s ? (left - (s.grid.split('0').length - 1)) / left : 0, !!b), state: b ? 'challenge' : s ? 'progress' : null,
      text: b ? (b.state === 'active' ? `Battle en cours contre ${b.opponent.name}` : b.incoming ? `${b.opponent.name} te défie` : `Défi envoyé à ${b.opponent.name}`) : s ? `grille ${{ facile: 'facile', moyen: 'moyenne', difficile: 'difficile', expert: 'expert' }[s.level]}, ${clock(s.seconds)}` : 'Solo ou battle à deux',
      action: b ? [b.state === 'active' ? 'Rejoindre' : b.incoming ? 'Répondre' : 'Voir le défi', 'sudoku/battle/' + b.id] : s ? ['Reprendre', 'sudoku/partie'] : ['Jouer', 'sudoku'] };
  },
};
