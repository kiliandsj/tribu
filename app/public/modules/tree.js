import { h, api, form, field, input, select, dateInput, dateText, sheet, confirmSheet, icon, ibtn, act, oops, empty, plural, check } from '../ui.js';
const W = 132, H = 64, GX = 18, CX = 26, GY = 74, UP = 4, DOWN = 5;
const full = p => [p.first, p.last].filter(Boolean).join(' ');
const years = p => { const b = p.birth.y, d = p.death.y; return p.dead ? `${b || '?'} – ${d || '?'}` : b ? String(b) : ''; };
const NS = 'http://www.w3.org/2000/svg';

function index(d) {
  const by = new Map(d.persons.map(p => [p.id, { ...p, parents: [], kids: [], mates: [] }]));
  for (const { child, parent } of d.parents) { by.get(child)?.parents.push(parent); by.get(parent)?.kids.push(child); }
  for (const { a, b, ended } of d.couples) { by.get(a)?.mates.push({ id: b, ended }); by.get(b)?.mates.push({ id: a, ended }); }
  const age = (a, b) => (by.get(a).birth.y ?? 9999) - (by.get(b).birth.y ?? 9999) || a - b, order = { M: 0, '': 1, F: 2 };
  for (const p of by.values()) {
    p.kids.sort(age); p.parents.sort((a, b) => order[by.get(a).sex] - order[by.get(b).sex]);
    for (const k of p.kids) for (const o of by.get(k).parents) if (o !== p.id && !p.mates.some(m => m.id === o)) p.mates.push({ id: o, none: true }); // co-parent sans couple déclaré
  }
  return by;
}
// Disposition « sablier » autour d'une personne : ascendants au-dessus, fratrie à gauche, descendants en dessous.
function layout(by, focus) {
  const nodes = [], lines = [], y = g => g * (H + GY);
  const node = (id, x, g, o) => nodes.push({ id, x, y: y(g), ...o });
  const down = (id, g, seen) => {
    const p = by.get(id), mates = seen.has(id) ? [] : p.mates, next = new Set(seen).add(id), rowW = W + mates.length * (W + CX);
    const groups = g < DOWN && !seen.has(id) ? [...mates.map((m, i) => ({ i, kids: p.kids.filter(k => by.get(k).parents.includes(m.id)) })), { i: -1, kids: p.kids.filter(k => by.get(k).parents.length < 2) }].filter(x => x.kids.length) : [];
    groups.sort((a, b) => a.i - b.i); for (const q of groups) q.kids = q.kids.map(k => down(k, g + 1, next));
    const blocks = groups.flatMap(q => q.kids), kidsW = blocks.reduce((s, b) => s + b.w, 0) + GX * Math.max(0, blocks.length - 1), w = Math.max(rowW, kidsW);
    return { id, w, rowW, mates, groups, kidsW, at: (w - rowW) / 2, hidden: g >= DOWN && p.kids.length > 0 };
  };
  const drawDown = (b, x, g) => {
    const px = x + b.at; node(b.id, px, g, { main: g === 0, more: b.hidden });
    b.mates.forEach((m, i) => { const mx = px + (i + 1) * (W + CX), yy = y(g) + H / 2 + i * 7; node(m.id, mx, g, { more: by.get(m.id).parents.length > 0 }); if (!m.none) lines.push({ d: `M${i ? px + W : mx - CX} ${yy}H${mx}`, cls: m.ended ? 'mate ended' : 'mate', under: true }); });
    let kx = x + (b.w - b.kidsW) / 2;
    b.groups.forEach((q, n) => {
      const sx = q.i < 0 ? px + W / 2 : px + (q.i + 1) * (W + CX) - CX / 2, m = q.i >= 0 && b.mates[q.i], sy = q.i < 0 ? y(g) + H : y(g) + H / 2 + (m.none ? 0 : q.i * 7), bar = y(g) + H + 24 + n * 10;
      if (m?.none) lines.push({ d: `M${px + (q.i + 1) * (W + CX) - CX} ${sy}h${CX}`, cls: 'kid' });
      lines.push({ d: `M${sx} ${sy}V${bar}`, cls: 'kid' });
      for (const k of q.kids) { const cx = kx + k.at + W / 2; lines.push({ d: `M${sx} ${bar}H${cx}V${y(g + 1)}`, cls: 'kid' }); drawDown(k, kx, g + 1); kx += k.w + GX; }
    });
  };
  const up = (id, g) => { const ps = g < UP ? by.get(id).parents.map(q => up(q, g + 1)) : []; return { id, ps, w: Math.max(W, ps.reduce((s, b) => s + b.w, 0) + CX * Math.max(0, ps.length - 1)), more: g >= UP && by.get(id).parents.length > 0 }; };
  // Centre horizontal d'un bloc ascendant = centre du nœud lui-même.
  const drawUp = (b, cx, g) => {
    if (!b.ps.length) return; let x = cx - (b.ps.reduce((s, q) => s + q.w, 0) + CX * (b.ps.length - 1)) / 2; const c = [];
    for (const q of b.ps) { const m = x + q.w / 2; c.push(m); node(q.id, m - W / 2, -(g + 1), { more: q.more || by.get(q.id).kids.length > 1 && g > 0 || by.get(q.id).mates.length > 1 }); drawUp(q, m, g + 1); x += q.w + CX; }
    const py = y(-(g + 1)), bar = y(-g) - 24;
    if (c.length === 2) { const link = by.get(b.ps[0].id).mates.find(m => m.id === b.ps[1].id); lines.push({ d: `M${c[0] + W / 2} ${py + H / 2}H${c[1] - W / 2}`, cls: link && !link.none ? (link.ended ? 'mate ended' : 'mate') : 'kid' }); }
    const sx = c.length === 2 ? (c[0] + c[1]) / 2 : c[0]; lines.push({ d: `M${sx} ${c.length === 2 ? py + H / 2 : py + H}V${bar}H${cx}V${y(-g)}`, cls: 'kid' });
  };
  const f = by.get(focus), d = down(focus, 0, new Set()), fx = -d.at - W / 2; drawDown(d, fx, 0); drawUp(up(focus, 0), 0, 0);
  const sibs = [...new Set(f.parents.flatMap(p => by.get(p).kids))].filter(s => s !== focus).reverse();
  sibs.forEach((s, i) => { const x = -W / 2 - (i + 1) * (W + GX), p = by.get(s); node(s, x, 0, { more: p.kids.length > 0 || p.mates.length > 0 }); lines.push({ d: `M0 ${y(0) - 24}H${x + W / 2}V${y(0)}`, cls: 'kid' }); });
  return { nodes, lines };
}

async function render(host, [gArg, pArg], ctx) {
  const groups = ctx.me.groups; if (!groups.length) { host.append(ctx.page('Arbre', {}, empty('Aucun groupe', 'Il faut appartenir à un groupe pour partager un arbre.'))); return; }
  const remembered = ctx.store.get('tree') || {}, gid = (groups.find(g => g.id === +(gArg || remembered.last)) || groups[0]).id;
  let data, by, focus = +pArg || remembered[gid], view = { x: 0, y: 0, k: 1 }; const base = `/tree/${gid}`;
  const canvas = h('div.canvas'), port = h('div.port', { tabindex: 0, 'aria-label': 'Arbre, déplaçable au doigt ou à la souris' }, canvas), body = h('div.treebody');
  const apply = () => { canvas.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.k})`; };
  const zoom = (f, cx = port.clientWidth / 2, cy = port.clientHeight / 2) => { const k = Math.min(1.8, Math.max(.2, view.k * f)), r = k / view.k; view = { k, x: cx - (cx - view.x) * r, y: cy - (cy - view.y) * r }; apply(); };
  let box = null;
  function fit(all) {
    const w = port.clientWidth, ht = port.clientHeight; if (!w || !box) return;
    const k = Math.min(1.15, (w - 32) / (box.x2 - box.x1), (ht - 32) / (box.y2 - box.y1));
    if (all || k >= .62) { const z = Math.max(.2, k); view = { k: z, x: (w - (box.x1 + box.x2) * z) / 2, y: (ht - (box.y1 + box.y2) * z) / 2 }; }
    else { const z = .85; view = { k: z, x: w / 2, y: ht / 2 - H / 2 * z }; }
    apply();
  }
  function draw(refit) {
    if (!data.persons.length) { body.replaceChildren(empty('L’arbre est vide', 'Commence par toi ou par la personne la plus ancienne que tu connais. Tu ajouteras ensuite parents, conjoints et enfants depuis sa fiche.', h('button.btn.main', { onclick: () => edit(null) }, icon('plus'), 'Ajouter la première personne'))); return; }
    if (!by.has(focus)) focus = data.persons.reduce((a, p) => by.get(p.id).kids.length + by.get(p.id).parents.length > by.get(a).kids.length + by.get(a).parents.length ? p.id : a, data.persons[0].id);
    ctx.store.set('tree', { ...(ctx.store.get('tree') || {}), last: gid, [gid]: focus });
    const { nodes, lines } = layout(by, focus), x1 = Math.min(...nodes.map(n => n.x)), x2 = Math.max(...nodes.map(n => n.x)) + W, y1 = Math.min(...nodes.map(n => n.y)), y2 = Math.max(...nodes.map(n => n.y)) + H; box = { x1, x2, y1, y2 };
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'links'); svg.setAttribute('width', x2 - x1 + 20); svg.setAttribute('height', y2 - y1 + 20); svg.setAttribute('viewBox', `${x1 - 10} ${y1 - 10} ${x2 - x1 + 20} ${y2 - y1 + 20}`); svg.style.left = x1 - 10 + 'px'; svg.style.top = y1 - 10 + 'px';
    for (const l of lines) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', l.d); p.setAttribute('class', l.cls); svg.append(p); }
    canvas.replaceChildren(svg, ...nodes.map(n => { const p = by.get(n.id); return h('button.person', { class: `${p.sex === 'F' ? 'f' : p.sex === 'M' ? 'm' : ''}${n.main ? ' main' : ''}${p.dead ? ' dead' : ''}`, css: { left: n.x + 'px', top: n.y + 'px' }, onclick: () => { if (!dragged) open(p.id); } }, h('b', p.first), p.last && h('span', p.last), h('small', years(p)), p.notes > 0 && h('em', { title: plural(p.notes, 'note') }, icon('note')), n.more && h('i', { title: 'D’autres proches ne sont pas affichés ici' })); }));
    if (!port.isConnected || !body.contains(port)) body.replaceChildren(port, h('div.zoom', ibtn('plus', 'Agrandir', () => zoom(1.3)), ibtn('minus', 'Réduire', () => zoom(1 / 1.3)), ibtn('target', 'Tout afficher', () => fit(true))));
    if (refit) requestAnimationFrame(() => fit());
  }
  // Déplacement et pincement
  const pts = new Map(); let dragged = false, last = null;
  const mid = () => { const [a, b] = [...pts.values()], r = port.getBoundingClientRect(); return b ? { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top, d: Math.hypot(a.x - b.x, a.y - b.y) } : { x: a.x - r.left, y: a.y - r.top, d: 0 }; };
  port.addEventListener('pointerdown', e => { if (e.button) return; if (!pts.size) dragged = false; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = mid(); });
  const pmove = e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const m = mid(); if (!dragged && Math.hypot(m.x - last.x, m.y - last.y) < 6 && Math.abs(m.d - last.d) < 6) return; dragged = true; view.x += m.x - last.x; view.y += m.y - last.y; if (m.d && last.d) zoom(m.d / last.d, m.x, m.y); else apply(); last = m; };
  const pup = e => { if (pts.delete(e.pointerId) && pts.size) last = mid(); };
  addEventListener('pointermove', pmove); addEventListener('pointerup', pup); addEventListener('pointercancel', pup);
  port.addEventListener('wheel', e => { e.preventDefault(); const r = port.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });

  const load = async refit => { data = await api('GET', base); by = index(data); draw(refit); };
  const center = id => { focus = id; draw(true); };

  function edit(p, rel) { // création (avec lien éventuel) ou modification
    const f = input({ required: true, maxlength: 60, value: p?.first || '' }), l = input({ maxlength: 60, value: p?.last || (rel && rel.type !== 'partner' && (rel.type !== 'parent' || !rel.to.parents.length) ? rel.to.last : '') }), m = input({ maxlength: 60, value: p?.maiden || '' });
    const sx = select([['', 'Non précisé'], ['F', 'Femme'], ['M', 'Homme']], p?.sex), b = dateInput('Naissance', p?.birth, 'Une date partielle suffit, par exemple l’année seule.'), pl = input({ maxlength: 100, value: p?.place || '' }), j = input({ maxlength: 100, value: p?.job || '' });
    const dd = dateInput('Décès', p?.death), dead = check('Personne décédée', p?.dead, e => { dd.el.hidden = !e.target.checked; }); dd.el.hidden = !p?.dead;
    const co = rel?.type === 'child' && rel.to.mates.length ? select([...rel.to.mates.map(x => [x.id, full(by.get(x.id))]), ['', 'Non précisé']], rel.to.mates[0].id) : null;
    // Personnes déjà connues : hors de l'arbre (anniversaires) ou à relier.
    const pool = [...data.others.map(o => [o.id, `${full(o)} (anniversaires)`]), ...(rel ? data.persons.filter(x => x.id !== rel.to.id).map(x => [x.id, `${full(x)}${years(x) ? ', ' + years(x) : ''}`]) : [])];
    const ex = !p && pool.length ? select([['', 'Nouvelle personne'], ...pool], '', { onchange: () => { box.hidden = !!ex.value; f.required = !ex.value; } }) : null;
    const box = h('div.stack', field('Prénom', f), field('Nom', l), b.el, h('details', { open: !!(p && (p.maiden || p.place || p.job || p.dead)) }, h('summary', 'Plus de détails'), field('Nom de naissance', m), field('Sexe', sx), field('Lieu de naissance', pl), field('Métier', j), dead, dd.el));
    const title = p ? `Modifier ${p.first}` : rel ? `${{ parent: 'Parent', child: 'Enfant', partner: 'Conjoint', sibling: 'Frère ou sœur' }[rel.type]} de ${rel.to.first}` : 'Nouvelle personne';
    const s = sheet(title, form([ex && field('Personne', ex), box, co && field('Autre parent', co)], p ? 'Enregistrer' : 'Ajouter', async () => {
      const v = ex?.value ? { existing: +ex.value } : { first: f.value, last: l.value, maiden: m.value, sex: sx.value, birth: b.get(), place: pl.value, job: j.value, dead: dead.firstChild.checked, death: dd.get() };
      if (p) await api('PUT', '/tree/persons/' + p.id, v); else { const r = await api('POST', base + '/persons', { ...v, relation: rel && { type: rel.type, to: rel.to.id, co: co?.value ? +co.value : null } }); if (!rel) focus = r.id; }
      s.close(); await load(!p);
    }));
  }
  function open(id) {
    const p = by.get(id), notes = h('div.notes-list'), text = h('textarea', { rows: 3, maxlength: 5000, placeholder: 'Souvenir, anecdote, source…', 'aria-label': 'Nouvelle note' });

    const facts = [['Naissance', [dateText(p.birth), p.place].filter(Boolean).join(', ')], ['Nom de naissance', p.maiden], ['Métier', p.job], ['Décès', p.dead && (dateText(p.death) || 'date inconnue')]].filter(x => x[1]);
    const rels = [...p.parents.map(x => ['Parent', x, 'parent']), ...p.mates.filter(m => !m.none).map(m => [m.ended ? 'Ex-conjoint' : 'Conjoint', m.id, 'couple', m]), ...[...new Set(p.parents.flatMap(x => by.get(x).kids))].filter(x => x !== id).map(x => ['Fratrie', x]), ...p.kids.map(x => ['Enfant', x, 'parent'])];
    const manage = (label, o, type, m) => { s.close(); const q = by.get(o), again = async () => { await load(); open(id); }; const t = sheet(`${p.first} et ${q.first}`, h('p', label), h('div.actions', type === 'couple' && h('button.btn', { onclick: act(async () => { await api('POST', '/tree/couple', { a: id, b: o, ended: !m.ended }); t.close(); await again(); }) }, m.ended ? 'Marquer comme couple actuel' : 'Marquer comme séparés'), h('button.btn.danger', { onclick: act(async () => { await api('POST', '/tree/unlink', { type, a: id, b: o }); t.close(); await again(); }) }, 'Retirer ce lien'))); };
    async function loadNotes() {
      const l = await api('GET', `/tree/persons/${id}/notes`);
      notes.replaceChildren(...l.map(n => h('article', h('p', n.text), h('footer', h('small', `${n.name || 'Compte supprimé'}, ${new Date(n.created).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`), n.mine && h('button.link', { onclick: () => { const t = h('textarea', { rows: 5, maxlength: 5000 }); t.value = n.text; const e = sheet('Modifier la note', form([field('Note', t)], 'Enregistrer', async () => { await api('PUT', '/tree/notes/' + n.id, { text: t.value }); e.close(); await loadNotes(); })); } }, 'Modifier'), n.edit && h('button.link', { onclick: () => confirmSheet('Supprimer cette note ?', 'Elle disparaîtra pour tout le groupe.', 'Supprimer', async () => { await api('DELETE', '/tree/notes/' + n.id); await loadNotes(); load(); }) }, 'Supprimer')))));
    }
    const add = (type, label) => h('button.btn', { onclick: () => { s.close(); edit(null, { type, to: p }); } }, icon('plus'), label);
    const s = sheet(full(p), facts.length > 0 && h('dl', facts.map(([k, v]) => [h('dt', k), h('dd', v)])),
      h('div.actions', focus !== id && h('button.btn.main', { onclick: () => { s.close(); center(id); } }, icon('target'), 'Centrer l’arbre ici'), p.edit && h('button.btn', { onclick: () => { s.close(); edit(p); } }, icon('pencil'), 'Modifier')),
      h('h3', 'Famille'), rels.length > 0 && h('div.list', rels.map(([label, o, type, m]) => h('div.item', h('button.grow.plain', { onclick: () => { s.close(); open(o); } }, h('b', full(by.get(o))), h('small', label)), type && (p.edit || by.get(o).edit) && h('button.link', { onclick: () => manage(label, o, type, m) }, 'Gérer')))),
      h('div.actions', p.parents.length < 2 && add('parent', 'Parent'), add('partner', 'Conjoint'), add('child', 'Enfant'), p.parents.length > 0 && add('sibling', 'Frère ou sœur')),
      h('h3', 'Notes'), notes, form([text], 'Ajouter la note', async () => { await api('POST', `/tree/persons/${id}/notes`, { text: text.value }); text.value = ''; await loadNotes(); load(); }),
      p.edit && h('div.actions', h('button.btn.danger', { onclick: () => { s.close(); confirmSheet(`Supprimer ${full(p)} ?`, 'Sa fiche, ses notes, ses liens et son anniversaire seront effacés pour tout le groupe.', 'Supprimer', async () => { await api('DELETE', '/tree/persons/' + id); await load(true); }); } }, 'Supprimer la fiche')));
    loadNotes().catch(oops);
  }
  function list() {
    const box = h('div.list'), draw = q => box.replaceChildren(...data.persons.filter(p => `${full(p)} ${p.maiden}`.toLocaleLowerCase('fr').includes(q)).sort((a, b) => full(a).localeCompare(full(b), 'fr')).map(p => h('button.item', { onclick: () => { s.close(); center(p.id); } }, h('span.grow', h('b', full(p)), h('small', years(p)))))); draw('');
    const s = sheet(plural(data.persons.length, 'personne'), input({ type: 'search', placeholder: 'Rechercher', 'aria-label': 'Rechercher', oninput: e => draw(e.target.value.trim().toLocaleLowerCase('fr')) }), box);
  }
  document.body.classList.add('fixed');
  host.append(ctx.page('Arbre', { cls: 'treepage', wide: true, actions: [groups.length > 1 && select(groups.map(g => [g.id, g.name]), gid, { 'aria-label': 'Groupe', onchange: e => ctx.go('arbre/' + e.target.value) }), ibtn('list', 'Liste et recherche', list), ibtn('plus', 'Ajouter une personne', () => edit(null))] }, body));
  await load(true);
  const ro = new ResizeObserver(() => fit()); ro.observe(body);
  const again = d => { if (!d?.group || d.group === gid) load().catch(() => {}); }, off = [ctx.on('people', again), ctx.on('resume', again)];
  return () => { off.forEach(f => f()); ro.disconnect(); removeEventListener('pointermove', pmove); removeEventListener('pointerup', pup); removeEventListener('pointercancel', pup); };
}
export default {
  id: 'tree', path: 'arbre', name: 'Arbre généalogique', icon: 'tree', color: 'green', render,
  tile: d => h('a.tile', { href: '#/arbre' }, h('h2', 'Arbre'), d?.persons ? h('div.count', h('span.big', d.persons), h('span', d.persons > 1 ? 'personnes' : 'personne', h('b', d.notes ? plural(d.notes, 'note') : 'Aucune note'))) : h('p', 'Ajoute la première personne.'), h('span.deco', { 'aria-hidden': 'true' }, icon('tree'))),
};
