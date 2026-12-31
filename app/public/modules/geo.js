import { h, api, icon, ibtn, act, clock, oops, plural } from '../ui.js';
import { fullscreen } from '../play.js';
import { gainCard, gameLevel, confetti } from './progress.js';
import { recent } from './history.js';
import { globeArt } from '../scene.js';
import { QUIZZES, MODES, POINTS } from '../shared/geo.js';

const SELF = { name: 'Géographie', titles: ['Hameau', 'Village', 'Ville', 'Région', 'Pays', 'Monde'] }, NS = 'http://www.w3.org/2000/svg', TILES = { pc: 'Paris et petite couronne' };
const num = n => n.toLocaleString('fr-FR'), s = (t, a = {}, ...k) => { const e = document.createElementNS(NS, t); for (const x in a) if (a[x] !== null) e.setAttribute(x, a[x]); e.append(...k); return e; };
let cache; const load = async () => cache ??= await fetch('/maps/france.json').then(r => { if (!r.ok) throw new Error('Carte indisponible.'); return r.json(); });
const ranks = l => h('ol.ranks', l.map((r, i) => h('li', { class: r.me ? 'me' : '' }, h('b', i + 1), h('span.grow', r.me ? 'Toi' : r.name, h('small', `${r.errors ? plural(r.errors, 'erreur') : 'Sans faute'}, ${clock(r.seconds)}`)), h('span', `${num(r.points)} pts`))));

// ---- La carte : zoom à deux doigts ou à la molette, déplacement, étiquettes ----
function buildMap(data, layer, onPick) {
  const items = data[layer], tiles = data.maps.filter(m => m.id !== 'met' && (m.id !== 'pc' || layer === 'dep')), met = data.maps[0], shapes = {}, roots = {};
  for (const m of [met, ...tiles]) roots[m.id] = s('svg', { viewBox: `0 0 ${m.w} ${m.h}`, class: 'gmap', role: 'group', 'aria-label': TILES[m.id] || (m.id === 'met' ? 'France métropolitaine' : 'Outre-mer') }, s('g', { class: 'gs' }), s('g', { class: 'gl' }));
  for (const [id, it] of Object.entries(items)) shapes[id] = it.d.map(([m, d, x, y]) => { const p = s('path', { d, class: 'gp c' + it.c, 'data-id': id }); roots[m].firstChild.append(p); return { p, m, x, y }; });
  const main = h('div.gmain', roots.met), reset = h('button.btn.gzoom', { hidden: true, onclick: () => { v = { x: 0, y: 0, k: 1 }; paint(); } }, 'Voir toute la carte'); main.append(reset);
  const strip = h('div.gtiles', tiles.map(m => h('div.gtile', { 'data-m': m.id }, roots[m.id])));
  let v = { x: 0, y: 0, k: 1 }; const pts = new Map(); let moved = false, pinch = null;
  const paint = () => { v.k = Math.min(8, Math.max(1, v.k)); const w = met.w / v.k, hh = met.h / v.k; v.x = Math.min(met.w - w, Math.max(0, v.x)); v.y = Math.min(met.h - hh, Math.max(0, v.y)); roots.met.setAttribute('viewBox', `${v.x} ${v.y} ${w} ${hh}`); roots.met.style.setProperty('--k', 1 / v.k); reset.hidden = v.k < 1.05; };
  // Position de l'écran vers la carte : le dessin est centré dans son cadre.
  const at = (x, y) => { const r = roots.met.getBoundingClientRect(), u = Math.max(met.w / v.k / r.width, met.h / v.k / r.height); return [v.x + met.w / v.k / 2 + (x - r.left - r.width / 2) * u, v.y + met.h / v.k / 2 + (y - r.top - r.height / 2) * u, u]; };
  const zoom = (f, x, y) => { const [a, b] = at(x, y), k = v.k; v.k = Math.min(8, Math.max(1, v.k * f)); const q = k / v.k; v.x = a - (a - v.x) * q; v.y = b - (b - v.y) * q; paint(); };
  // Une cible minuscule reste atteignable au doigt : on cherche autour du point touché.
  const hit = (x, y, box) => { const id = (a, b) => { const e = document.elementFromPoint(a, b); return box.contains(e) ? e.dataset?.id : null; }; let r = id(x, y); for (const d of [5, 10, 15]) for (let i = 0; i < 8 && !r; i++) r = id(x + Math.cos(i * Math.PI / 4) * d, y + Math.sin(i * Math.PI / 4) * d); return r; };
  main.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY / 350), e.clientX, e.clientY); }, { passive: false });
  main.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; main.setPointerCapture(e.pointerId); if (!pts.size) moved = false; pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); if (pts.size === 2) { moved = true; pinch = null; } });
  main.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; const ox = p.x, oy = p.y; p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 1) { if (!moved && Math.hypot(p.x - p.x0, p.y - p.y0) < 9) return; const u = at(0, 0)[2]; if (!moved) { moved = true; return; } v.x -= (p.x - ox) * u; v.y -= (p.y - oy) * u; paint(); return; }
    const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2; if (pinch) { const u = at(0, 0)[2]; v.x -= (cx - pinch.cx) * u; v.y -= (cy - pinch.cy) * u; zoom(d / pinch.d, cx, cy); } pinch = { d, cx, cy };
  });
  const end = e => { if (!pts.delete(e.pointerId)) return; pinch = null; if (!pts.size && !moved && e.type === 'pointerup') { const id = hit(e.clientX, e.clientY, roots.met); if (id) onPick(id); } }; main.addEventListener('pointerup', end); main.addEventListener('pointercancel', end);
  strip.addEventListener('click', e => { const t = e.target.closest('.gtile'); if (!t) return; const id = t.dataset.m === 'pc' ? hit(e.clientX, e.clientY, t) : Object.keys(shapes).find(k => shapes[k][0].m === t.dataset.m); if (id) onPick(id); });
  const cut = n => { const w = n.split(/(?<=[-\s])/), o = ['']; for (const x of w) if ((o.at(-1) + x).length > 12 && o.at(-1)) o.push(x); else o[o.length - 1] += x; return o; };
  const label = (id, cls = '', text = items[id].n) => shapes[id].map(({ m, x, y }) => { const big = m !== 'met', l = cut(text), z = big ? 130 : layer === 'reg' ? 98 : 84, half = Math.max(...l.map(c => c.length)) * z * .46, X = big ? x : Math.min(met.w - half, Math.max(half, x)), t = s('text', { class: 'gn ' + cls, 'font-size': z, ...(big ? {} : { 'data-z': z }) }, ...l.map((c, i) => s('tspan', { x: big && m !== 'pc' ? data.maps.find(q => q.id === m).w / 2 : X, y: y + (i - (l.length - 1) / 2) * z + z * .35 }, c.trim()))); roots[m].lastChild.append(t); return t; });
  paint();
  return { main, strip, items, label, clear: () => { for (const m in roots) roots[m].lastChild.replaceChildren(); }, mark: (id, c, on = true) => shapes[id].forEach(x => { x.p.classList.toggle(c, on); if (on) x.p.parentNode.append(x.p); }), wipe: () => { for (const id in shapes) shapes[id].forEach(x => { x.p.setAttribute('class', 'gp c' + items[id].c); }); }, reset: () => { v = { x: 0, y: 0, k: 1 }; paint(); }, all: c => { for (const m in roots) roots[m].classList.toggle(c, true); }, none: c => { for (const m in roots) roots[m].classList.remove(c); } };
}

async function play(host, ctx) {
  const pref = ctx.store.get('geo') || {}, quiz = QUIZZES.find(q => q.id === pref.quiz) || QUIZZES[0], mode = MODES.find(m => m.id === pref.mode) || MODES[1], data = await load();
  const fs = fullscreen(ctx), time = h('span.time', '00:00'), ask = h('div.ask', { role: 'status', 'aria-live': 'polite' }), side = h('div.side'), quit = () => ctx.go('carte'); let run, i = 0, miss = {}, total = 0, t0 = 0, lock = true, dead = false, over = false, drill = false, timers = [];
  const map = buildMap(data, quiz.layer, pick), later = (f, ms) => timers.push(setTimeout(() => !dead && f(), ms));
  const bar = h('i'), score = h('b'), stats = h('div.gstats', h('div.track', bar), score);
  const lives = () => h('span.lives', { 'aria-label': `${3 - (miss[run.ids[i]] || 0)} essais` }, [0, 1, 2].map(k => h('i', { class: k < 3 - (miss[run.ids[i]] || 0) ? 'on' : '' })));
  function question() { if (i >= run.ids.length) { finish(); return; } if (mode.id !== 'facile' && !drill) { map.wipe(); map.clear(); } lock = false; draw(); }
  function draw(msg) { ask.className = 'ask'; ask.replaceChildren(h('small', `${i + 1} / ${run.ids.length}`), h('h1', map.items[run.ids[i]].n), lives()); bar.style.width = i / run.ids.length * 100 + '%'; score.textContent = `${num(total)} pts`; side.replaceChildren(stats, h('p.help', msg || (i || miss[run.ids[0]] ? '' : quiz.layer === 'dep' ? 'Touche le bon endroit. Deux doigts pour zoomer.' : 'Touche le bon endroit sur la carte.'))); }
  function pick(id) {
    if (over) { map.clear(); map.label(id, 'tip'); side.querySelector('.help')?.replaceChildren(`${map.items[id].n}${quiz.layer === 'dep' ? `, ${id}, ${data.reg[map.items[id].r].n}` : ''}`); return; }
    if (lock) return; const want = run.ids[i], n = miss[want] || 0;
    if (id === want) { lock = true; total += POINTS[n]; map.clear(); found(); map.mark(id, 'k' + n); map.label(id, 'tip'); ask.classList.add('ok'); score.textContent = `${num(total)} pts`; later(() => { i++; map.clear(); found(); question(); }, 750); return; }
    if (miss[want] && map.items[id].bad === run.key + want) return; map.items[id].bad = run.key + want; miss[want] = n + 1; map.mark(id, 'bad'); map.label(id, 'tip no'); later(() => { map.mark(id, 'bad', false); if (!lock) { map.clear(); found(); } }, 1300);
    if (n + 1 < 3) { draw(`Tu as touché : ${map.items[id].n}.`); ask.classList.add('ko'); return; }
    lock = true; draw('La bonne réponse clignote sur la carte.'); map.reset(); map.mark(want, 'k3'); map.mark(want, 'blink'); later(() => map.label(want, 'tip'), 50); later(() => { map.mark(want, 'blink', false); i++; map.clear(); found(); question(); }, 2600);
  }
  const found = () => (mode.id === 'facile' || drill) && run.ids.slice(0, i).forEach(id => map.label(id, '', quiz.layer === 'dep' ? id : undefined));
  async function finish() {
    over = true; lock = true; map.reset(); map.none('blank'); map.wipe(); map.clear(); map.all('done'); for (const id of run.ids) map.mark(id, 'k' + (miss[id] || 0)); if (quiz.layer === 'reg') run.ids.forEach(id => map.label(id)); bar.style.width = '100%';
    const wrong = run.ids.filter(id => miss[id]), again = act(async () => begin(await api('POST', '/geo/start', { quiz: quiz.id, mode: mode.id }))), errs = Object.values(miss).reduce((a, n) => a + Math.min(3, n), 0); time.textContent = '';
    // En tête, une seule chose à lire : le record s'il y en a un, puis le score.
    const headline = r => {
      const gap = r?.best && (r.points - r.best.points ? `${num(r.points - r.best.points)} points de mieux` : `${plural(r.best.seconds - r.seconds, 'seconde')} de mieux`); ask.className = 'ask over';
      if (drill) { ask.replaceChildren(h('h1', wrong.length ? `Encore ${wrong.length} à revoir` : 'Tout est su'), h('p.muted', 'Une révision ne change pas tes records.')); return; }
      ask.replaceChildren(...[r?.record && h('div.newrec', !calm && confetti(), icon('trophy'), h('span', r.first ? 'Premier record' : 'Nouveau record', gap && h('small', gap))), h('p.bigscore', h('b', num(total)), ` / ${num(100 * run.ids.length)}`), h('p.muted', [errs ? plural(errs, 'erreur') : 'Sans faute', r && clock(r.seconds), r && !r.record && `record ${num(r.best.points)} en ${clock(r.best.seconds)}`].filter(Boolean).join(', '))].filter(Boolean));
    };
    const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; headline(); side.replaceChildren();
    let r = null; if (!drill) { try { r = await api('POST', '/geo/finish', { key: run.key, misses: miss }); } catch (e) { if (dead) return; oops(e); if (e.offline) { side.replaceChildren(h('p', 'Le score n’a pas pu être envoyé.'), h('button.btn.main', { onclick: act(finish) }, 'Réessayer')); return; } } if (dead) return; if (r) headline(r); }
    const me = r ? r.board.findIndex(x => x.me) + 1 : 0;
    side.replaceChildren(h('div.gend', r && gainCard(SELF, r.gain, true), h('div.acts', h('button.btn.main.wide', { onclick: again }, 'Rejouer'), wrong.length > 0 && h('button.btn.wide', { onclick: () => begin({ key: Date.now(), ids: wrong.sort(() => Math.random() - .5) }, true) }, wrong.length > 1 ? `Réviser mes ${wrong.length} erreurs` : 'Réviser mon erreur')),
      quiz.layer === 'dep' && h('p.help', 'Touche la carte pour lire un nom.'), r?.board.length > 1 && h('details.grank', h('summary', me === 1 ? 'Tu es en tête du classement' : `Tu es ${me}e sur ${r.board.length} au classement`, icon('down')), ranks(r.board))));
  }
  function begin(n, d = false) { timers.forEach(clearTimeout); timers = []; run = n; drill = d; i = 0; miss = {}; total = 0; over = false; t0 = Date.now(); map.none('done'); map.wipe(); map.clear(); map.reset(); if (mode.id === 'expert' && !d) map.all('blank'); question(); }
  const tick = setInterval(() => { if (!over && t0) time.textContent = clock((Date.now() - t0) / 1000); }, 500), stop = () => { dead = true; timers.forEach(clearTimeout); clearInterval(tick); fs.off(); };
  try { const n = await api('POST', '/geo/start', { quiz: quiz.id, mode: mode.id }); host.append(h('main.game.geogame', { class: quiz.layer === 'dep' ? 'six' : '' }, h('header.gamebar', ibtn('back', 'Retour à la géographie', quit), h('div.gt', h('b', mode.name)), time, ...fs.button), ask, h('div.gstage', map.main, map.strip), side)); begin(n); } catch (e) { stop(); document.body.classList.remove('immersive', 'day', 'dark'); throw e; }
  return stop;
}

// ---- Dans l'Arène ----
const arena = {
  say: 'Mêmes lieux pour tous, chacun à son rythme',
  async open({ v, send }) {
    const data = await load(), layer = QUIZZES.find(q => q.id === v.mine.quiz).layer, ask = h('div.ask', { role: 'status', 'aria-live': 'polite' }), side = h('div.side'), bar = h('i'), score = h('b'), help = h('p.help'), timers = []; let m = v.mine, lock = false, dead = false, shown = -1;
    const map = buildMap(data, layer, pick), later = (f, ms) => timers.push(setTimeout(() => !dead && f(), ms)); side.append(h('div.gstats', h('div.track', bar), score), help);
    function draw() { bar.style.width = m.i / m.total * 100 + '%'; score.textContent = `${num(m.points)} pts`; if (!m.target) { ask.replaceChildren(h('h1', 'Terminé')); return; } ask.className = 'ask'; ask.replaceChildren(h('small', `${m.i + 1} / ${m.total}`), h('h1', map.items[m.target].n), h('span.lives', { 'aria-label': `${3 - m.errors} essais` }, [0, 1, 2].map(k => h('i', { class: k < 3 - m.errors ? 'on' : '' })))); shown = m.i; }
    async function pick(id) {
      if (lock || !m.target) return; lock = true; const i = m.i; let r; try { r = await send({ id, i }); } catch (e) { lock = false; oops(e); return; } if (dead) return;
      const next = ms => later(() => { map.wipe(); map.clear(); lock = false; draw(); }, ms); help.textContent = '';
      if (r.hit) { map.mark(id, 'k' + r.errors); map.label(id, 'tip'); ask.classList.add('ok'); next(550); }
      else if (r.want) { map.reset(); map.mark(id, 'bad'); map.mark(r.want, 'k3'); map.mark(r.want, 'blink'); later(() => map.label(r.want, 'tip'), 50); next(2000); }
      else { map.mark(id, 'bad'); map.label(id, 'tip no'); draw(); ask.classList.add('ko'); later(() => { lock = false; }, 250); later(() => { if (!lock) { map.wipe(); map.clear(); } }, 1100); }
    }
    draw(); return { cls: 'geogame' + (layer === 'dep' ? ' six' : ''), nodes: [ask, h('div.gstage', map.main, map.strip), side], side, pause: 900, stop: () => { dead = true; timers.forEach(clearTimeout); }, update(n) { m = n; if (!lock && shown !== n.i) draw(); else { score.textContent = `${num(n.points)} pts`; bar.style.width = n.i / n.total * 100 + '%'; } } };
  },
};

async function lobby(host, ctx) {
  const [d, data] = await Promise.all([api('GET', '/geo'), load()]), pref = ctx.store.get('geo') || {}; let quiz = pref.quiz || 'reg', mode = pref.mode || 'normal'; const box = h('div.stack'), rec = h('div.stack');
  const mini = layer => s('svg', { viewBox: `0 0 ${data.maps[0].w} ${data.maps[0].h}`, class: 'gmini', 'aria-hidden': 'true' }, ...Object.values(data[layer]).filter(x => x.d[0][0] === 'met').map(x => s('path', { d: x.d[0][1], class: 'gp c' + x.c })));
  function draw() {
    const b = d.boards[quiz + ':' + mode], mine = b.find(r => r.me), m = MODES.find(m => m.id === mode);
    box.replaceChildren(h('div.gquiz', QUIZZES.map(q => { const best = d.boards[q.id + ':' + mode].find(r => r.me); return h('button', { 'aria-pressed': String(q.id === quiz), onclick: () => { quiz = q.id; draw(); } }, mini(q.layer), h('span', h('b', q.name), h('small', q.desc), h('small.best', best ? `Record ${Math.round(best.points / q.count)} %` : 'Pas encore jouée'))); })),
      h('div', h('div.chips.wrap', MODES.map(x => h('button.chip', { 'aria-pressed': String(x.id === mode), onclick: () => { mode = x.id; draw(); } }, x.name))), h('p.muted', m.desc)), h('button.btn.main.wide', { onclick: () => { ctx.store.set('geo', { quiz, mode }); ctx.go('carte/jouer'); } }, icon('play'), 'Jouer'));
    rec.replaceChildren(h('h2.sec', 'Records', h('small', `${QUIZZES.find(q => q.id === quiz).name}, ${m.name.toLowerCase()}`)), b.length ? ranks(b) : h('p.muted', 'Personne n’a encore joué cette carte à ce niveau.'));
  }
  draw(); host.append(ctx.page('Géographie', { back: ctx.gamesOnly() ? '' : 'jeux' }, gameLevel(SELF, d.xp, true), box, rec, recent('geo'), h('p.muted', 'Contours : IGN, Admin Express, édition 2018. Outre-mer et petite couronne sont agrandis.')));
}
export default {
  ...SELF, id: 'geo', path: 'carte', icon: 'map', color: 'amber',
  arena,
  render: (host, [a], ctx) => a === 'jouer' ? play(host, ctx) : lobby(host, ctx),
  place: d => ({ art: globeArt(), state: null, text: 'Régions et départements', more: d?.regions ? `Régions : ${Math.round(d.regions / 18)} %` : null, action: ['Jouer', 'carte'] }),
};
