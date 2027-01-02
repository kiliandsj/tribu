import { h, api, icon, ibtn, act, clock, oops, plural, fold, sheet } from '../ui.js';
import { fullscreen } from '../play.js';
import { gainCard, gameLevel, confetti } from './progress.js';
import { recent } from './history.js';
import { globeArt } from '../scene.js';
import { grid } from './rivals.js';
import { flagBoard, flagImg, options } from './flags.js';
import { duelBoard } from './duel.js';
import { THEMES, QUIZZES, POINTS, nearOf, farOf, cityPoints, quizOf, modesOf, poolOf, themeOf, isFlag, withCapitals, FAMILIES, familyOf, zoneOf, isPin, kmTo, duelOf } from '../shared/geo.js';

const SELF = { name: 'Géographie', titles: ['Hameau', 'Village', 'Ville', 'Région', 'Pays', 'Monde'] }, NS = 'http://www.w3.org/2000/svg', TILES = { pc: 'Paris et petite couronne' };
const num = n => n.toLocaleString('fr-FR'), s = (t, a = {}, ...k) => { const e = document.createElementNS(NS, t); for (const x in a) if (a[x] !== null) e.setAttribute(x, a[x]); e.append(...k); return e; };
const cache = {}, load = q => { const f = q?.map || 'france'; return cache[f] ??= fetch(`/maps/${f}.json`).then(r => { if (!r.ok) throw new Error('Carte indisponible.'); return r.json(); }).then(withCapitals).catch(e => { delete cache[f]; throw e; }); };
const slips = (q, n) => isPin(q) ? `${num(n)} km en moyenne` : n ? plural(n, 'erreur') : 'Sans faute', river = l => l.map(p => `M${p[0]} ${p[1]}l${p.slice(2).join(' ')}`).join('');
const ranks = (l, q) => h('ol.ranks', l.map((r, i) => h('li', { class: r.me ? 'me' : '' }, h('b', i + 1), h('span.grow', r.me ? 'Toi' : r.name, h('small', `${slips(q, r.errors)}, ${clock(r.seconds)}`)), h('span', `${num(r.points)} pts`))));

// ---- La carte : zoom à deux doigts ou à la molette, déplacement, étiquettes ----
function buildMap(data, layer, onPick, big) {
  const wet = layer === 'riv' || layer === 'lac', pinned = isPin(layer), area = ['mas', 'pay', 'mer', 'des'].includes(layer), flat = wet || pinned, items = big ? Object.fromEntries(Object.entries(data[layer]).filter(([, x]) => x.b)) : data[layer], many = layer === 'dep' || layer === 'pre', tiles = flat || area ? [] : data.maps.filter(m => m.id !== 'met' && (m.id !== 'pc' || many)), met = data.maps[0], shapes = {}, roots = {};
  for (const m of [met, ...tiles]) roots[m.id] = s('svg', { viewBox: `0 0 ${m.w} ${m.h}`, class: 'gmap', role: 'group', 'aria-label': TILES[m.id] || (m.id === 'met' ? 'France métropolitaine' : 'Outre-mer') }, s('g', { class: 'gs' }), s('g', { class: 'gl' }));
  // Fleuves et villes se posent sur la carte des régions, en fond.
  const css = id => wet ? 'gr' + (layer === 'lac' ? ' pond' : '') : 'gp c' + (items[id].k ?? items[id].c);
  if (flat || area) for (const it of [...Object.values(data.reg), ...(layer !== 'pay' && data.pay ? Object.values(data.pay) : [])]) if (it.d[0][0] === 'met') roots.met.firstChild.append(s('path', { d: it.d[0][1], class: 'gp base' }));
  // Repères pour placer les villes : cours d'eau, routes principales, grands axes.
  if (pinned) { const g = roots.met.firstChild; for (const it of Object.values(data.riv || {})) if (it.b || data.km < .2) g.append(s('path', { d: river(it.l), class: 'gu wet' })); for (const k of ['n', 'a', 'o']) if (data.road?.[k]) g.append(s('path', { d: data.road[k], class: 'gu ' + (k === 'o' ? 'a' : k) })); }
  if (wet) for (const [id, it] of Object.entries(items)) {
    const l = it.l.reduce((a, b) => b.length > a.length ? b : a), way = it.l.map(p => { let x = p[0], y = p[1]; const o = [[x, y]]; for (let i = 2; i < p.length; i += 2) o.push([x += p[i], y += p[i + 1]]); return o; }), mid = way[it.l.indexOf(l)], [x, y] = mid[mid.length >> 1], p = s('path', { d: river(it.l), class: css(id) }); roots.met.firstChild.append(p); shapes[id] = [{ p, m: 'met', x, y, way }];
  }
  if (!flat) for (const [id, it] of Object.entries(items)) shapes[id] = it.d.map(([m, d, x, y]) => { const p = s('path', { d, class: css(id), 'data-id': id }); roots[m].firstChild.append(p); return { p, m, x, y }; });
  // Les très petits pays, cerclés, restent au-dessus de leurs voisins.
  const tiny = layer === 'pay' ? Object.values(shapes).flat().map(x => x.p).filter(p => /a\d/.test(p.getAttribute('d'))) : [], raise = () => roots.met.firstChild.append(...tiny); raise();
  // Quelques villes, pour se situer sur les cartes de massifs.
  if (layer === 'mas') for (const [n, x, y] of data.town || []) { const end = x > met.w * .8; roots.met.firstChild.append(s('g', { class: 'gtown' }, s('circle', { cx: x, cy: y, r: 20 }), s('text', { x: x + (end ? -38 : 38), y: y + 26, 'text-anchor': end ? 'end' : null }, n))); }
  roots.met.setAttribute('aria-label', data.title || roots.met.getAttribute('aria-label')); const main = h('div.gmain', { css: { 'aspect-ratio': `${met.w} / ${met.h}` } }, roots.met), reset = h('button.btn.gzoom', { hidden: true, onclick: () => { v = { x: 0, y: 0, k: 1 }; paint(); } }, 'Voir toute la carte'); main.append(reset);
  const strip = tiles.length > 0 && h('div.gtiles', tiles.map(m => h('div.gtile', { 'data-m': m.id }, roots[m.id])));
  let v = { x: 0, y: 0, k: 1 }; const pts = new Map(); let moved = false, pinch = null;
  // Noms, points et épingles gardent leur taille quand la carte grossit : échelle posée en attribut autour de leur ancre (les transformations CSS du SVG varient d'un navigateur à l'autre).
  const held = '.gn, .gf, .pin > g, .dot circle', hold = e => e.setAttribute('transform', `scale(${(e.matches('.gn.tip') ? 1.5 : 1) / v.k})`);
  const paint = () => { v.k = Math.min(8, Math.max(1, v.k)); const w = met.w / v.k, hh = met.h / v.k; v.x = Math.min(met.w - w, Math.max(0, v.x)); v.y = Math.min(met.h - hh, Math.max(0, v.y)); roots.met.setAttribute('viewBox', `${v.x} ${v.y} ${w} ${hh}`); roots.met.lastChild.querySelectorAll(held).forEach(hold); reset.hidden = v.k < 1.05; roots.met.classList.toggle('close', v.k >= 1.8); };
  // Position de l'écran vers la carte : le dessin est centré dans son cadre.
  const at = (x, y) => { const r = roots.met.getBoundingClientRect(), u = Math.max(met.w / v.k / r.width, met.h / v.k / r.height); return [v.x + met.w / v.k / 2 + (x - r.left - r.width / 2) * u, v.y + met.h / v.k / 2 + (y - r.top - r.height / 2) * u, u]; };
  const zoom = (f, x, y) => { const [a, b] = at(x, y), k = v.k; v.k = Math.min(8, Math.max(1, v.k * f)); const q = k / v.k; v.x = a - (a - v.x) * q; v.y = b - (b - v.y) * q; paint(); };
  // Une cible minuscule reste atteignable au doigt : on cherche autour du point touché.
  const hit = (x, y, box) => { const id = (a, b) => { const e = document.elementFromPoint(a, b); return box.contains(e) ? e.dataset?.id : null; }; let r = id(x, y); for (const d of [5, 10, 15]) for (let i = 0; i < 8 && !r; i++) r = id(x + Math.cos(i * Math.PI / 4) * d, y + Math.sin(i * Math.PI / 4) * d); return r; };
  const nearest = (x, y) => { const [a, b, u] = at(x, y); let best = null, d = 24 * u; for (const id in shapes) for (const w of shapes[id][0].way) for (let i = 1; i < w.length; i++) { const [p, q] = w[i - 1], dx = w[i][0] - p, dy = w[i][1] - q, t = Math.min(1, Math.max(0, ((a - p) * dx + (b - q) * dy) / (dx * dx + dy * dy || 1))), e = Math.hypot(a - p - t * dx, b - q - t * dy); if (e < d) { d = e; best = id; } } return best; };
  main.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY / 350), e.clientX, e.clientY); }, { passive: false });
  main.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; main.setPointerCapture(e.pointerId); if (!pts.size) moved = false; pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); if (pts.size === 2) { moved = true; pinch = null; } });
  main.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; const ox = p.x, oy = p.y; p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 1) { if (!moved && Math.hypot(p.x - p.x0, p.y - p.y0) < 9) return; const u = at(0, 0)[2]; if (!moved) { moved = true; return; } v.x -= (p.x - ox) * u; v.y -= (p.y - oy) * u; paint(); return; }
    const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2; if (pinch) { const u = at(0, 0)[2]; v.x -= (cx - pinch.cx) * u; v.y -= (cy - pinch.cy) * u; zoom(d / pinch.d, cx, cy); } pinch = { d, cx, cy };
  });
  const end = e => { if (!pts.delete(e.pointerId)) return; pinch = null; if (!pts.size && !moved && e.type === 'pointerup') { const id = pinned ? at(e.clientX, e.clientY).slice(0, 2).map(Math.round) : wet ? nearest(e.clientX, e.clientY) : hit(e.clientX, e.clientY, roots.met); if (id) onPick(id); } }; main.addEventListener('pointerup', end); main.addEventListener('pointercancel', end);
  if (strip) strip.addEventListener('click', e => { const t = e.target.closest('.gtile'); if (!t) return; const id = t.dataset.m === 'pc' ? hit(e.clientX, e.clientY, t) : Object.keys(shapes).find(k => shapes[k][0].m === t.dataset.m); if (id) onPick(id); });
  const cut = n => { const w = n.split(/(?<=[-\s])/), o = ['']; for (const x of w) if ((o.at(-1) + x).length > 12 && o.at(-1)) o.push(x); else o[o.length - 1] += x; return o; };
  const put = (...k) => { roots.met.lastChild.append(...k); for (const g of k) g.querySelectorAll(held).forEach(hold); return k[0]; };
  const pin = (x, y, c = '') => put(s('g', { class: 'pin ' + c, transform: `translate(${x} ${y})` }, s('g', {}, s('path', { d: 'M0 0C-25-95-110-150-110-235a110 110 0 1 1 220 0C110-150 25-95 0 0z' }), s('circle', { cy: -235, r: 42 })))), dot = (id, c = '') => put(s('g', { class: 'dot ' + c, transform: `translate(${items[id].x} ${items[id].y})` }, s('circle', { r: 34 }))), link = (x, y, id) => put(s('path', { class: 'glink', d: `M${x} ${y}L${items[id].x} ${items[id].y}` }));
  const shapeLabel = (id, cls = '', text = items[id].n) => shapes[id].map(({ m, x, y }) => { const big = m !== 'met', l = cut(text), z = big ? 130 : many ? 84 : area ? layer === 'pay' ? 80 : 92 : 98, half = Math.max(...l.map(c => c.length)) * z * .46, X = big ? x : Math.min(met.w - half, Math.max(half, x)), t = s('text', { class: 'gn ' + cls, 'font-size': z }, ...l.map((c, i) => s('tspan', { x: 0, y: (i - (l.length - 1) / 2) * z + z * .35 }, c.trim()))), ax = big && m !== 'pc' ? data.maps.find(q => q.id === m).w / 2 : X, g = s('g', { transform: `translate(${ax} ${y})` }, t); if (big) roots[m].lastChild.append(g); else put(g);
    // Massifs serrés : un nom qui en couvrirait un autre attend le zoom.
    if (area && !cls.includes('tip')) { const at = e => { const r = e.getBBox(), [, dx, dy] = /\((\S+) (\S+)\)/.exec(e.parentNode.getAttribute('transform')); return { x: r.x + +dx, y: r.y + +dy, width: r.width, height: r.height }; }, a = at(t), hits = o => { const b = at(o); return a.x < b.x + b.width && b.x < a.x + a.width && a.y + z * .2 < b.y + b.height && b.y + z * .2 < a.y + a.height; }; if ([...roots.met.lastChild.querySelectorAll('.gn:not(.later,.tip)')].some(o => o !== t && hits(o))) t.classList.add('later'); }
    return t; });
  // Villes et cours d'eau : la place de chaque nom est calculée d'avance (france.json), aucun n'en recouvre un autre.
  // Une réponse (tip) s'écrit en plus grand, du côté laissé libre par l'épingle.
  const flatLabel = (id, cls = '', from) => {
    const it = items[id], tip = cls.includes('tip'), water = wet, z = (data.sz[layer] || [104, 120])[big ? 1 : 0] * (tip ? 1.3 : 1), [tx, ty, side] = (big && it.t1) || it.t || [52, z * .35, 0], x = water ? tx : it.x, y = water ? ty : it.y;
    const t = s('text', { class: 'gf ' + cls + (it.h && !big && !tip ? ' later' : ''), 'font-size': z, x: water ? 0 : tx, y: water ? z * .35 : ty, 'text-anchor': (!water && !tip && side) || null }, it.n), g = s('g', { transform: `translate(${x} ${y})` }, t); put(g); const w = t.getComputedTextLength();
    const lo = (v.x - x) * v.k + 20, hi = (v.x + met.w / v.k - x) * v.k - 20, top = (v.y - y) * v.k, low = (v.y + met.h / v.k - y) * v.k, slide = a => Math.max(lo, Math.min(hi - w, a));
    if (water) t.setAttribute('x', tip ? slide(-w / 2) : -w / 2);
    else if (tip) {
      const px = from ? (from[0] - x) * v.k : 0, py = from ? (from[1] - y) * v.k : 1e6, over = (a, b, c, d) => Math.max(0, Math.min(a + w, c + 130) - Math.max(a, c - 130)) * Math.max(0, Math.min(b + z * .25, d + 20) - Math.max(b - z * .85, d - 370));
      const best = [[60, z * .35], [-60 - w, z * .35], [-w / 2, -70], [-w / 2, z + 50], [60, z + 40], [-60 - w, z + 40], [60, -60], [-60 - w, -60]].map(([a, b], i) => [a, b, over(a, b, px, py) + (a < lo || a + w > hi ? 1e6 : 0) + (b - z < top || b + 20 > low ? 1e6 : 0) + i]).sort((a, b) => a[2] - b[2])[0]; t.setAttribute('x', slide(best[0])); t.setAttribute('y', best[1]);
    }
    else if (!it.t) { // place non calculée d'avance : le premier côté libre, sinon le nom attend le zoom
      const taken = [...roots.met.lastChild.querySelectorAll('.gf:not(.tip,.later)')].filter(o => o !== t && o.box).map(o => o.box), spot = [[52, z * .35], [-52 - w, z * .35], [-w / 2, -56], [-w / 2, z + 30]].map(([a, b]) => ({ a, b, box: [x + a, y + b - z * .8, x + a + w, y + b + z * .2] })).find(({ box: [x0, y0, x1, y1] }) => x0 > 0 && x1 < met.w && y0 > 0 && y1 < met.h && !taken.some(o => x0 < o[2] && o[0] < x1 && y0 < o[3] && o[1] < y1));
      if (spot) { t.setAttribute('x', spot.a); t.setAttribute('y', spot.b); t.box = spot.box; } else t.classList.add('later');
    }
    return [t];
  };
  const label = flat ? flatLabel : shapeLabel, see = id => { const { x, y } = items[id], m = 120 / v.k; if (x < v.x + m || x > v.x + met.w / v.k - m || y < v.y + m || y > v.y + met.h / v.k - m) { v = { x: 0, y: 0, k: 1 }; paint(); } };
  paint();
  return { main, strip, items, label, see, pin, dot, link, clear: () => { for (const m in roots) roots[m].lastChild.replaceChildren(); }, mark: (id, c, on = true) => shapes[id].forEach(x => { x.p.classList.toggle(c, on); if (on) { x.p.parentNode.append(x.p); if (!tiny.includes(x.p)) raise(); } }), wipe: () => { for (const id in shapes) shapes[id].forEach(x => { x.p.setAttribute('class', css(id)); }); }, reset: () => { v = { x: 0, y: 0, k: 1 }; paint(); }, all: c => { for (const m in roots) roots[m].classList.toggle(c, true); }, none: c => { for (const m in roots) roots[m].classList.remove(c); } };
}

// Une épingle à la fois : on la pose, on l'ajuste, on valide ; la vraie position et l'écart s'affichent.
function pinner(map, ok, q) {
  let here = null, p = null; const button = h('button.btn.main.wide.pinok', { disabled: true, onclick: () => { if (!here) return; const at = here; button.disabled = true; here = null; ok(at); } }, 'Valider');
  return { button, place(at) { if (button.dataset.off) return; here = at; p?.remove(); p = map.pin(...at, 'mine'); button.disabled = false; }, next() { here = p = null; delete button.dataset.off; button.disabled = true; },
    show(id, km, points, ask) { const info = map.items[id].i; button.dataset.off = 1; const [, x, y] = /\((\S+) (\S+)\)/.exec(p.getAttribute('transform')); map.see(id); map.link(x, y, id); map.dot(id, km <= nearOf(q) ? 'k0' : km <= farOf(q) ? 'k1' : 'k3'); map.label(id, 'tip', [+x, +y]); ask.classList.add(km <= farOf(q) ? 'ok' : 'ko'); ask.querySelector('.gap').replaceChildren(h('b', `${num(km)} km`), ` +${points}`, info ? h('small', info) : ''); } };
}
const shape = (layer, pick) => pick ? 'flags' : layer === 'dep' || layer === 'pre' ? 'six' : layer === 'reg' ? '' : isPin(layer) || ['riv', 'lac', 'mas', 'pay', 'mer', 'des'].includes(layer) ? 'flat' : 'flags';
const what = (q, it) => q.duel || q.layer === 'cap' || q.layer === 'pre' ? it.p : q.layer === 'flag' ? 'Quel pays ?' : 'D’où vient-il ?';

async function play(host, ctx) {
  const pref = ctx.store.get('geo') || {}, quiz = QUIZZES.find(q => q.id === pref.quiz) || QUIZZES[0], mode = modesOf(quiz).find(m => m.id === pref.mode) || modesOf(quiz)[1], data = await load(quiz), flags = isFlag(quiz);
  const fs = fullscreen(ctx), time = h('span.time', '00:00'), ask = h('div.ask', { role: 'status', 'aria-live': 'polite' }), side = h('div.side'), quit = () => ctx.go('carte/' + familyOf(quiz).id); let run, i = 0, miss = {}, laid = {}, total = 0, t0 = 0, lock = true, dead = false, over = false, drill = false, timers = [];
  const city = isPin(quiz), map = quiz.duel ? duelBoard(data, p => pick(p)) : flags ? flagBoard(data, quiz, poolOf(data, quiz), p => pick(p), mode.id) : buildMap(data, quiz.layer, p => city ? over || pins.place(p) : pick(p), quiz.big), pins = city && pinner(map, confirm, quiz), later = (f, ms) => timers.push(setTimeout(() => !dead && f(), ms));
  const bar = h('i'), score = h('b'), stats = h('div.gstats', h('div.track', bar), score);
  const lives = () => h('span.lives', { 'aria-label': `${3 - (miss[run.ids[i]] || 0)} essais` }, [0, 1, 2].map(k => h('i', { class: k < 3 - (miss[run.ids[i]] || 0) ? 'on' : '' })));
  function question() { if (i >= run.ids.length) { finish(); return; } if (mode.id !== 'facile' && !drill) { map.wipe(); map.clear(); } lock = false; draw(); }
  function draw(msg) { if (city) pins.next(); ask.className = 'ask'; ask.replaceChildren(h('small', `${i + 1} / ${run.ids.length}`), h('h1', flags ? what(quiz, map.items[run.ids[i]]) : map.items[run.ids[i]].n), city ? h('p.gap', '\u00a0') : quiz.duel ? '' : lives()); if (flags) map.ask(run.ids[i], run.key); bar.style.width = i / run.ids.length * 100 + '%'; score.textContent = `${num(total)} pts`; side.replaceChildren(stats, city ? pins.button : '', h('p.help', msg || (city ? i ? '' : `Pose l’épingle, déplace-la d’un autre toucher, puis valide. À moins de ${nearOf(quiz)} km : 100 points.` : '') || (i || miss[run.ids[0]] ? '' : !flags && quiz.layer === 'pre' ? 'Touche son département. Deux doigts pour zoomer.' : ['mas', 'pay', 'mer', 'des'].includes(quiz.layer) ? `Touche ${{ mas: 'le bon massif', pay: 'le bon pays', mer: 'la bonne mer', des: 'le bon désert' }[quiz.layer]}. Deux doigts pour zoomer.` : quiz.layer === 'dep' ? 'Touche le bon endroit. Deux doigts pour zoomer.' : quiz.layer === 'riv' ? 'Touche le bon cours d’eau. Deux doigts pour zoomer.' : quiz.layer === 'lac' ? 'Touche le bon lac. Deux doigts pour zoomer.' : flags ? quiz.layer === 'cap' ? 'Quelle est sa capitale ?' : quiz.layer === 'pre' ? 'Quelle est sa préfecture ?' : '' : 'Touche le bon endroit sur la carte.'))); }
  function confirm([x, y]) {
    if (lock || over) return; lock = true; const id = run.ids[i], km = Math.round(kmTo(data, quiz, id, [x, y])), p = cityPoints(km, quiz); laid[id] = [x, y]; if (km > farOf(quiz)) miss[id] = km; total += p; score.textContent = `${num(total)} pts`; pins.show(id, km, p, ask);
    later(() => { i++; map.clear(); found(); question(); }, km > farOf(quiz) ? 2300 : map.items[id].i ? 1900 : 1500);
  }
  function pick(id) {
    if (over && (flags || quiz.layer === 'riv' || quiz.layer === 'lac')) return;
    if (over) { map.clear(); map.label(id, 'tip'); side.querySelector('.help')?.replaceChildren(`${map.items[id].n}${quiz.layer === 'dep' ? `, ${id}, ${data.reg[map.items[id].r].n}` : quiz.layer === 'pre' ? `, ${map.items[id].p}` : ''}`); return; }
    if (lock) return; const want = run.ids[i], n = miss[want] || 0, name = () => flags && !quiz.duel && ask.querySelector('h1').replaceChildren(map.items[want].n);
    if (id === null) { lock = true; miss[want] = 3; draw(); name(); ask.classList.add('ko'); later(() => { i++; question(); }, quiz.duel ? 2100 : 1900); return; }
    if (id === want) { lock = true; total += POINTS[n]; map.clear(); found(); map.mark(id, 'k' + n); map.label(id, 'tip'); name(); ask.classList.add('ok'); score.textContent = `${num(total)} pts`; later(() => { i++; map.clear(); found(); question(); }, quiz.duel ? 1400 : flags ? 900 : 750); return; }
    if (miss[want] && map.items[id].bad === run.key + want) return; map.items[id].bad = run.key + want; miss[want] = n + 1; map.mark(id, 'bad'); map.label(id, 'tip no'); later(() => { map.mark(id, 'bad', false); if (!lock) { map.clear(); found(); } }, 1300);
    if (n + 1 < 3) { draw(flags ? mode.id === 'expert' ? `Ce n’est pas ${map.items[id].n}.` : '' : `Tu as touché : ${map.items[id].n}.`); ask.classList.add('ko'); return; }
    lock = true; draw(flags ? '' : 'La bonne réponse clignote sur la carte.'); name(); if (flags) ask.classList.add('ko'); map.reset(); map.mark(want, 'k3'); map.mark(want, 'blink'); later(() => map.label(want, 'tip'), 50); later(() => { map.mark(want, 'blink', false); i++; map.clear(); found(); question(); }, flags ? 1900 : 2600);
  }
  const found = () => !flags && (mode.id === 'facile' || drill) && run.ids.slice(0, i).forEach(id => city ? (map.dot(id, 'k0'), map.label(id)) : map.label(id, '', quiz.layer === 'dep' || quiz.layer === 'pre' ? id : undefined));
  async function finish() {
    over = true; lock = true; map.reset(); map.none('blank'); map.wipe(); map.clear(); map.all('done'); if (flags) map.bilan(run.ids, miss); else for (const id of run.ids) if (city) map.dot(id, miss[id] ? 'k3' : 'k0'); else map.mark(id, 'k' + (miss[id] || 0)); if (city || quiz.layer === 'riv' || quiz.layer === 'lac') run.ids.forEach(id => map.label(id, miss[id] ? 'no' : '')); if (['reg', 'mas', 'pay', 'mer', 'des'].includes(quiz.layer)) run.ids.forEach(id => map.label(id)); bar.style.width = '100%';
    const wrong = run.ids.filter(id => miss[id]), again = act(async () => begin(await api('POST', '/geo/start', { quiz: quiz.id, mode: mode.id }))), errs = quiz.duel ? wrong.length : city ? 0 : Object.values(miss).reduce((a, n) => a + Math.min(3, n), 0); time.textContent = '';
    // En tête, une seule chose à lire : le record s'il y en a un, puis le score.
    const headline = r => {
      const gap = r?.best && (r.points - r.best.points ? `${num(r.points - r.best.points)} points de mieux` : `${plural(r.best.seconds - r.seconds, 'seconde')} de mieux`); ask.className = 'ask over';
      if (drill) { ask.replaceChildren(h('h1', wrong.length ? `${wrong.length > 1 ? `Encore ${wrong.length} erreurs` : 'Encore une erreur'}` : 'Bravo, plus aucune erreur'), h('p.muted', 'Une révision ne change pas tes records.')); return; }
      ask.replaceChildren(...[r?.record && h('div.newrec', !calm && confetti(), icon('trophy'), h('span', r.first ? 'Premier record' : 'Nouveau record', gap && h('small', gap))), h('p.bigscore', h('b', num(total)), ` / ${num(100 * run.ids.length)}`), h('p.muted', [city ? r && slips(quiz, r.errors) : slips(quiz, errs), r && clock(r.seconds), r && !r.record && `record ${num(r.best.points)} en ${clock(r.best.seconds)}`].filter(Boolean).join(', '))].filter(Boolean));
    };
    const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; headline(); side.replaceChildren();
    let r = null; if (!drill) { try { r = await api('POST', '/geo/finish', city ? { key: run.key, pins: laid } : { key: run.key, misses: miss }); } catch (e) { if (dead) return; oops(e); if (e.offline) { side.replaceChildren(h('p', 'Le score n’a pas pu être envoyé.'), h('button.btn.main', { onclick: act(finish) }, 'Réessayer')); return; } } if (dead) return; if (r) headline(r); }
    const me = r ? r.board.findIndex(x => x.me) + 1 : 0;
    side.replaceChildren(h('div.gend', r && gainCard(SELF, r.gain, true), h('div.acts', h('button.btn.main.wide', { onclick: again }, 'Rejouer'), wrong.length > 0 && h('button.btn.wide', { onclick: () => begin({ key: Date.now(), ids: wrong.sort(() => Math.random() - .5) }, true) }, city ? `Revoir ${plural(wrong.length, quiz.layer === 'city' ? 'ville' : 'lieu', quiz.layer === 'city' ? undefined : 'lieux')}` : wrong.length > 1 ? `Réviser mes ${wrong.length} erreurs` : 'Réviser mon erreur')),
      !flags && (quiz.layer === 'dep' || quiz.layer === 'pre' || ['mas', 'pay', 'mer', 'des'].includes(quiz.layer)) && h('p.help', !['dep', 'pre'].includes(quiz.layer) ? 'Zoome, ou touche la carte, pour lire tous les noms.' : 'Touche la carte pour lire un nom.'), !flags && run.ids.some(id => city ? !map.items[id].t || !quiz.big && map.items[id].h : !quiz.big && map.items[id].h) && h('p.help', 'Zoome pour lire tous les noms.'), r?.board.length > 1 && h('details.grank', h('summary', me === 1 ? 'Tu es en tête du classement' : `Tu es ${me}e sur ${r.board.length} au classement`, icon('down')), ranks(r.board, quiz))));
  }
  function begin(n, d = false) { timers.forEach(clearTimeout); timers = []; run = n; drill = d; i = 0; miss = {}; laid = {}; total = 0; over = false; t0 = Date.now(); map.none('done'); map.wipe(); map.clear(); map.reset(); if (flags) map.begin(); if (mode.id === 'expert' && !d) map.all('blank'); question(); }
  const tick = setInterval(() => { if (!over && t0) time.textContent = clock((Date.now() - t0) / 1000); }, 500), enter = e => { if (city && e.key === 'Enter' && !document.querySelector('dialog') && e.target.tagName !== 'BUTTON') pins.button.click(); }, stop = () => { dead = true; timers.forEach(clearTimeout); map.stop?.(); clearInterval(tick); document.removeEventListener('keydown', enter); fs.off(); };
  document.addEventListener('keydown', enter);
  try { const n = await api('POST', '/geo/start', { quiz: quiz.id, mode: mode.id }); host.append(h('main.game.geogame', { class: shape(quiz.layer, quiz.pick || quiz.duel) }, h('header.gamebar', ibtn('back', 'Retour à la géographie', quit), h('div.gt', h('b', mode.name)), time, ...fs.button), ask, h('div.gstage', map.main, map.strip), side)); begin(n); } catch (e) { stop(); document.body.classList.remove('immersive', 'day', 'dark'); throw e; }
  return stop;
}

// ---- Dans l'Arène ----
const arena = {
  say: 'Mêmes lieux pour tous, chacun à son rythme', recapName: 'Lieu par lieu',
  recap(m, v) {
    const box = h('div.stack'), quiz = quizOf(m.quiz), layer = quiz?.layer, city = isPin(quiz), dot = (k, t) => h('i.k', { class: k ? k > 2 ? 'k3' : 'k1' : '', role: 'img', 'aria-label': t });
    if (v.sheet && m.ids) load(quiz).then(d => box.append(!city && h('p.muted.keyline', h('span', h('i.k'), quiz.duel ? 'trouvé' : 'du premier coup'), !quiz.duel && h('span', h('i.k.k1'), 'après une erreur ou deux'), h('span', h('i.k.k3'), 'raté')), grid(v.sheet, m.ids.map(id => quiz.map === 'drapeaux' ? h('span.frow', flagImg(d, layer, id), d[layer][id].n)  : quiz.duel ? duelOf(d, id).n : d[layer][id].n), c => c === null ? '–' : city ? `${num(c)} km` : dot(c, c ? c > 2 ? 'Raté' : plural(c, 'erreur') : 'Du premier coup')))).catch(() => {});
    return box;
  },
  async open({ v, send }) {
    const quiz = quizOf(v.mine.quiz), data = await load(quiz), mode = v.mine.mode || 'normal', easy = mode === 'facile', layer = quiz.layer, flags = isFlag(quiz), city = isPin(quiz), ask = h('div.ask', { role: 'status', 'aria-live': 'polite' }), side = h('div.side'), bar = h('i'), score = h('b'), help = h('p.help'), timers = []; let m = v.mine, lock = false, dead = false, shown = -1;
    const map = quiz.duel ? duelBoard(data, p => pick(p)) : flags ? flagBoard(data, quiz, poolOf(data, quiz), p => pick(p), mode) : buildMap(data, layer, p => city ? !lock && m.target && pins.place(p) : pick(p), quiz.big), pins = city && pinner(map, confirm, quiz), later = (f, ms) => timers.push(setTimeout(() => !dead && f(), ms)); if (mode === 'expert' && !flags) map.all('blank');
    // En Découverte, ce qui est trouvé reste affiché.
    const kept = () => { if (!easy || flags || !m.past) return; for (const id of m.past) if (city) { map.dot(id, 'k0'); map.label(id); } else { map.mark(id, 'k0'); map.label(id, '', layer === 'dep' || layer === 'pre' ? id : undefined); } };
    side.append(h('div.gstats', h('div.track', bar), score), city ? pins.button : '', help);
    async function confirm([x, y]) {
      if (lock || !m.target) return; lock = true; let r; try { r = await send({ i: m.i, x, y }); } catch (e) { lock = false; pins.place([x, y]); oops(e); return; } if (dead) return; if (r.km === undefined) { lock = false; draw(); return; }
      pins.show(r.want, r.km, r.points, ask); later(() => { map.clear(); kept(); lock = false; draw(); }, 1300);
    }
    function draw() { bar.style.width = m.i / m.total * 100 + '%'; score.textContent = `${num(m.points)} pts`; if (!m.target) { ask.replaceChildren(h('h1', 'Terminé')); return; } if (city) pins.next(); ask.className = 'ask'; ask.replaceChildren(h('small', `${m.i + 1} / ${m.total}`), h('h1', flags ? what(quiz, map.items[m.target]) : map.items[m.target].n), city ? h('p.gap', '\u00a0') : quiz.duel ? '' : h('span.lives', { 'aria-label': `${3 - m.errors} essais` }, [0, 1, 2].map(k => h('i', { class: k < 3 - m.errors ? 'on' : '' })))); if (flags) map.ask(m.target, '#' + m.i); shown = m.i; }
    async function pick(id) {
      if (lock || !m.target) return; lock = true; const i = m.i; let r; try { r = await send(id === null ? { skip: true, i } : { id, i }); } catch (e) { lock = false; oops(e); return; } if (dead) return;
      const next = ms => later(() => { map.wipe(); map.clear(); kept(); lock = false; draw(); }, ms); help.textContent = '';
      if (flags && !quiz.duel && r.want) ask.querySelector('h1').replaceChildren(map.items[r.want].n);
      if (r.hit) { map.mark(id, 'k' + r.errors); map.label(id, 'tip'); ask.classList.add('ok'); next(quiz.duel ? 1300 : flags ? 750 : 550); }
      else if (r.want) { map.reset(); map.mark(id, 'bad'); map.mark(r.want, 'k3'); map.mark(r.want, 'blink'); later(() => map.label(r.want, 'tip'), 50); if (flags) ask.classList.add('ko'); next(quiz.duel ? 2000 : flags ? 1500 : 2000); }
      else { map.mark(id, 'bad'); map.label(id, 'tip no'); draw(); ask.classList.add('ko'); later(() => { lock = false; }, 250); later(() => { if (!lock) { map.wipe(); map.clear(); kept(); } }, 1100); if (flags && mode === 'expert') help.textContent = `Ce n’est pas ${map.items[id].n}.`; }
    }
    kept(); draw(); return { cls: 'geogame ' + shape(layer, quiz.pick || quiz.duel), key: e => { if (city && e.key === 'Enter' && e.target.tagName !== 'BUTTON') pins.button.click(); }, nodes: [ask, h('div.gstage', map.main, map.strip), side], side, pause: city ? 1300 : 900, stop: () => { dead = true; map.stop?.(); timers.forEach(clearTimeout); }, update(n) { m = n; if (!lock && shown !== n.i) draw(); else { score.textContent = `${num(n.points)} pts`; bar.style.width = n.i / n.total * 100 + '%'; } } };
  },
};

// ---- La revanche : cinq erreurs reviennent, quatre noms au choix, un seul toucher par question ----
const ASKS = { reg: 'Quelle région ?', dep: 'Quel département ?', pre: 'Quelle préfecture ?', mas: 'Quelles montagnes ?', pay: 'Quel pays ?', mer: 'Quelle mer ?', des: 'Quel désert ?', som: 'Quel sommet ?', mon: 'Quel site ?', lit: 'Quel lieu ?', det: 'Quel passage ?', riv: 'Quel cours d’eau ?', lac: 'Quel lac ?', city: 'Quelle ville ?', flag: 'Quel pays ?', ffr: 'D’où vient-il ?' };
const CHEERS = ['', 'c’est un début', 'pas mal', 'joli !', 'presque !'];
async function revenge(host, ctx) {
  const fs = fullscreen(ctx), quit = () => ctx.go('carte'), ask = h('div.ask', { role: 'status', 'aria-live': 'polite' }), stage = h('div.gstage'), zone = h('div.fchoice.four'), dots = h('div.rdots', { 'aria-hidden': 'true' }), side = h('div.side', zone), main = h('main.game.geogame.revanche', h('header.gamebar', ibtn('back', 'Retour à la géographie', quit), h('div.gt', h('b', 'La revanche')), ...fs.button), ask, stage, side), timers = []; let dead = false, i = 0; const right = [], seen = [];
  const stop = () => { dead = true; timers.forEach(clearTimeout); fs.off(); }, later = (f, ms) => timers.push(setTimeout(() => !dead && f(), ms));
  let items; try { items = (await api('POST', '/geo/revanche')).items; await Promise.all([...new Set(items.map(x => x.split(':')[0]))].map(map => load({ map }))); } catch (e) { stop(); document.body.classList.remove('immersive', 'day', 'dark'); if (e.status === 409) { ctx.go('carte'); return; } throw e; }
  const mark = () => dots.replaceChildren(...items.map((x, k) => h('i', { class: k < i ? right.includes(x) ? 'yes' : 'no' : k === i ? 'now' : '' })));
  async function question() {
    if (i >= items.length) { finish(); return; } const item = items[i], [map, layer, id] = item.split(':'), data = await load({ map }), all = data[layer], it = all[id], flag = map === 'drapeaux'; if (dead) return;
    const pool = Object.keys(all).filter(k => layer === 'flag' || layer === 'cap' ? all[k].c === it.c : all[k].b === undefined || all[k].b === it.b), names = options(all, id, 'facile', item + Date.now(), pool); let view, off = false;
    main.className = 'game geogame revanche ' + shape(layer); mark(); ask.className = 'ask'; ask.replaceChildren(dots, h('h1', layer === 'cap' ? it.p : ASKS[layer]), layer === 'cap' ? h('small', 'Sa capitale ?') : '');
    if (flag) { const img = flagImg(data, layer, id); img.className = 'bigflag'; stage.replaceChildren(h('div.gmain.fmain', { class: layer === 'cap' ? 'caps' : '' }, h('div.fbox', img))); }
    else { view = buildMap(data, layer, () => {}); stage.replaceChildren(...[view.main, it.d?.[0][0] !== 'met' && view.strip].filter(Boolean)); if (isPin(layer)) view.pin(it.x, it.y, 'mine'); else view.mark(id, 'k1'); }
    const buttons = {}; zone.replaceChildren(...names.map(k => buttons[k] = h('button.fopt', { onclick: () => {
      if (off) return; off = true; const ok = k === id; seen.push([it.n, ok]); if (ok) right.push(item); else buttons[k].classList.add('no'); buttons[id].classList.add(ok ? 'yes' : 'was'); ask.classList.add(ok ? 'ok' : 'ko'); i++; mark(); later(question, ok ? 800 : 1700);
    } }, all[k].n)));
  }
  async function finish() {
    const n = right.length, calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let r = null; try { r = await api('POST', '/geo/revanche/fin', { right }); } catch (e) { if (dead) return; oops(e); if (e.offline) { stage.replaceChildren(); zone.replaceChildren(h('button.btn.main', { onclick: act(finish) }, 'Réessayer')); return; } } if (dead) return;
    main.className = 'game geogame revanche fini'; stage.replaceChildren(); ask.className = 'ask over'; ask.replaceChildren(dots, h('h1', n === items.length ? 'Revanche totale !' : n ? `${n} sur ${items.length}, ${CHEERS[n]}` : 'Elles ont gagné, cette fois'), h('p.muted', 'C’est tout pour aujourd’hui.')); if (n === items.length && !calm) ask.append(confetti());
    side.replaceChildren(h('div.gend', h('ul.rlist', seen.map(([name, ok]) => h('li', { class: ok ? 'yes' : '' }, icon(ok ? 'check' : 'undo'), name))), r?.gain && gainCard(SELF, r.gain, true), h('button.btn.main.wide', { onclick: quit }, 'Terminer')));
  }
  host.append(main); await question(); return stop;
}

// ---- Accueil : un thème, puis une zone, puis les réglages. Une seule question par écran ----
const SOURCES = 'Contours : IGN, Admin Express, édition 2018. Outre-mer et petite couronne sont agrandis. Routes : réseau national 2019 (État), IGN Route 500 (1999) et © contributeurs OpenStreetMap. Cours d’eau : BD Topage et Natural Earth. Pays, mers et déserts : Natural Earth, frontières selon le point de vue français. Massifs : Météo-France et Natural Earth ; les contours du Massif central et du Massif armoricain sont indicatifs. Villes : GeoNames. Duels : superficies des pays de world-countries (ODbL), valeurs arrondies. Drapeaux : flag-icons, circle-flags et region-flags. Ceux des provinces sont traditionnels, sans valeur officielle.';
// Vignette d'un thème, dessinée avec les vraies données du lieu.
function mini(data, t, place, more = {}) {
  const pic = (l, cls = '') => h('span.fminis', { class: cls, 'aria-hidden': 'true' }, cls && icon('star'), l.map(c => h('img', { src: `/flags/${c}.svg`, alt: '' })));
  if (t === 'flag') return pic(place === 'france' ? ['france/bre', 'france/cor', 'france/nor'] : ['monde/jp', 'monde/fr', 'monde/br']); if (t === 'cap') return pic(['monde/it', 'monde/pe', 'monde/jp'], 'town');
  const m = data.maps[0], u = m.w / m.h > 1.8 ? 1.5 : 1, base = t === 'dep' || t === 'pre' ? data.dep : data.pay ? { ...data.reg, ...data.pay } : data.reg, area = t === 'pay' ? more.pay : data[t], pin = c => s('path', { class: 'mpin', d: `M${c.x} ${c.y}c-${60 * u}-${210 * u}-${260 * u}-${330 * u}-${260 * u}-${520 * u}a${260 * u} ${260 * u} 0 1 1 ${520 * u} 0c0 ${190 * u}-${200 * u} ${310 * u}-${260 * u} ${520 * u}z` }), peak = c => s('path', { class: 'mpeak', d: `M${c.x - 230 * u} ${c.y + 90 * u}l${230 * u}-${400 * u}l${230 * u} ${400 * u}z` }), dots = (l, f) => l.filter(Boolean).map(f);
  const src = more.pay && ['som', 'mon'].includes(t) ? more : data, pts = k => Object.values(src[k] || {}).filter(x => x.b);
  return s('svg', { viewBox: `0 0 ${m.w} ${m.h}`, class: 'gmini' + (u > 1 ? ' broad' : ''), 'aria-hidden': 'true' }, ...Object.values(base).filter(x => x.d[0][0] === 'met').map(x => s('path', { d: x.d[0][1], class: 'gp ' + (t === 'reg' || t === 'dep' ? 'c' + x.c : 'base') })),
    ...(['mas', 'mer', 'des', 'pay'].includes(t) ? Object.values(area).map(x => s('path', { d: x.d[0][1], class: 'gp c' + (t === 'pay' || t === 'mer' ? x.c : t === 'des' ? 3 : 2) + (u > 1 && t === 'mas' ? ' thick' : '') })) : t === 'pre' ? ['29', '59', '67', '75', '31', '13', '69', '33', '44'].map(k => s('circle', { cx: data.dep[k].d[0][2], cy: data.dep[k].d[0][3], r: 120, class: 'mpin' })) : t === 'riv' ? Object.values(data.riv).filter(x => x.b).map(x => s('path', { d: river(x.l), class: 'gr' })) : t === 'city' ? dots(['1', '2', '3', '4', '9'].map(k => data.city[k]), pin) : t === 'som' ? dots(pts('som').filter((_, i) => i % 3 === 0), peak) : dots(pts(t).filter((_, i) => i % 3 === 0), pin)));
}
async function lobby(host, ctx, family) {
  const d = await api('GET', '/geo'), pref = ctx.store.get('geo') || {}, last = pref.played && quizOf(pref.quiz);
  const start = (quiz, mode) => { ctx.store.set('geo', { quiz, mode, played: 1 }); ctx.go('carte/jouer'); };
  // Les réglages, dans un volet : combien, quel niveau, et jouer.
  function open(title, all) {
    const box = h('div.stack.gset'); let q = all.find(x => x.id === pref.quiz) || all[0], mode = pref.mode || 'normal';
    const sh = sheet(title, box), chips = (label, l, now, text, pick) => l.length > 1 && h('div', h('b.glabel', label), h('div.chips.wrap', l.map(x => h('button.chip', { 'aria-pressed': String(now(x)), onclick: () => { pick(x); draw(); } }, text(x)))));
    const draw = () => {
      const levels = modesOf(q); if (!levels.some(m => m.id === mode)) mode = 'normal'; const m = levels.find(m => m.id === mode), b = d.boards[q.id + ':' + mode];
      box.replaceChildren(...[chips('Combien', all, x => x === q, x => x.short || x.name, x => { q = x; }), h('div', chips('Niveau', levels, x => x.id === mode, x => x.name, x => { mode = x.id; }), h('p.muted', m.desc)),
        h('button.btn.main.wide', { onclick: () => { const go = [q.id, mode]; sh.close(); start(...go); } }, icon('play'), 'Jouer'), b.length > 0 && h('details.grank', h('summary', 'Records', icon('down')), ranks(b, q))].filter(Boolean));
    }; draw();
  }
  if (family) { // ---- un thème : ses zones ----
    const part = ([title, themes]) => { const mine = QUIZZES.filter(q => themes.includes(themeOf(q))), zones = [...new Set(mine.map(zoneOf))]; return h('section.gpart', title && h('h2.sec', title), h('div.gzones', zones.map(z => h('button', { onclick: () => open(!title || themes.length > 1 ? `${family.name}, ${z}` : `${title}, ${z}`, mine.filter(q => zoneOf(q) === z)) }, h('b', z), icon('play'))))); };
    host.append(ctx.page(family.name, { back: 'carte' }, family.id === 'duels' && h('p', 'Deux noms, une question : touche celui qui l’emporte.'), family.parts.map(part))); return;
  }
  const [fr, monde] = await Promise.all([load(), load({ map: 'monde' })]), lastMode = last && (modesOf(last).find(m => m.id === pref.mode) || modesOf(last)[1]);
  const art = { pays: () => mini(fr, 'reg'), villes: () => mini(fr, 'city'), drapeaux: () => mini(fr, 'flag'), eaux: () => mini(fr, 'riv'), mers: () => mini(monde, 'mer'), reliefs: () => mini(fr, 'mas'), sites: () => mini(fr, 'mon'), duels: () => h('span.vs', { 'aria-hidden': 'true' }, h('i'), h('i')) };
  host.append(ctx.page('Géographie', { back: ctx.gamesOnly() ? '' : 'jeux', aside: [gameLevel(SELF, d.xp, true), recent('geo'), h('details.quiet', h('summary', 'Sources des cartes', icon('down')), h('p.muted', SOURCES))] },
    d.revanche > 0 && h('a.rcard', { href: '#/carte/revanche' }, icon('target'), h('span.grow', h('b', 'La revanche'), h('span', `${d.revanche} questions, moins d’une minute`)), icon('play')),
    last && h('button.btn.wide.glast', { onclick: () => start(last.id, lastMode.id) }, icon('play'), h('span', `Rejouer : ${last.name}, ${lastMode.name.toLowerCase()}`)),
    h('div.gquiz', FAMILIES.map(f => h('a', { href: '#/carte/' + f.id }, art[f.id](), h('b', f.name))))));
}
export default {
  ...SELF, id: 'geo', path: 'carte', icon: 'map', color: 'amber',
  arena,
  render: (host, [a], ctx) => a === 'jouer' ? play(host, ctx) : a === 'revanche' ? revenge(host, ctx) : lobby(host, ctx, FAMILIES.find(f => f.id === a)),
  place: d => ({ art: globeArt(), state: null, text: 'Cartes, drapeaux, capitales', more: d?.revanche ? 'Une revanche t’attend' : d?.regions ? `Régions : ${Math.round(d.regions / 18)} %` : null, action: ['Jouer', 'carte'] }),
};
