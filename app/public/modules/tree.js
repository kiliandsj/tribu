import { h, api, form, field, input, select, dateInput, dateText, sheet, confirmSheet, icon, ibtn, act, oops, toast, empty, plural, check } from '../ui.js';
import { avatar, portrait } from '../photo.js';
import { svg, treeArt, moment, sky, snow, crest } from '../scene.js';
const W = 104, H = 146, GX = 10, CX = 32, UP = 4, DOWN = 5;
const full = p => [p.first, p.last].filter(Boolean).join(' ');
// Prénom sur deux lignes au plus, coupé là où la plus longue est la plus courte ; sa largeur fixe la taille des lettres.
const ruler = document.createElement('canvas').getContext('2d'); ruler.font = '600 20px Figtree, sans-serif'; const wide = t => ruler.measureText(t).width / 20 * 1.06;
function nameLines(first) {
  const given = first.trim().split(/\s+/), t = given.length > 2 ? given[0] : given.join(' '), cuts = [...t.matchAll(/[\s-]/g)].map(m => [t.slice(0, m.index + 1).trim(), t.slice(m.index + 1)]), one = { l: [t], em: wide(t) };
  return cuts.reduce((a, l) => { const em = Math.max(...l.map(wide)); return em < a.em * .8 ? { l, em } : a; }, one);
}
const years = p => p.birth.y ? String(p.birth.y) : '';

function index(d) {
  const by = new Map(d.persons.map(p => [p.id, { ...p, parents: [], kids: [], mates: [], sibs: [] }]));
  for (const { child, parent } of d.parents) { by.get(child)?.parents.push(parent); by.get(parent)?.kids.push(child); }
  for (const { a, b, ended } of d.couples) { by.get(a)?.mates.push({ id: b, ended }); by.get(b)?.mates.push({ id: a, ended }); }
  for (const { a, b } of d.siblings || []) { by.get(a)?.sibs.push(b); by.get(b)?.sibs.push(a); }
  const age = (a, b) => (by.get(a).birth.y ?? 9999) - (by.get(b).birth.y ?? 9999) || a - b, order = { M: 0, '': 1, F: 2 };
  for (const p of by.values()) {
    p.kids.sort(age); p.parents.sort((a, b) => order[by.get(a).sex] - order[by.get(b).sex]);
    for (const k of p.kids) for (const o of by.get(k).parents) if (o !== p.id && !p.mates.some(m => m.id === o)) p.mates.push({ id: o, none: true }); // co-parent sans couple déclaré
  }
  return by;
}
// Frères et sœurs : un parent en commun, ou un lien direct quand les parents ne sont pas connus.
const siblings = (by, id) => [...new Set([...by.get(id).parents.flatMap(p => by.get(p).kids), ...by.get(id).sibs])].filter(s => s !== id);
// Liens sans doute oubliés : le parent d'un frère ou d'une sœur, ou le conjoint du seul parent connu.
function missing(by) {
  const out = new Map(), add = (child, parent, why) => { const k = `${child}-${parent}`; if (child !== parent && !out.has(k)) out.set(k, { k, child, parent, why }); };
  for (const p of by.values()) {
    if (p.parents.length > 1) continue;
    for (const s of siblings(by, p.id)) { const q = by.get(s); if (p.parents.every(x => q.parents.includes(x))) for (const x of q.parents) if (!p.parents.includes(x)) add(p.id, x, `déjà parent de ${q.first}`); }
    const one = p.parents.length && by.get(p.parents[0]), mates = one ? one.mates.filter(m => !m.none) : []; if (mates.length === 1 && !mates[0].ended) add(p.id, mates[0].id, `en couple avec ${one.first}`);
  }
  return [...out.values()];
}
// Disposition « sablier » autour d'une personne : ascendants au-dessus, fratrie à gauche, descendants en dessous.
// Les branches sont des courbes ; leur épaisseur diminue en s'éloignant de la personne centrale.
// En vue élargie s'ajoutent les conjoints et enfants des frères et sœurs, puis les oncles, tantes et cousins, rangés au plus près sans chevauchement.
function layout(by, focus, GY, broad) {
  const nodes = [], lines = [], y = g => g * (H + GY), C = 42; // C : centre du portrait
  // Le « + » : au moins un proche direct n'est pas à l'écran.
  const done = () => { const on = new Set(nodes.map(n => n.id)); for (const n of nodes) { const p = by.get(n.id); n.more = [...p.parents, ...p.kids, ...p.mates.map(m => m.id), ...siblings(by, n.id)].some(x => !on.has(x)); } return { nodes, lines }; };
  const node = (id, x, g, o) => nodes.push({ id, x, y: y(g), ...o });
  const branch = (x1, y1, x2, y2, g) => { const m = (y1 + y2) / 2 + 6; lines.push({ p: [x1, y1, x1, m, x2, m, x2, y2], w: Math.max(3, 8 - Math.abs(g) * 1.6) }); };
  // Deux branches qui se rejoignent entre les portraits ; un cœur marque les couples.
  const bond = (a, b, yy, link) => lines.push({ d: `M${a + 36} ${yy + C + 8}Q${(a + b) / 2} ${yy + C + 50} ${b - 36} ${yy + C + 8}`, cls: 'bond', heart: link && [(a + b) / 2, yy + C + 29, link.ended] });
  const arc = (a, b, yy, i, link) => lines.push({ d: `M${a + 14} ${yy + 6}C${a + 50} ${yy - 34 - i * 6} ${b - 50} ${yy - 34 - i * 6} ${b - 14} ${yy + 6}`, cls: 'bond', heart: [(a + b) / 2, yy - 24 - i * 4.5, link.ended] });
  const down = (id, g, seen, end = DOWN, slim = false) => { // slim : au dernier rang, la personne seule
    const p = by.get(id), mates = seen.has(id) || slim && g === end ? [] : p.mates, next = new Set(seen).add(id), rowW = W + mates.length * (W + CX);
    const groups = g < end && !seen.has(id) ? [...mates.map((m, i) => ({ i, kids: p.kids.filter(k => by.get(k).parents.includes(m.id)) })), { i: -1, kids: p.kids.filter(k => by.get(k).parents.length < 2) }].filter(x => x.kids.length) : [];
    groups.sort((a, b) => a.i - b.i); for (const q of groups) q.kids = q.kids.map(k => down(k, g + 1, next, end, slim));
    const blocks = groups.flatMap(q => q.kids), kidsW = blocks.reduce((s, b) => s + b.w, 0) + GX * Math.max(0, blocks.length - 1), w = Math.max(rowW, kidsW);
    return { id, w, rowW, mates, groups, kidsW, at: (w - rowW) / 2 };
  };
  const drawDown = (b, x, g) => {
    const px = x + b.at, mid = px + W / 2; node(b.id, px, g, { main: g === 0 && b.id === focus });
    b.mates.forEach((m, i) => { const mx = px + (i + 1) * (W + CX), c = mx + W / 2; node(m.id, mx, g); if (!i) bond(mid, c, y(g), m.none ? null : m); else if (!m.none) arc(mid, c, y(g), i, m); });
    let kx = x + (b.w - b.kidsW) / 2;
    b.groups.forEach(q => {
      const single = q.i !== 0, sx = q.i < 0 ? mid : q.i > 0 ? px + (q.i + 1) * (W + CX) + W / 2 : px + W + CX / 2, sy = single ? y(g) + H - 8 : y(g) + C + 29;
      for (const k of q.kids) { branch(sx, sy, kx + k.at + W / 2, y(g + 1) + 4, g + 1); drawDown(k, kx, g + 1); kx += k.w + GX; }
    });
  };
  // Un seul parent connu : son conjoint figure à côté de lui, mais la branche ne part que du parent.
  const up = (id, g) => {
    const ps = g < UP ? by.get(id).parents.map(q => up(q, g + 1)) : [], m = ps.length === 1 && [...by.get(ps[0].id).mates].filter(m => !m.none && m.id !== id).sort((a, b) => a.ended - b.ended)[0];
    if (m) { const b = { id: m.id, ps: [], w: W, step: true }; by.get(m.id).sex === 'M' && by.get(ps[0].id).sex !== 'M' ? ps.unshift(b) : ps.push(b); }
    return { id, ps, w: Math.max(W, ps.reduce((s, b) => s + b.w, 0) + CX * Math.max(0, ps.length - 1)) };
  };
  const roots = new Map(); let root = null; // roots : point d'où partent les enfants d'un couple, par enfant
  const drawUp = (b, cx, g) => {
    if (!b.ps.length) return; let x = cx - (b.ps.reduce((s, q) => s + q.w, 0) + CX * (b.ps.length - 1)) / 2; const c = [], step = b.ps.findIndex(q => q.step);
    for (const q of b.ps) { const m = x + q.w / 2; c.push(m); node(q.id, m - W / 2, -(g + 1), {}); drawUp(q, m, g + 1); x += q.w + CX; }
    const py = y(-(g + 1)), two = c.length === 2, both = two && step < 0, sx = both ? (c[0] + c[1]) / 2 : c[step === 0 ? 1 : 0], sy = both ? py + C + 29 : py + H - 8;
    if (two) { const link = by.get(b.ps[0].id).mates.find(m => m.id === b.ps[1].id); bond(c[0], c[1], py, link && !link.none ? link : null); }
    if (g === 0) root = [sx, sy]; roots.set(b.id, [sx, sy]); branch(sx, sy, cx, y(-g) + 4, g + 1);
  };
  const f = by.get(focus), d = down(focus, 0, new Set()), fx = -d.at - W / 2; drawDown(d, fx, 0); drawUp(up(focus, 0), 0, 0);
  const kin = id => siblings(by, id), sibs = kin(focus).reverse();
  // Parents non renseignés : la fratrie part d'une même fourche, au-dessus du portrait.
  const fork = (cx, g) => { const at = [cx, y(g) - 76]; branch(...at, cx, y(g) + 4, 1); return at; };
  if (!root && sibs.length) root = fork(0, 0);
  if (!broad) { sibs.forEach((s, i) => { const x = -W / 2 - (i + 1) * (W + GX); node(s, x, 0); if (root) branch(...root, x + W / 2, y(0) + 4, 1); }); return done(); }
  const spans = (b, x, g, o = new Map()) => { const e = o.get(g) || [1e9, -1e9]; o.set(g, [Math.min(e[0], x + b.at), Math.max(e[1], x + b.at + b.rowW)]); let kx = x + (b.w - b.kidsW) / 2; for (const q of b.groups) for (const k of q.kids) { spans(k, kx, g + 1, o); kx += k.w + GX; } return o; };
  const shown = id => nodes.some(n => n.id === id);
  // Pose une famille à gauche ou à droite de ce qui occupe déjà les mêmes rangs.
  const beside = (id, g, end, left, from) => {
    if (shown(id)) return; const b = down(id, g, new Set(), end, true); let x = null;
    for (const [r, [lo, hi]] of spans(b, 0, g)) { const on = nodes.filter(n => n.y === y(r)).map(n => n.x); if (!on.length) continue; const v = left ? Math.min(...on) - GX * 2 - hi : Math.max(...on) + W + GX * 2 - lo; x = x === null ? v : left ? Math.min(x, v) : Math.max(x, v); }
    drawDown(b, x ?? 0, g); if (from) branch(...from, x + b.at + W / 2, y(g) + 4, g ? 2 : 1);
  };
  for (const s of sibs) beside(s, 0, 1, true, root);
  const [pa, ma] = f.parents; for (const q of [pa, ma]) if (q && !roots.has(q) && kin(q).some(u => !shown(u))) roots.set(q, fork(nodes.find(n => n.id === q).x + W / 2, -1)); if (pa) for (const u of kin(pa).reverse()) beside(u, -1, 0, true, roots.get(pa)); if (ma) for (const u of kin(ma)) beside(u, -1, 0, false, roots.get(ma));
  return done();
}
// Tout ce qui est relié, de proche en proche, à une personne.
function family(by, id) { const seen = new Set([id]), todo = [id]; while (todo.length) { const p = by.get(todo.pop()); for (const x of [...p.parents, ...p.kids, ...p.mates.map(m => m.id), ...p.sibs]) if (!seen.has(x)) { seen.add(x); todo.push(x); } } return seen; }
const KIN = { parent: 'Parent', partner: 'Conjoint', child: 'Enfant', sibling: 'Frère ou sœur' };

async function render(host, [gArg, pArg], ctx) {
  const groups = ctx.me.groups; if (!groups.length) { host.append(ctx.page('Arbre', {}, empty('Aucun groupe', 'Il faut appartenir à un groupe pour partager un arbre.'))); return; }
  const remembered = ctx.store.get('tree') || {}, gid = (groups.find(g => g.id === +(gArg || remembered.last)) || groups[0]).id;
  const at = moment(); let broad = !!remembered.broad, data, by, focus = +pArg || remembered[gid], sel = null, view = { x: 0, y: 0, k: 1 }, box = null, gap = 78, rows = 1; const base = `/tree/${gid}`;
  const canvas = h('div.canvas'), port = h('div.port', { tabindex: 0, 'aria-label': 'Arbre, déplaçable au doigt ou à la souris' }, canvas), dock = h('div.dock'), wider = h('button.wider', { onclick: () => { broad = !broad; ctx.store.set('tree', { ...(ctx.store.get('tree') || {}), broad }); draw(true); } }), body = h('div.treebody');
  const apply = () => { canvas.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.k})`; canvas.classList.toggle('far', view.k < .8); canvas.style.setProperty('--fs', Math.min(broad ? 31 : 27, Math.max(15.5, 12.5 / view.k)) + 'px'); }; // de loin, le prénom seul, toujours lisible
  const zoom = (f, cx = port.clientWidth / 2, cy = port.clientHeight / 2) => { const k = Math.min(1.8, Math.max(.2, view.k * f)), r = k / view.k; view = { k, x: cx - (cx - view.x) * r, y: cy - (cy - view.y) * r }; apply(); };
  function fit(all) {
    const low = port.clientHeight < 480 && port.clientWidth > 640, w = port.clientWidth - (low ? 380 : port.clientWidth < 700 ? 0 : 76), ht = port.clientHeight - (low ? 0 : dock.offsetHeight) - 12; // téléphone couché : le volet passe à droite
    if (!w || !box) return;
    // Les générations s'écartent pour occuper la hauteur de l'écran.
    const want = rows > 1 ? Math.min(165, Math.max(62, ((ht - 78) / Math.min(1.55, (w - 24) / (box.x2 - box.x1)) - 92 - rows * H) / (rows - 1))) : gap; if (Math.abs(want - gap) > 5) { gap = want; draw(); }
    const k = Math.min(1.55, (w - 24) / (box.x2 - box.x1), (ht - 78) / (box.y2 - box.y1));
    const near = broad ? .3 : .47; // en vue élargie, on accepte des portraits plus petits pour tout montrer
    if (all || k >= near) { const z = Math.max(.2, k), spare = Math.max(0, ht - 78 - (box.y2 - box.y1) * z); view = { k: z, x: (w - (box.x1 + box.x2) * z) / 2, y: ht - 6 - box.y2 * z - spare * .4 }; }
    else { const z = broad ? .42 : Math.max(.6, Math.min(.85, k * 1.7)); view = { k: z, x: w / 2, y: Math.min(ht - H * z - 70, Math.max(ht * .38, ht - box.y2 * z - 14)) }; }
    apply(); body.classList.toggle('moved', !all && k < near); // au téléphone, le bouton « Tout afficher » n'apparaît que s'il sert
  }
  const leaves = ([x0, y0, x1, y1, x2, y2, x3, y3], n) => [.34, .62].map((t, i) => { const u = 1 - t, q = (a, b, c, d) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d, x = q(x0, x1, x2, x3), y = q(y0, y1, y2, y3), side = (i + n) % 2 ? 1 : -1; return `<path class="lf${(i + n) % 3}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${side * 58})" d="M0 0C-6 -7 -5 -16 0 -21C5 -16 6 -7 0 0Z"/>`; }).join('');
  function draw(refit) {
    if (!data.persons.length) { body.replaceChildren(empty('L’arbre n’a pas encore de racine', 'Commence par toi. Tu ajouteras ensuite tes parents, tes proches et leurs photos autour de ton portrait.', h('button.btn.main', { onclick: () => create() }, icon('plus'), 'Planter l’arbre'))); return; }
    if (!by.has(focus)) focus = data.persons.reduce((a, p) => by.get(p.id).kids.length + by.get(p.id).parents.length > by.get(a).kids.length + by.get(a).parents.length ? p.id : a, data.persons[0].id);
    if (sel && !by.has(sel)) sel = null;
    ctx.store.set('tree', { ...(ctx.store.get('tree') || {}), last: gid, [gid]: focus });
    const { nodes, lines } = layout(by, focus, gap, broad), x1 = Math.min(...nodes.map(n => n.x)), x2 = Math.max(...nodes.map(n => n.x)) + W, y1 = Math.min(...nodes.map(n => n.y - 30), ...lines.filter(l => l.p).map(l => l.p[1] - 8)), y2 = Math.max(...nodes.map(n => n.y)) + H; box = { x1, x2, y1, y2: y2 + 62 }; rows = Math.round((y2 - H - Math.min(...nodes.map(n => n.y))) / (H + gap)) + 1;
    const pad = 90, ground = y2 + 46, cx = nodes.find(n => n.main).x + W / 2, low = nodes.filter(n => n.y + H === y2), solo = low.length === 1 && low[0].main;
    // Un bouquet de feuillage derrière chaque portrait, différent d'une personne à l'autre.
    const bush = n => { const r = i => ((n.id * 73 + i * 41) % 17) / 17, px = n.x + W / 2, py = n.y + 42; return [[-31, 6, 23], [30, 4, 24], [-19, -30, 26], [20, -30, 25], [0, 6, 48]].map(([dx, dy, q], i) => [px + dx + r(i) * 6 - 3, py + dy + r(i + 5) * 8 - 4, q + r(i + 9) * 5, (n.id + i) % 3]); };
    const bushes = nodes.flatMap(bush), dot = (c, up = 0) => ([bx, by, q, t]) => `<circle class="${c}${up ? '' : t}" cx="${bx.toFixed(1)}" cy="${(by - up).toFixed(1)}" r="${q.toFixed(1)}"/>`;
    const stems = low.map(n => { const a = n.x + W / 2, w = solo ? 15 : 5, f = solo ? 34 : 10, t = n.y + H - 30; return `<path class="stem" d="M${a - w} ${t}C${a - w} ${ground - 14} ${a - w - 4} ${ground - 4} ${a - f} ${ground + 14}H${a + f}C${a + w + 4} ${ground - 4} ${a + w} ${ground - 14} ${a + w} ${t}Z"/>`; }).join('');
    const hearts = lines.filter(l => l.heart).map(({ heart: [a, b, ended] }) => `<g transform="translate(${a} ${b})"><circle class="knot" r="12"/><path class="heart${ended ? ' ended' : ''}" d="M0 6.500C-8 0 -6.500 -6 -3 -6C-1 -6 0 -4 0 -3C0 -4 1 -6 3 -6C6.500 -6 8 0 0 6.500Z"/></g>`).join('');
    const tufts = Array.from({ length: 15 }, (_, i) => { const a = cx + (i - 7) * 74 + (i * 37) % 30, b = ground + ((a - cx) / 1500) ** 2 * 220 + 16 + (i * 13) % 26; return `<path class="tuft" d="M${a - 7} ${b}q2 -9 -2 -15q7 5 8 15q1 -13 7 -18q-1 10 1 18z"/>`; }).join('');
    const art = svg(`<svg class="links" width="${x2 - x1 + 2 * pad}" height="${y2 - y1 + 2 * pad}" viewBox="${x1 - pad} ${y1 - pad} ${x2 - x1 + 2 * pad} ${y2 - y1 + 2 * pad}" aria-hidden="true"><ellipse class="earth" cx="${cx}" cy="${ground + 1500}" rx="4200" ry="1500"/>${tufts}${stems}${lines.map(l => l.p ? `<path class="limb" stroke-width="${l.w}" d="M${l.p[0]} ${l.p[1]}C${l.p.slice(2).join(' ')}"/>` : '').join('')}${lines.filter(l => l.p).map((l, i) => leaves(l.p, i)).join('')}${at.season === 'winter' ? bushes.map(dot('snowcap', 6)).join('') : ''}${bushes.map(dot('leaf')).join('')}${lines.filter(l => l.cls).map(l => `<path class="bond" d="${l.d}"/>`).join('')}${hearts}</svg>`);
    art.style.left = x1 - pad + 'px'; art.style.top = y1 - pad + 'px';
    canvas.replaceChildren(art, ...nodes.map(n => { const p = by.get(n.id); return h('button.person', { 'data-id': n.id, class: `${n.main ? 'main' : ''}${n.id === sel ? ' sel' : ''}`, css: { left: n.x + 'px', top: n.y + 'px' }, 'aria-pressed': String(n.id === sel), onclick: () => { if (!dragged) choose(n.id); } }, avatar(p), h('span.plate', (({ l, em }) => h('b', { css: { '--em': em.toFixed(2) } }, l.map((t, i) => [i > 0 && h('br'), t])))(nameLines(p.first)), p.last && h('span', p.last), years(p) && h('small', years(p))), p.notes > 0 && h('em', { title: plural(p.notes, 'note') }, icon('note')), n.more && h('i', { title: 'D’autres proches ne sont pas affichés ici' }, '+')); }));
    if (!body.contains(port)) body.replaceChildren(port, wider, h('div.zoom', ibtn('plus', 'Agrandir', () => zoom(1.3)), ibtn('minus', 'Réduire', () => zoom(1 / 1.3)), ibtn('target', 'Tout afficher', () => fit(true))), dock);
    wider.hidden = !broad && layout(by, focus, gap, true).nodes.length <= nodes.length; wider.replaceChildren(icon(broad ? 'minus' : 'plus'), broad ? 'Resserrer' : 'Élargir'); wider.title = broad ? 'Revenir à la lignée directe' : 'Ajouter oncles, tantes, cousins, neveux et nièces'; drawDock(); if (refit) requestAnimationFrame(() => fit());
  }
  function choose(id) { sel = sel === id ? null : id; for (const e of canvas.querySelectorAll('.person')) { const on = +e.dataset.id === sel; e.classList.toggle('sel', on); e.setAttribute('aria-pressed', String(on)); } drawDock(); const e = sel && canvas.querySelector('.person.sel'); if (e) { const over = e.getBoundingClientRect().bottom - dock.getBoundingClientRect().top + 14; if (over > 0) { view.y -= over; apply(); } } }
  function drawDock() {
    const p = sel && by.get(sel), kin = family(by, focus), lone = data.persons.filter(x => !kin.has(x.id)); dock.classList.toggle('open', !!p);
    if (p) dock.replaceChildren(h('div.who', avatar(p), h('span.grow', h('b', full(p)), h('small', years(p) || 'Dates inconnues')), h('button.btn.main', { onclick: () => open(p.id) }, 'Fiche'), ibtn('close', 'Fermer', () => choose(p.id))),
      h('div.kin', Object.entries(KIN).map(([t, l]) => h('button', { disabled: t === 'parent' && p.parents.length > 1, onclick: () => attach(p, t) }, icon('plus'), l))), focus !== p.id && h('button.link', { onclick: () => center(p.id) }, 'Voir l’arbre autour de ' + p.first));
    else dock.replaceChildren(...(lone.length ? [h('p', h('b', lone.length > 1 ? `${lone.length} personnes sans lien avec cet arbre` : '1 personne sans lien avec cet arbre'), h('small', 'Touche un portrait pour le relier.')), h('div.lone', lone.map(x => h('button', { onclick: () => join(x) }, avatar(x), h('small', x.first))))] : [h('p.hint', 'Touche un portrait pour ajouter ou relier ses proches.')]), ...holes());
  }
  const pts = new Map(); let dragged = false, last = null;
  const mid = () => { const [a, b] = [...pts.values()], r = port.getBoundingClientRect(); return b ? { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top, d: Math.hypot(a.x - b.x, a.y - b.y) } : { x: a.x - r.left, y: a.y - r.top, d: 0 }; };
  port.addEventListener('pointerdown', e => { if (e.button) return; if (!pts.size) dragged = false; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = mid(); });
  const pmove = e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const m = mid(); if (!dragged && Math.hypot(m.x - last.x, m.y - last.y) < 6 && Math.abs(m.d - last.d) < 6) return; dragged = true; body.classList.add('moved'); view.x += m.x - last.x; view.y += m.y - last.y; if (m.d && last.d) zoom(m.d / last.d, m.x, m.y); else apply(); last = m; };
  const pup = e => { if (pts.delete(e.pointerId) && pts.size) last = mid(); };
  addEventListener('pointermove', pmove); addEventListener('pointerup', pup); addEventListener('pointercancel', pup);
  port.addEventListener('wheel', e => { e.preventDefault(); const r = port.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  const load = async refit => { data = await api('GET', base); by = index(data); draw(refit); };
  const center = id => { focus = id; draw(true); };

  // Grille de portraits pour choisir quelqu'un.
  function picker(list, pick) {
    const box = h('div.faces'), show = q => box.replaceChildren(...list.filter(p => `${full(p)} ${p.maiden || ''}`.toLocaleLowerCase('fr').includes(q)).map(p => h('button', { type: 'button', onclick: () => pick(p) }, avatar(p), h('b', p.first), h('small', p.last || (p.birth ? years(p) : ''))))); show('');
    return h('div.stack', list.length > 8 && input({ type: 'search', placeholder: 'Rechercher', 'aria-label': 'Rechercher', oninput: e => show(e.target.value.trim().toLocaleLowerCase('fr')) }), box);
  }
  const coParent = p => p.mates.length ? select([...p.mates.map(x => [x.id, full(by.get(x.id))]), ['', 'Non précisé']], p.mates[0].id) : null;
  const post = (v, relation) => api('POST', base + '/persons', { ...v, relation });
  // Ce que le nouveau lien entraîne pour les autres : coché d'avance quand c'est évident, toujours modifiable.
  // p : la personne touchée ; x : celle qu'on lui relie, ou null si sa fiche n'existe pas encore.
  function also(type, p, x) {
    const parts = [], rel = {}, room = l => l.filter(s => by.get(s).parents.length < 2);
    const ticks = (title, ids, on, key) => { if (!ids.length) return; const bs = ids.map(k => [k, check(full(by.get(k)), on(k))]); parts.push(h('fieldset.also', h('legend', title), bs.map(b => b[1]))); rel[key] = () => bs.filter(b => b[1].firstChild.checked).map(b => b[0]); };
    const other = (q, label) => { const c = q && coParent(q); if (c) { parts.push(field(label, c)); rel.co = () => c.value ? +c.value : null; } };
    const kid = type === 'parent' ? p : type === 'child' ? x : null;
    if (type === 'child') other(p, 'Autre parent'); else if (type === 'parent' && x && !p.parents.length) other(x, 'Autre parent');
    if (kid) { const par = type === 'parent' ? x?.id : p.id; ticks(type === 'parent' ? 'Aussi parent de' : `${p.first} est aussi parent de`, room(siblings(by, kid.id)).filter(s => s !== par && !by.get(s).parents.includes(par)), s => by.get(s).parents.every(q => kid.parents.includes(q)), 'also'); }
    if (type === 'parent' && p.parents.length === 1 && !(x && x.mates.some(m => !m.none && m.id === p.parents[0]))) { const c = check(`En couple avec ${by.get(p.parents[0]).first}`, true); parts.push(c); rel.couple = () => c.firstChild.checked; }
    if (type === 'partner') ticks('Enfants en commun', [...new Set([...p.kids, ...(x?.kids || [])])].filter(k => by.get(k).parents.length === 1 && k !== p.id && k !== x?.id), k => !by.get(by.get(k).parents[0]).mates.some(m => !m.none), 'also');
    if (type === 'sibling') { const ps = p.parents.length ? p.parents : x?.parents || []; if (ps.length) ticks(ps.length > 1 ? 'Parents en commun' : 'Parent en commun', ps, () => true, 'share'); else parts.push(h('p.muted', 'Leurs parents pourront être ajoutés plus tard, pour tous à la fois.')); }
    return { parts, get: () => Object.fromEntries(Object.entries(rel).map(([k, f]) => [k, f()])) };
  }
  // Relie une fiche existante, en posant d'abord les questions utiles s'il y en a.
  async function tie(type, p, x, done) {
    const known = by.get(x.id) || null, q = also(type, p, known), go = async () => { await post({ existing: x.id }, { type, to: p.id, ...q.get() }); done(); toast(`${x.first} est relié à ${p.first}`); await load(true); };
    if (!q.parts.some(e => e.tagName !== 'P')) return go();
    const s = sheet(`${x.first}, ${KIN[type].toLocaleLowerCase('fr')} de ${p.first}`, form(q.parts, 'Relier', async () => { await go(); s.close(); }));
  }
  // Depuis un portrait : créer un proche, ou relier quelqu'un de déjà présent.
  function attach(p, type) {
    const out = new Set([p.id, ...p.parents, ...(type === 'parent' ? p.kids : p.mates.filter(m => !m.none).map(m => m.id)), ...(type === 'child' ? p.kids : []), ...(type === 'sibling' ? siblings(by, p.id) : [])]), known = [...data.persons.filter(x => !out.has(x.id)), ...data.others];
    const pane = h('div'), tabs = known.length > 0 && h('div.tabs', ['Nouvelle personne', 'Déjà enregistrée'].map((t, i) => h('button', { 'aria-pressed': String(!i), onclick: e => { for (const b of tabs.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); fill(i); } }, t)));
    const fill = i => { const q = also(type, p, null); pane.replaceChildren(i ? picker(known, x => tie(type, p, x, () => s.close()).catch(oops)) : personForm(null, q.parts, 'Ajouter', async v => { const r = await post(v, { type, to: p.id, ...q.get() }); s.close(); sel = r.id; await load(true); }, type === 'partner' || (type === 'parent' && p.parents.length) ? '' : p.last)); };
    const s = sheet(`${KIN[type]} de ${p.first}`, tabs, pane); fill(0);
  }
  // Depuis une personne isolée : choisir à qui et comment la relier.
  function join(x) {
    const kin = family(by, focus), s = sheet(`Relier ${x.first}`, h('p', `À qui veux-tu relier ${x.first} ?`), picker(data.persons.filter(p => p.id !== x.id && kin.has(p.id)).map(p => by.get(p.id)), p => {
      s.close(); const t = sheet(`${x.first} et ${p.first}`, h('div.duo', avatar(x, 'xl'), icon('link'), avatar(p, 'xl')), h('p', `Pour ${p.first}, ${x.first} est :`), h('div.kin', Object.entries(KIN).map(([type, l]) => h('button', { disabled: type === 'parent' && p.parents.length > 1, onclick: act(() => tie(type, p, x, () => t.close())) }, l))), h('button.link', { onclick: () => { t.close(); open(x.id); } }, 'Voir la fiche de ' + x.first));
    }), h('button.link', { onclick: () => { s.close(); sel = x.id; center(x.id); } }, 'Afficher plutôt son propre arbre'));
  }
  // Liens sans doute oubliés : proposés à part, un par un, jamais ajoutés d'office.
  const ignored = () => new Set((ctx.store.get('tree') || {}).no || []), gaps = () => { const no = ignored(); return missing(by).filter(m => !no.has(m.k)); };
  function holes() { const n = gaps().length; return n ? [h('button.link', { onclick: review }, n > 1 ? `${n} liens à vérifier` : '1 lien à vérifier')] : []; }
  function review() {
    const box = h('div.list'), s = sheet('Liens à vérifier', h('p.muted', 'Ces liens semblent manquer.'), box);
    const show = () => { const l = gaps(); if (!l.length) { s.close(); drawDock(); return; } box.replaceChildren(...l.map(m => { const c = by.get(m.child), q = by.get(m.parent); return h('div.item.hole', avatar(q), h('span.grow', h('b', `${q.first}, parent de ${c.first} ?`), h('small', `${q.first} est ${m.why}`), h('span.yn', h('button.btn.main', { onclick: act(async () => { await post({ existing: m.parent }, { type: 'parent', to: m.child, couple: false }); await load(); show(); }) }, 'Oui'), h('button.btn', { onclick: () => { ctx.store.set('tree', { ...(ctx.store.get('tree') || {}), no: [...ignored(), m.k] }); show(); } }, 'Non')))); })); };
    show();
  }
  function personForm(p, extra, label, save, last = '') {
    const f = input({ required: true, maxlength: 60, value: p?.first || '' }), l = input({ maxlength: 60, value: p ? p.last : last }), m = input({ maxlength: 60, value: p?.maiden || '' });
    const sx = select([['', 'Non précisé'], ['F', 'Femme'], ['M', 'Homme']], p?.sex), b = dateInput('Naissance', p?.birth, 'Une date partielle suffit, par exemple l’année seule.'), pl = input({ maxlength: 100, value: p?.place || '' }), j = input({ maxlength: 100, value: p?.job || '' });
    const quiet = check('Ne pas montrer l’anniversaire', p?.quiet);
    return form([field('Prénom', f), field('Nom', l), extra, b.el, quiet, h('details', { open: !!(p && (p.maiden || p.place || p.job)) }, h('summary', 'Plus de détails'), field('Nom de naissance', m), field('Sexe', sx), field('Lieu de naissance', pl), field('Métier', j))], label, () => save({ first: f.value, last: l.value, maiden: m.value, sex: sx.value, birth: b.get(), place: pl.value, job: j.value, quiet: quiet.firstChild.checked }));
  }
  function create() { // bouton + : la première personne, ou quelqu'un à relier ensuite
    const first = !data.persons.length, s = sheet(first ? 'Première personne' : 'Nouvelle personne', !first && h('p.muted', 'Pour l’ajouter directement à la bonne place, touche plutôt un portrait dans l’arbre.'), data.others.length > 0 && h('div.stack', h('h3', 'Déjà dans les anniversaires'), picker(data.others, async x => { try { await post({ existing: x.id }); s.close(); await after(x.id); } catch (e) { oops(e); } }), h('h3', 'Ou une nouvelle fiche')), personForm(null, null, 'Ajouter', async v => { const r = await post(v); s.close(); await after(r.id); }));
    const after = async id => { if (first) { focus = sel = id; await load(true); } else { sel = null; await load(); join(by.get(id)); } };
  }
  const edit = p => { const s = sheet(`Modifier ${p.first}`, personForm(p, null, 'Enregistrer', async v => { await api('PUT', '/tree/persons/' + p.id, v); s.close(); await load(); open(p.id); })); };
  function open(id) {
    const p = by.get(id), notes = h('div.notes-list'), text = h('textarea', { rows: 3, maxlength: 5000, placeholder: 'Souvenir, anecdote, source…', 'aria-label': 'Nouvelle note' });
    const facts = [['Naissance', [dateText(p.birth), p.place].filter(Boolean).join(', ')], ['Nom de naissance', p.maiden], ['Métier', p.job]].filter(x => x[1]);
    const rels = [...p.parents.map(x => ['Parent', x, 'parent']), ...p.mates.filter(m => !m.none).map(m => [m.ended ? 'Ex-conjoint' : 'Conjoint', m.id, 'couple', m]), ...siblings(by, id).map(x => ['Fratrie', x, !p.parents.some(q => by.get(x).parents.includes(q)) && 'sibling']), ...p.kids.map(x => ['Enfant', x, 'parent'])];
    const manage = (label, o, type, m) => { s.close(); const q = by.get(o), again = async () => { await load(); open(id); }; const t = sheet(`${p.first} et ${q.first}`, h('p', label), h('div.actions', type === 'couple' && h('button.btn', { onclick: act(async () => { await api('POST', '/tree/couple', { a: id, b: o, ended: !m.ended }); t.close(); await again(); }) }, m.ended ? 'Marquer comme couple actuel' : 'Marquer comme séparés'), h('button.btn.danger', { onclick: act(async () => { await api('POST', '/tree/unlink', { type, a: id, b: o }); t.close(); await again(); }) }, 'Retirer ce lien'))); };
    async function loadNotes() {
      const l = await api('GET', `/tree/persons/${id}/notes`);
      notes.replaceChildren(...l.map(n => h('article', h('p', n.text), h('footer', h('small', `${n.name || 'Compte supprimé'}, ${new Date(n.created).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`), n.mine && h('button.link', { onclick: () => { const t = h('textarea', { rows: 5, maxlength: 5000 }); t.value = n.text; const e = sheet('Modifier la note', form([field('Note', t)], 'Enregistrer', async () => { await api('PUT', '/tree/notes/' + n.id, { text: t.value }); e.close(); await loadNotes(); })); } }, 'Modifier'), n.edit && h('button.link', { onclick: () => confirmSheet('Supprimer cette note ?', 'Elle disparaîtra pour tout le groupe.', 'Supprimer', async () => { await api('DELETE', '/tree/notes/' + n.id); await loadNotes(); load(); }) }, 'Supprimer')))));
    }
    const s = sheet(full(p), portrait(p, p.edit, async () => { s.close(); await load(); open(id); }), facts.length > 0 && h('dl', facts.map(([k, v]) => [h('dt', k), h('dd', v)])), p.edit && h('div.actions', h('button.btn', { onclick: () => { s.close(); edit(p); } }, icon('pencil'), 'Modifier la fiche')),
      h('h3', 'Famille'), rels.length > 0 && h('div.list', rels.map(([label, o, type, m]) => h('div.item', avatar(by.get(o)), h('button.grow.plain', { onclick: () => { s.close(); open(o); } }, h('b', full(by.get(o))), h('small', label)), type && (p.edit || by.get(o).edit) && h('button.link', { onclick: () => manage(label, o, type, m) }, 'Gérer')))),
      h('div.kin', Object.entries(KIN).map(([t, l]) => h('button', { disabled: t === 'parent' && p.parents.length > 1, onclick: () => { s.close(); attach(p, t); } }, icon('plus'), l))),
      h('h3', 'Notes'), notes, form([text], 'Ajouter la note', async () => { await api('POST', `/tree/persons/${id}/notes`, { text: text.value }); text.value = ''; await loadNotes(); load(); }),
      p.edit && h('div.actions', h('button.btn.danger', { onclick: () => { s.close(); confirmSheet(`Supprimer ${full(p)} ?`, 'Sa fiche, sa photo, ses notes, ses liens et son anniversaire seront effacés pour tout le groupe.' + (p.kids.length > 1 ? ' Ses enfants resteront frères et sœurs.' : ''), 'Supprimer', async () => { await api('DELETE', '/tree/persons/' + id); await load(true); }); } }, 'Supprimer la fiche')));
    loadNotes().catch(oops);
  }
  const list = () => { const s = sheet(plural(data.persons.length, 'personne'), picker([...data.persons].sort((a, b) => full(a).localeCompare(full(b), 'fr')), p => { s.close(); sel = p.id; center(p.id); })); };
  document.body.classList.add('fixed');
  host.append(ctx.page('Arbre', { cls: `treepage scene ${at.phase} ${at.season} s-${at.season}`, wide: true, actions: [groups.length > 1 && select(groups.map(g => [g.id, g.name]), gid, { 'aria-label': 'Groupe', onchange: e => ctx.go('arbre/' + e.target.value) }), ibtn('list', 'Liste et recherche', list), ibtn('plus', 'Ajouter une personne', create)] }, body));
  host.firstChild.prepend(sky(at), h('div.farhill', crest(1)), ...(at.season === 'winter' ? [snow()] : []));
  await load(true);
  let bw = 0; const ro = new ResizeObserver(() => { if (body.clientWidth !== bw) { bw = body.clientWidth; fit(); } }); ro.observe(body);
  const again = d => { if (!d?.group || d.group === gid) load().catch(() => {}); }, off = [ctx.on('people', again), ctx.on('resume', again)];
  return () => { off.forEach(f => f()); ro.disconnect(); removeEventListener('pointermove', pmove); removeEventListener('pointerup', pup); removeEventListener('pointercancel', pup); };
}
export default {
  id: 'tree', path: 'arbre', name: 'Arbre généalogique', icon: 'tree', color: 'green', render,
  place: (d, at) => ({ art: treeArt(d?.faces, at.season), text: d?.persons ? plural(d.persons, 'personne') : 'À planter : commence par toi', more: d?.notes ? plural(d.notes, 'note') : null }),
};
