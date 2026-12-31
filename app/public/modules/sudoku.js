import { h, api, icon, ibtn, act, sheet, confirmSheet, clock, toast, oops, plural, check } from '../ui.js';
import { fullscreen } from '../play.js';
import { gainCard, gameLevel } from './progress.js';
import { recent } from './history.js';
import { towerArt, levelArt } from '../scene.js';
import { LEVELS, PEERS, UNITS, ROW, COL, BOX, hint } from '../shared/sudoku.js';
const level = id => LEVELS.find(l => l.id === id)?.name || id;

// ---- Grille et pavé, communs au jeu seul et à l'Arène ----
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
// ---- Partie solo ----
async function solo(host, ctx) {
  const local = ctx.store.get('solo'); let g;
  try {
    g = (await api('GET', '/sudoku')).solo;
    if (local?.uid === ctx.me.id && local.dirty) { // des coups joués hors ligne n'ont pas encore été envoyés
      const r = await api('PUT', '/sudoku/solo', local); if (r.done) { ctx.store.del('solo'); toast(`Ta grille terminée hors ligne est enregistrée${r.gain ? `, +${r.gain.xp} XP` : ''}`); ctx.go('sudoku'); return; }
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
    b.pad.replaceChildren(h('div.result', h('h2', 'Grille terminée'), h('p.score', clock(seconds)), h('p', [r.record ? (r.best ? `Record battu, l’ancien était de ${clock(r.best)}` : 'Premier temps enregistré') : r.best && `Ton record : ${clock(r.best)}`, plural(errors, 'erreur'), plural(hints, 'indice')].filter(Boolean).join('. ') + '.'), gainCard(SELF, r.gain),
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

// ---- Dans l'Arène ----
const arena = {
  say: 'Même grille pour tous, une erreur coûte 10 secondes',
  open({ v, send, now }) {
    let m = v.mine, busy = false, queue = [], dead = false; const help = h('p.help', { role: 'status' }), veil = h('div.veil', { hidden: true });
    const b = board({ puzzle: m.puzzle, tools: [h('button.tool', { onclick: () => { if (b.s.sel >= 0 && !b.s.locked) { b.s.notes[b.s.sel] = 0; b.draw(); } } }, icon('erase'), h('span', 'Effacer les notes'))], onDigit(i, d, pen) { if (b.s.grid[i] !== '0') return; if (pen) { b.s.notes[i] ^= 1 << (d - 1); b.draw(); } else { queue.push([i, d]); pump(); } } });
    async function pump() { // les coups partent un par un : l'ordre d'arrivée au serveur fait foi
      if (busy) return; busy = true;
      while (queue.length && !dead) { const [cell, value] = queue.shift(); if (b.s.grid[cell] !== '0') continue;
        try { const r = await send({ cell, value }); if (r.wrong) { queue = []; b.s.sel = cell; b.s.wrong = new Set([cell]); help.textContent = `Le ${value} ne va pas ici.`; b.draw(); tick(); } else if (r.ok) { help.textContent = ''; b.s.wrong.clear(); } } catch (e) { queue = []; oops(e); } }
      busy = false;
    }
    let done = false; function tick() { if (done) return; const w = Math.ceil((m.blockedUntil - now()) / 1000), on = w > 0; if (on !== b.s.locked) { b.s.locked = on; veil.hidden = !on; if (!on) { b.s.wrong.clear(); help.textContent = ''; b.draw(); } } if (on) veil.replaceChildren(h('b', w), h('span', 'secondes de pénalité')); }
    const side = h('div.side', help, b.pad);
    return { nodes: [h('div.stage', h('div.boardbox', b.el, veil)), side], side, pause: 900, tick, key: e => b.key(e), stop: () => { dead = true; },
      update(n, all) { m = n; let news = false; n.grid.split('').forEach((c, i) => { if (c !== '0' && b.s.grid[i] === '0') { b.s.grid[i] = c; b.clearPeers(i, +c); news = true; } }); if (news) b.draw(); if ((all.done || all.state === 'over') && !done) { done = true; b.s.locked = true; b.s.sel = -1; veil.hidden = true; b.s.wrong.clear(); b.draw(); if (!n.grid.includes('0')) b.wave(); } } };
  },
};

// ---- Accueil du sudoku ----
async function lobby(host, ctx) {
  async function draw() {
    let d; try { d = await api('GET', '/sudoku'); } catch (e) { const l = ctx.store.get('solo'); if (!e.offline || l?.uid !== ctx.me.id) throw e; d = { solo: l, stats: [] }; }
    const start = l => act(async () => { const go = async () => { ctx.store.del('solo'); await api('POST', '/sudoku/solo', { level: l }); ctx.go('sudoku/partie'); }; if (d.solo) confirmSheet('Commencer une nouvelle grille ?', `Ta partie en cours (niveau ${level(d.solo.level).toLowerCase()}) sera remplacée.`, 'Remplacer', go); else await go(); });
    host.replaceChildren(ctx.page('Sudoku', { back: ctx.gamesOnly() ? '' : 'jeux' }, d.xp !== undefined && gameLevel(SELF, d.xp, true),
      d.solo && h('div.resume', h('a', { href: '#/sudoku/partie' }, icon('play'), h('span', h('b', 'Reprendre'), h('span', `${level(d.solo.level)}, ${clock(d.solo.seconds)}, ${Math.round(100 * (1 - (d.solo.grid.split('0').length - 1) / (d.solo.puzzle.split('0').length - 1)))} % remplie`))),
        ibtn('trash', 'Supprimer cette partie', () => confirmSheet('Supprimer cette partie ?', 'La grille en cours sera perdue. Tes records ne changent pas.', 'Supprimer', async () => { await api('DELETE', '/sudoku/solo'); ctx.store.del('solo'); await draw(); }))),
      h('h2.sec', 'Nouvelle grille'), h('div.levels', LEVELS.map((l, i) => { const s = d.stats.find(x => x.level === l.id); return h('button.level', { onclick: start(l.id) }, levelArt(i + 1), h('span', h('b', l.name), h('small', l.desc), h('small.best', s ? `Record ${clock(s.best)}, ${plural(s.played, 'grille')}` : 'Pas encore jouée'))); })),
      recent('sudoku')));
  }
  await draw(); const again = () => draw().catch(() => {}), off = [ctx.on('resume', again)]; return () => off.forEach(f => f());
}
const SELF = { name: 'Sudoku', titles: ['Case', 'Ligne', 'Colonne', 'Bloc', 'Grille', 'Grille d’or'] };
export default {
  ...SELF, id: 'sudoku', path: 'sudoku', icon: 'grid', color: 'blue',
  arena,
  render: (host, [a], ctx) => a === 'partie' ? solo(host, ctx) : lobby(host, ctx),
  place(d) {
    const s = d?.solo, left = s && s.puzzle.split('0').length - 1;
    return { art: towerArt(s ? (left - (s.grid.split('0').length - 1)) / left : 0), state: s ? 'progress' : null,
      text: s ? `grille ${{ facile: 'facile', moyen: 'moyenne', difficile: 'difficile', expert: 'expert' }[s.level]}, ${clock(s.seconds)}` : 'Quatre niveaux',
      action: s ? ['Reprendre', 'sudoku/partie'] : ['Jouer', 'sudoku'] };
  },
};
