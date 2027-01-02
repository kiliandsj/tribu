// Ciel : ce qui est visible cette nuit, classé par élévation, et le calendrier des bonnes soirées.
import { h, api, icon, ibtn, act, sheet, oops, MONTHS } from '../ui.js';
import { svg, domeArt } from '../scene.js';
import { PLANETS, HOUR, look, night, evening, highest, horizon, noon, events, wind } from '../shared/astro.js';

// Le matériel : télescope 200/1200, oculaires de 25 et 10 mm, Barlow ×2.
const EYE = { 25: ['25 mm', 48], 10: ['10 mm', 120], 5: ['10 mm avec la Barlow', 240] };
const CITIES = [['Nantes', 47.22, -1.55], ['Angers', 47.47, -.55], ['Bordeaux', 44.84, -.58], ['Brest', 48.39, -4.49], ['Clermont-Ferrand', 45.78, 3.08], ['Dijon', 47.32, 5.04], ['Grenoble', 45.19, 5.72], ['Lille', 50.63, 3.06], ['Limoges', 45.83, 1.26], ['Lyon', 45.76, 4.84], ['Marseille', 43.3, 5.37], ['Montpellier', 43.61, 3.88], ['Nice', 43.7, 7.27], ['Orléans', 47.9, 1.91], ['Paris', 48.86, 2.35], ['Poitiers', 46.58, .34], ['Reims', 49.26, 4.03], ['Rennes', 48.11, -1.68], ['Rouen', 49.44, 1.1], ['Saint-Brieuc', 48.51, -2.76], ['Strasbourg', 48.57, 7.75], ['Toulouse', 43.6, 1.44], ['Tours', 47.39, .68]];
const KIND = { planete: ['Planète', 'Planètes'], amas: ['Amas d’étoiles', 'Amas d’étoiles'], globulaire: ['Amas globulaire', 'Amas globulaires'], nebuleuse: ['Nébuleuse', 'Nébuleuses'], planetaire: ['Nébuleuse planétaire', 'Nébuleuses planétaires'], galaxie: ['Galaxie', 'Galaxies'], double: ['Étoile double', 'Étoiles doubles'] };
const PL = {
  lune: ['Lune', 3, 2, 1, 'Cratères et montagnes, surtout le long de la limite entre l’ombre et la lumière.', 25], mercure: ['Mercure', 1, 1, 1, 'Un point brillant très bas dans le crépuscule.', 10], venus: ['Vénus', 3, 2, 1, 'Un éclat très vif, qui montre des phases comme la Lune.', 10], mars: ['Mars', 3, 2, 1, 'Un petit disque orangé. Ses taches sombres se voient surtout autour de l’opposition.', 5],
  jupiter: ['Jupiter', 3, 2, 1, 'Deux bandes de nuages et quatre lunes, qui changent de place chaque soir.', 10], saturne: ['Saturne', 3, 2, 1, 'Le disque, les anneaux, et Titan à côté.', 5], uranus: ['Uranus', 2, 2, 0, 'Un minuscule disque bleu-vert. Une étoile, elle, resterait un point.', 5], neptune: ['Neptune', 1, 1, 0, 'Un point bleuté : le disque est à peine perceptible.', 5],
};
const FIT = [['Non adapté', 'no'], ['Limite', 'mid'], ['Adapté', 'yes']], DIFFUSE = new Set(['galaxie', 'nebuleuse', 'planetaire']);
const hm = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), dayName = t => new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), up1 = s => s[0].toUpperCase() + s.slice(1), deg = a => Math.round(a) + '°';
const level = a => a < 0 ? 'Sous l’horizon' : a < 15 ? 'Au ras de l’horizon' : a < 30 ? 'Bas' : a < 45 ? 'Assez haut' : a < 60 ? 'Haut' : 'Très haut';
const same = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

const slug = id => id.toLowerCase().replaceAll(' ', '-');
// Images : photo libre de droits, et simulation de la vue dans l'oculaire. La Lune porte l'ombre du jour.
const pic = (o, kind, g, cls = '') => h('span.skypic', { class: `${kind} ${cls}` }, h('img', { src: `/sky/${kind}/${kind === 'vues' ? o.v : o.img}.webp`, alt: '', loading: 'lazy', decoding: 'async' }), o.t === 'lune' && shade(g.lit, g.waxing));
const shade = (lit, waxing) => { const k = Math.abs(1 - 2 * lit) * 47.5, out = waxing ? 0 : 1, back = lit < .5 ? out : 1 - out; return svg(`<svg class="shade" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 2.500A47.500 47.500 0 0 ${out} 50 97.500A${k.toFixed(1)} 47.500 0 0 ${back} 50 2.500"/></svg>`); };
function peek(o, g) {
  const figs = [o.img && [pic(o, 'photos', g), o.drawn ? 'Image de synthèse' : 'En photo'], o.v && [pic(o, 'vues', g), `À l’oculaire, ${EYE[o.eye][1]} fois`]].filter(Boolean); if (!figs.length) return null;
  const box = h('div.peek', { class: figs.length > 1 ? 'duo' : '' }, figs.map(([p, t]) => h('button', { 'aria-label': `Agrandir : ${t}`, onclick: e => { const b = e.currentTarget, on = b.classList.toggle('zoomed'); box.classList.toggle('open', on); [...box.children].forEach(c => c !== b && c.classList.remove('zoomed')); } }, p, h('span', t))));
  return h('div.peeks', box, h('p.muted.credit', [o.v && 'La vue à l’oculaire est une simulation, par bon ciel.', o.img && `Image\u00a0: ${o.p[0]}, ${o.p[1]}, recadrée.`].filter(Boolean).join(' ')));
}
// Une fois la page ouverte avec du réseau, les images sont gardées pour servir dehors.
function stock(d, store) { if (store.get('skyimg') === 1 || !navigator.serviceWorker?.controller || navigator.connection?.saveData) return; const l = d.objects.flatMap(o => [o.img && `/sky/photos/${o.img}.webp`, o.v && `/sky/vues/${o.v}.webp`]).filter(Boolean); let i = 0, bad = 0; const go = async () => { while (i < l.length) await fetch(l[i++]).then(r => r.ok ? r.blob() : bad++, () => bad++); }; setTimeout(() => Promise.all([go(), go(), go()]).then(() => { if (!bad) store.set('skyimg', 1); }), 3000); }

let data = null;
async function load() {
  if (data) return data; const r = await fetch('/sky/ciel.json'); if (!r.ok) throw new Error('Le catalogue du ciel est indisponible.'); const j = await r.json();
  const objects = [...['lune', ...PLANETS].map(k => { const [n, i, f, e, x, eye] = PL[k]; return { id: n, title: n, sub: k === 'lune' ? 'Lune' : 'Planète', t: k === 'lune' ? 'lune' : 'planete', o: k, i, f, e, x, eye, p: [k === 'jupiter' ? 'James Hastings-Trew' : k === 'mars' ? 'NASA/JPL-Caltech' : k === 'lune' ? 'Ruslan Kabatsayev' : 'Oleg Pluton', k === 'lune' ? 'CC BY-SA 4.0' : k === 'jupiter' || k === 'mars' ? 'usage libre avec mention' : 'CC BY 4.0'], img: k, drawn: true }; }),
    ...j.objets.map(o => ({ ...o, o, img: o.p && slug(o.id), title: o.n || o.id, sub: KIND[o.t][0], eye: o.t === 'double' ? o.s <= 6 ? 5 : 10 : o.t === 'planetaire' ? o.s <= 2 ? 5 : 10 : o.t === 'globulaire' ? 10 : o.s >= 15 || o.t === 'amas' ? 25 : o.s <= 6 ? 10 : 25 }))];
  return data = { objects, stars: j.etoiles, lines: j.lignes };
}
// Aptitude au télescope ce soir-là : une Lune forte noie les objets diffus.
function fitNow(o, t, p, g) { if (o.f === 2 && DIFFUSE.has(o.t) && o.t !== 'planetaire' && g.lit > .5 && look('lune', t, p).alt > 0) return { f: 1, why: 'La Lune éclaire le ciel : l’objet sera pâle.' }; return { f: o.f }; }
const badge = f => h('span.fit', { class: FIT[f][1] }, FIT[f][0]);

// Élévation : un quart de cercle, de l'horizon au zénith, et une visée à la bonne hauteur.
function gauge(alt, big) {
  const a = Math.max(0, Math.min(90, alt)) * Math.PI / 180, x = 6 + 50 * Math.cos(a), y = 58 - 50 * Math.sin(a), n = v => v.toFixed(1);
  return svg(`<svg class="elev ${alt >= 45 ? 'hi' : alt >= 30 ? 'md' : 'lo'}${big ? ' big' : ''}" viewBox="0 0 64 64" role="img" aria-label="Élévation ${Math.round(alt)} degrés"><path class="sec" d="M6 58H56A50 50 0 0 0 6 8Z"/>${alt > 0 ? `<path class="fil" d="M6 58H56A50 50 0 0 0 ${n(x)} ${n(y)}Z"/><path class="ray" d="M6 58L${n(x)} ${n(y)}"/><circle cx="${n(x)}" cy="${n(y)}" r="4.500"/>` : ''}<path class="hor" d="M2 58H62"/></svg>`);
}
const moonIcon = (lit, waxing, cls = '') => { const k = (1 - 2 * lit) * 20, s = waxing ? 1 : 0; return svg(`<svg class="lune ${cls}" viewBox="0 0 48 48" aria-hidden="true"><circle class="md" cx="24" cy="24" r="20"/><path class="ml" d="M24 4A20 20 0 0 ${s} 24 44A${Math.abs(k).toFixed(1)} 20 0 0 ${(k > 0) === (s === 1) ? 0 : 1} 24 4"/></svg>`); };
const phase = a => a < 12 || a > 348 ? 'Nouvelle lune' : a < 78 ? 'Croissant du soir' : a < 102 ? 'Premier quartier' : a < 168 ? 'Lune gibbeuse' : a < 192 ? 'Pleine lune' : a < 258 ? 'Lune gibbeuse' : a < 282 ? 'Dernier quartier' : 'Croissant du matin';
function moonText(g) { const up = g.moon.find(m => m[1]), down = g.moon.find(m => !m[1]), pc = Math.round(g.lit * 100) + ' %'; return g.lit < .03 ? 'Nouvelle lune : le ciel reste noir toute la nuit.' : g.moonUp ? down ? `Lune éclairée à ${pc}, couchée à ${hm(down[0])}.` : `Lune éclairée à ${pc}, présente toute la nuit.` : up ? `Lune éclairée à ${pc}, levée à ${hm(up[0])}.` : 'Pas de Lune cette nuit.'; }

// Carte du ciel : le zénith au centre, l'horizon au bord, comme si l'on regardait au-dessus de soi.
const C = 170, RAD = 156, spot = a => { const r = (90 - a.alt) / 90 * RAD, z = a.az * Math.PI / 180; return [C - r * Math.sin(z), C - r * Math.cos(z)]; };
function skyMap(d, rows, t, p, min, open) {
  const f = v => v.toFixed(1), at = (ra, de) => horizon({ ra, de }, t, p); let s = `<circle class="dome" cx="${C}" cy="${C}" r="${RAD}"/>${min ? `<circle class="low" cx="${C}" cy="${C}" r="${f(RAD - min / 180 * RAD)}" stroke-width="${f(min / 90 * RAD)}"/>` : ''}`, path = '';
  for (const a of [30, 60]) s += `<circle class="ring" cx="${C}" cy="${C}" r="${f((90 - a) / 90 * RAD)}"/>`;
  for (const l of d.lines) { let pen = false; for (let i = 0; i < l.length; i += 2) { const q = at(l[i], l[i + 1]); if (q.alt < 0) { pen = false; continue; } const [x, y] = spot(q); path += `${pen ? 'L' : 'M'}${f(x)} ${f(y)}`; pen = true; } }
  s += `<path class="lines" d="${path}"/>`; for (const [ra, de, m] of d.stars) { const q = at(ra, de); if (q.alt > 0) { const [x, y] = spot(q); s += `<circle class="st" cx="${f(x)}" cy="${f(y)}" r="${f(Math.max(.6, 2.3 - m * .42))}"/>`; } }
  for (const a of [30, 60]) s += `<text class="deg" x="${C}" y="${f(C + (90 - a) / 90 * RAD - 3)}">${a}°</text>`;
  for (const [n, x, y] of [['N', C, 11], ['S', C, 340], ['E', 6, C + 5], ['O', 334, C + 5]]) s += `<text class="card" x="${x}" y="${y}">${n}</text>`;
  const el = svg(`<svg class="skymap" viewBox="0 0 340 344" role="group" aria-label="Carte du ciel, nord en haut, est à gauche">${s}</svg>`), NS = 'http://www.w3.org/2000/svg', mk = (n, a, txt) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (txt) e.textContent = txt; return e; }, boxes = [[C - 12, C + RAD / 3 - 14, C + 12, C + RAD / 3], [C - 12, C + RAD * 2 / 3 - 14, C + 12, C + RAD * 2 / 3]], named = [];
  for (const r of rows) { const [x, y] = spot(r); if (named.some(q => Math.hypot(q[0] - x, q[1] - y) < 9)) continue; named.push([x, y]); const g = mk('g', { class: 'ob', tabindex: 0, role: 'button', 'aria-label': `${r.o.title}, ${deg(r.alt)}` }), w = r.o.title.length * 6.7; g.append(mk('circle', { class: 'hit', cx: x, cy: y, r: 15 }), mk('circle', { class: 'pt ' + (r.o.t === 'planete' || r.o.t === 'lune' ? 'pl' : ''), cx: x, cy: y, r: 4.5 }));
    for (const [dx, dy, an] of [[8, 4, 'start'], [-8, 4, 'end'], [0, -9, 'middle'], [0, 17, 'middle']]) { const x0 = x + dx - (an === 'end' ? w : an === 'middle' ? w / 2 : 0), b = [x0, y + dy - 11, x0 + w, y + dy + 3], far = Math.max(...[b[0], b[2]].flatMap(X => [b[1], b[3]].map(Y => Math.hypot(X - C, Y - C)))); if (far > RAD + 2 || boxes.some(q => b[0] < q[2] + 5 && b[2] > q[0] - 5 && b[1] < q[3] && b[3] > q[1]) || rows.some(q => { if (q === r) return false; const [X, Y] = spot(q); return X > b[0] - 4 && X < b[2] + 4 && Y > b[1] - 3 && Y < b[3] + 3; })) continue; boxes.push(b); g.append(mk('text', { class: 'nm', x: x + dx, y: y + dy, 'text-anchor': an }, r.o.title)); break; }
    g.addEventListener('click', () => open(r.o)); g.addEventListener('keydown', e => { if (e.key === 'Enter') open(r.o); }); el.append(g); }
  return el;
}

function detail(o, t, g, p) {
  const a = look(o.o, t, p), best = highest(o.o, g, p), fx = fitNow(o, t, p, g), X = v => 8 + (v - g.set) / (g.rise - g.set) * 284, Y = v => 96 - Math.max(-4, v) / 90 * 88, pts = []; for (let i = 0; i <= 60; i++) { const v = g.set + (g.rise - g.set) * i / 60; pts.push(`${X(v).toFixed(1)} ${Y(look(o.o, v, p).alt).toFixed(1)}`); }
  const curve = svg(`<svg class="curve" viewBox="0 0 300 118" role="img" aria-label="Élévation au cours de la nuit"><rect class="dk" x="${X(g.dark).toFixed(1)}" y="6" width="${(X(g.dawn) - X(g.dark)).toFixed(1)}" height="90"/><path class="gd" d="M8 ${Y(30)}H292"/><text x="10" y="${Y(30) - 3}">30°</text><path class="gd" d="M8 ${Y(60)}H292"/><text x="10" y="${Y(60) - 3}">60°</text><path class="cv" d="M${pts.join('L')}"/><rect class="under" x="0" y="96.5" width="300" height="22"/><path class="hz" d="M8 96H292"/>${a.alt > 0 ? `<circle cx="${X(t).toFixed(1)}" cy="${Y(a.alt).toFixed(1)}" r="5"/>` : ''}<text x="8" y="112">${hm(g.set)}</text><text x="292" y="112" text-anchor="end">${hm(g.rise)}</text></svg>`);
  const season = typeof o.o !== 'string' && (() => { const y = new Date(t).getFullYear(), v = MONTHS.map((_, m) => { const d = +new Date(y, m, 15, 22); return look(o.o, d, p).alt; }), top = Math.max(...v), m0 = new Date(g.noon).getMonth(); return h('div.stack', h('h3', 'Dans l’année, à 22 h'), h('div.year', { role: 'img', 'aria-label': `Au mieux en ${MONTHS[v.indexOf(top)]}` }, v.map((a, m) => h('div', { class: (m === m0 ? 'on ' : '') + (a < 30 ? 'weak' : '') }, h('i', { css: { height: Math.max(3, a / 90 * 64) + 'px' } }), h('small', MONTHS[m][0].toUpperCase())))), h('p.muted', top < 15 ? 'Toujours très bas à cette heure.' : `Au mieux en ${MONTHS[v.indexOf(top)]}.`)); })();
  const d = sheet(o.title, h('p.muted', [o.n && o.id, o.sub !== o.title && o.sub, o.c && 'dans ' + o.c].filter(Boolean).join(', ')), peek(o, g),
    h('div.elevrow', gauge(a.alt, true), h('div', h('b.num', a.alt > 0 ? deg(a.alt) : '—'), h('span', level(a.alt) + (a.alt > 0 ? ', ' + wind(a.az) : '')), h('small', `à ${hm(t)}`))),
    h('p', best.alt > 5 ? [`Au plus haut à `, h('b', hm(best.t)), ` : ${deg(best.alt)}, ${wind(best.az)}.`] : 'Ne se lève pas vraiment cette nuit.'), curve,
    h('div.fitrow', badge(fx.f), o.e ? h('span.fit.eye', 'À l’œil nu') : ''), h('p', o.x), fx.why && h('p', fx.why), fx.f > 0 && h('p', 'Oculaire conseillé : ', h('b', EYE[o.eye][0]), `, soit ${EYE[o.eye][1]} fois.`), season);
  d.classList.add('skysheet'); return d;
}

async function choosePlace(ctx, done, now) {
  const put = async b => { const r = await api('PUT', '/sky', b); ctx.store.set('sky', r.place); d.close(); done(r.place); };
  const sel = h('select', { 'aria-label': 'Ville', onchange: e => { const c = CITIES[e.target.value]; if (c) put({ name: c[0], lat: c[1], lon: c[2] }).catch(oops); } }, h('option', { value: '', selected: true }, now ? now.name : 'Choisir une ville'), CITIES.map((c, i) => h('option', { value: i }, c[0])));
  const d = sheet('D’où observes-tu ?', h('p', 'À moins de 50 km, le ciel est le même. Une ville proche suffit.'), sel, navigator.geolocation && h('button.btn.wide', { onclick: act(() => new Promise((ok, no) => navigator.geolocation.getCurrentPosition(g => put({ name: 'Ma position', lat: g.coords.latitude, lon: g.coords.longitude }).then(ok, no), () => no(new Error('Position refusée ou indisponible. Choisis une ville.')), { timeout: 15000 }))) }, icon('target'), 'Utiliser ma position')); return d;
}

async function page(host, args, ctx) {
  const d = await load(); stock(d, ctx.store); let p = ctx.store.get('sky'); try { const r = await api('GET', '/sky'); if (r.place) { p = r.place; ctx.store.set('sky', p); } else if (p) p = null; } catch (e) { if (!e.offline || !p) throw e; }
  const pref = { min: 30, kind: '', ...ctx.store.get('skypref') }, keep = () => ctx.store.set('skypref', pref), body = h('div.skybody'); let red = !!ctx.store.get('skyred'), n0 = /^\d{4}-\d\d-\d\d$/.test(args[1] || '') ? +new Date(args[1] + 'T12:00') : noon(Date.now()), g, t, raf = 0, opened = null;
  const light = () => { document.body.classList.toggle('redlight', red); btn.setAttribute('aria-pressed', String(red)); }, btn = ibtn('bulb', 'Lumière rouge, pour garder les yeux habitués au noir', () => { red = !red; ctx.store.set('skyred', red); light(); });
  const cal = args[0] === 'calendrier', tab = (k, l) => h('button', { 'aria-pressed': String(cal === (k === 'calendrier')), onclick: () => ctx.go(k ? 'ciel/' + k : 'ciel') }, l);
  document.body.classList.add('skynight'); light(); const where = h('button.chip.where', { onclick: () => choosePlace(ctx, q => { p = q; start(); }, p) });
  host.append(ctx.page('Ciel', { actions: [where, btn], cls: 'sky two' }, h('div.tabs', tab('', 'Ce soir'), tab('calendrier', 'Calendrier')), body));
  function start() { where.replaceChildren(icon('target'), p ? p.name : 'Lieu'); if (!p) { body.replaceChildren(h('div.empty', h('h2', 'D’où observes-tu ?'), h('p', 'Le ciel dépend de l’endroit. Une ville proche suffit.'), h('button.btn.main', { onclick: () => choosePlace(ctx, q => { p = q; start(); }, p) }, 'Choisir un lieu'))); return; } cal ? calendar() : tonight(); }

  function tonight() {
    g = night(n0, p); const now = Date.now(), inNight = now > g.set && now < g.rise; t = inNight ? now : Math.max(g.dark, Math.min(n0 + 10 * HOUR, g.dawn));
    const clock = h('b.clock'), map = h('div.mapbox'), list = h('div.stack'), today = same(n0, noon(now)), slide = h('input', { type: 'range', min: 0, max: Math.round((g.rise - g.set) / 6e5), value: Math.round((t - g.set) / 6e5), 'aria-label': 'Heure d’observation', oninput: e => { t = g.set + e.target.value * 6e5; if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); } });
    const jump = (v, l) => h('button.chip', { onclick: () => { t = Math.max(g.set, Math.min(g.rise, v)); slide.value = Math.round((t - g.set) / 6e5); draw(); } }, l);
    const kinds = h('select', { 'aria-label': 'Genre d’objet', onchange: e => { pref.kind = e.target.value; keep(); draw(); } }, [['', 'Tous les objets'], ...Object.entries(KIND).map(([k, v]) => [k, v[1]])].map(([v, l]) => h('option', { value: v, selected: v === pref.kind }, l)));
    const mins = h('div.chips.wrap', { role: 'group', 'aria-label': 'Élévation minimale' }, [[0, 'Tout'], [30, '30° +'], [45, '45° +'], [60, '60° +']].map(([v, l]) => h('button.chip', { 'aria-pressed': String(v === pref.min), onclick: e => { pref.min = v; keep(); [...mins.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); draw(); } }, l)));
    const open = o => detail(o, t, g, p), row = r => h('button.item.skyitem', { onclick: () => open(r.o) }, r.o.img || r.o.v ? pic(r.o, r.o.img ? 'photos' : 'vues', g, 'mini') : h('span.skypic.mini.none', icon('star')), h('span.grow', h('b', r.o.title), h('small', `${r.o.sub === r.o.title ? phase(g.age) : r.o.sub}, ${wind(r.az)}`), h('span.fits', badge(r.f), r.o.e ? h('span.fit.eye', 'Œil nu') : '')), h('span.el', gauge(r.alt), h('b', deg(r.alt))));
    // Les planètes ont chacune leur moment : un geste pour y aller.
    const turns = ['venus', 'mars', 'jupiter', 'saturne'].map(k => ({ k, ...highest(k, g, p) })).filter(r => r.alt > 20).sort((a, b) => a.t - b.t);
    function draw() {
      clock.textContent = hm(t); slide.setAttribute('aria-valuetext', hm(t));
      const all = d.objects.filter(o => !pref.kind || o.t === pref.kind || (pref.kind === 'planete' && o.t === 'lune')).map(o => { const a = look(o.o, t, p); return { o, ...a, f: fitNow(o, t, p, g).f }; }).filter(r => r.alt > Math.max(pref.min, 3)).sort((a, b) => b.alt - a.alt);
      const top = all.filter(r => r.f === 2 && r.o.i === 3), more = all.filter(r => r.f === 2 && r.o.i < 3), hard = all.filter(r => r.f < 2), group = (title, l, n) => l.length > 0 && h('details.shelf', { open: opened === title, ontoggle: e => { if (e.target.open) opened = title; else if (opened === title) opened = null; } }, h('summary', h('b', title), h('span', l.length), icon('down')), h('div.list', l.slice(0, n).map(row)));
      map.replaceChildren(skyMap(d, [...top, ...more.filter(r => r.o.t === 'planete')].slice(0, 14), t, p, pref.min, open));
      list.replaceChildren(...[top.length ? h('div.list', top.map(row)) : h('p.muted', all.length ? 'Aucun des plus beaux objets à cette hauteur. Regarde plus bas, ou change l’heure.' : 'Rien à cette hauteur pour l’instant. Change l’heure ou l’élévation.'), group('Aussi à ta portée', more, 60), group('Limites ou non adaptés', hard, 60)].filter(Boolean));
    }
    body.replaceChildren(h('div.cols', h('div.col', h('section.card.nightcard', moonIcon(g.lit, g.waxing), h('div', h('b', today ? 'Cette nuit' : up1(dayName(n0))), h('p', g.full ? `Nuit noire de ${hm(g.dark)} à ${hm(g.dawn)}.` : `Le ciel ne devient pas tout à fait noir. Au mieux de ${hm(g.dark)} à ${hm(g.dawn)}.`), h('p', moonText(g))), !today && h('button.link', { onclick: () => { n0 = noon(Date.now()); tonight(); } }, 'Revenir à ce soir')),
      map, h('div.hour', h('div.split', h('span', 'À'), clock, h('div.row', inNight && jump(now, 'Maintenant'), jump(g.dark, 'Nuit noire'))), slide, turns.length > 0 && h('div.turns', h('span', 'Au plus haut'), turns.map(r => jump(r.t, `${PL[r.k][0]} ${hm(r.t)}`))))), h('div.col', h('div.filters', h('h2', 'Élévation'), mins, kinds), list)));
    draw();
  }

  function calendar() {
    let base = new Date(n0); base = new Date(base.getFullYear(), base.getMonth(), 1); const box = h('section.card.cal'), side = h('div.stack'), today = noon(Date.now()); let pick = Math.max(n0, today);
    const good = e => e.all < HOUR / 2 ? 0 : e.free / e.all > .85 ? 2 : e.free / e.all > .35 ? 1 : 0, hours = ms => { const m = Math.round(ms / 9e5) * 15; return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 : ''}`; };
    function month() {
      const y = base.getFullYear(), m = base.getMonth(), n = new Date(y, m + 1, 0).getDate(), lead = (base.getDay() + 6) % 7, days = Array.from({ length: n }, (_, i) => evening(+new Date(y, m, i + 1, 12), p)); if (new Date(pick).getMonth() !== m || new Date(pick).getFullYear() !== y) pick = days.find(e => good(e) === 2 && e.noon >= today)?.noon ?? days[0].noon;
      const sel = days.find(e => e.noon === pick) || days[0], step = k => () => { base = new Date(y, m + k, 1); month(); };
      box.replaceChildren(h('div.calhead', ibtn('back', 'Mois précédent', step(-1)), h('h2', `${up1(MONTHS[m])} ${y}`), ibtn('back', 'Mois suivant', step(1), 'flipx')), h('div.calgrid', [...'LMMJVSD'].map(c => h('small', { 'aria-hidden': 'true' }, c)), Array.from({ length: lead }, () => h('i')), days.map((e, i) => h('button', { class: `q${good(e)}${e.noon < today ? ' old' : ''}`, 'aria-pressed': String(e.noon === pick), 'aria-label': `${i + 1} ${MONTHS[m]}, ${['soirée gênée par la Lune', 'soirée moyenne', 'bonne soirée'][good(e)]}`, onclick: () => { pick = e.noon; month(); } }, h('b', i + 1), moonIcon(e.lit, e.waxing)))), h('p.key2', h('i.q2'), 'Sans Lune', h('i.q1'), 'Une partie de la soirée', h('i.q0'), 'Lune gênante'));
      const P = ['lune', ...PLANETS].filter(k => !['mercure', 'neptune', 'lune'].includes(k)).map(k => ({ k, ...highest(k, { dark: sel.dark, dawn: Math.min(sel.dawn, sel.noon + 14 * HOUR) }, p) })).filter(r => r.alt > 20).sort((a, b) => b.alt - a.alt);
      side.replaceChildren(h('section.card.pick', h('h2', up1(dayName(sel.noon))), h('p', `${['La Lune éclaire presque toute la soirée.', 'Une partie de la soirée est sans Lune.', 'Bonne soirée, sans Lune.'][good(sel)]} ${sel.free ? `${hours(sel.free)} de nuit noire avant 2 h.` : ''}`), h('p', P.length ? ['Avant 2 h : ', P.map((r, i) => [i ? ', ' : '', h('b', PL[r.k][0]), ` à ${deg(r.alt)}`]), '.'] : 'Pas de planète bien placée avant 2 h.'), h('button.btn.main.wide', { onclick: () => ctx.go(`ciel/nuit/${new Date(sel.noon).toLocaleDateString('sv-SE')}`) }, 'Voir le ciel de cette nuit')), later);
    }
    const what = e => e.kind === 'opposition' ? [`${PL[e.k][0]} au plus près`, 'Visible toute la nuit, à son meilleur de l’année.'] : e.kind === 'meteores' ? [`Étoiles filantes : ${e.name}`, `À l’œil nu. ${e.lit < .35 ? 'Peu de Lune, bonnes conditions.' : e.lit < .7 ? 'Lune présente une partie de la nuit.' : 'Lune gênante cette année.'}`] : e.kind === 'soleil' ? ['Éclipse partielle de Soleil', `Maximum vers ${hm(e.t)}, environ ${e.part} % du diamètre caché. Jamais sans filtre solaire, ni à l’œil ni au télescope.`] : [e.total ? 'Éclipse totale de Lune' : 'Éclipse partielle de Lune', `Maximum visible vers ${hm(e.t)}.`];
    const later = h('div.stack', h('h2.sec', 'À ne pas manquer'), h('div.list', events(Date.now(), p).slice(0, 12).map(e => { const [a, b] = what(e), D = new Date(e.t); return h('div.item.ev', h('span.evd', h('b', D.getDate()), h('small', D.toLocaleDateString('fr-FR', { month: 'short' }))), h('span.grow', h('b', a), h('small', b))); })));
    body.replaceChildren(h('div.cols', h('div.col', box), h('div.col', side))); month();
  }
  start(); return () => { cancelAnimationFrame(raf); document.body.classList.remove('skynight', 'redlight'); };
}
// Sur l'accueil : l'heure de la nuit noire et les planètes bien placées dans la soirée.
function resume(p) { const g = night(noon(Date.now()), p), stop = Math.min(g.dawn, g.noon + 13 * HOUR), l = ['jupiter', 'saturne', 'mars', 'venus'].map(k => [PL[k][0], highest(k, { dark: g.dark, dawn: stop }, p)]).filter(x => x[1]?.alt > 25).sort((a, b) => b[1].alt - a[1].alt).slice(0, 2); return { text: `Nuit noire ${g.full ? `à ${hm(g.dark)}` : 'incomplète ce soir'}`, more: l.length ? `${l.map(x => x[0]).join(' et ')} bien placé${l.length > 1 ? 's' : x1(l[0][0])} ce soir` : g.lit < .35 ? 'Peu de Lune ce soir' : `Lune éclairée à ${Math.round(g.lit * 100)} %` }; }
const x1 = n => n === 'Vénus' ? 'e' : '';
export default {
  id: 'sky', path: 'ciel', name: 'Ciel', icon: 'scope', color: 'plum', render: page,
  place(d) { const r = d?.place ? resume(d.place) : { text: 'Que voir ce soir au télescope' }; return { art: domeArt(), ...r }; },
};
